import { readFileSync } from "fs";
import { basename } from "path";

const BASE_URL = "https://platform-api.max.ru";
const TOKEN = process.env.MAX_TOKEN!;
const CHAT_ID = process.env.MAX_CHAT_ID!;

const authHeader = { Authorization: TOKEN };

async function getUploadUrl(): Promise<string> {
  const res = await fetch(`${BASE_URL}/uploads?type=file`, {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: authHeader,
  });
  if (!res.ok) throw new Error(`[max] getUploadUrl failed: ${res.status} ${await res.text()}`);
  const { url } = (await res.json()) as { url: string };
  console.log(`[max] upload url received`);
  return url;
}

async function uploadFile(fileData: Buffer, filename: string, uploadUrl: string): Promise<string> {

  const formData = new FormData();
  formData.append("data", new Blob([new Uint8Array(fileData)]), filename);

  const res = await fetch(uploadUrl, {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: authHeader,
    body: formData,
  });
  if (!res.ok) throw new Error(`[max] uploadFile failed: ${res.status} ${await res.text()}`);

  const { token } = (await res.json()) as { token: string };
  console.log(`[max] file uploaded, token received`);
  return token;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function sendMessage(text: string, fileToken?: string, target = `chat_id=${CHAT_ID}`): Promise<void> {
  const body = {
    text,
    attachments: fileToken ? [{ type: "file", payload: { token: fileToken } }] : undefined,
  };

  // MAX обрабатывает файл асинхронно — нет сигнала "готово".
  // Пробуем сразу, при неудаче ретраим с нарастающей паузой (backoff),
  // пока не пройдёт. Часто файл готов быстрее фиксированных 5с.
  const backoff = [0, 500, 1000, 2000, 3000, 4000]; // мс перед каждой попыткой

  for (let attempt = 0; attempt < backoff.length; attempt++) {
    if (backoff[attempt] > 0) {
      console.log(`[max] retry ${attempt + 1} after ${backoff[attempt]}ms...`);
      await sleep(backoff[attempt]);
    }

    const res = await fetch(`${BASE_URL}/messages?${target}`, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { ...authHeader, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      console.log(`[max] message sent successfully (попытка ${attempt + 1})`);
      return;
    }

    const errBody = await res.text();
    console.error(`[max] sendMessage attempt ${attempt + 1} failed: ${res.status}`, errBody);

    if (attempt === backoff.length - 1) {
      throw new Error(`[max] sendMessage failed after ${backoff.length} attempts: ${res.status} ${errBody}`);
    }
  }
}

export async function sendToMax(filepath: string, orderNumber: unknown): Promise<void> {
  console.log(`[max] uploading file: ${filepath}`);
  const uploadUrl = await getUploadUrl();
  const fileToken = await uploadFile(readFileSync(filepath), basename(filepath), uploadUrl);
  await sendMessage(`Новая заявка №${orderNumber}`, fileToken);
}

// MAX принимает до 4000 символов. Сохраняем строки сотрудников целиком.
function sizMessages(summary: string) {
  const [title, ...lines] = summary.split("\n");
  const parts = [title];
  for (const line of lines) {
    const current = parts.length - 1;
    if (parts[current].length + 1 + line.length > 4000) {
      parts.push(`${title} (продолжение)\n${line}`);
    } else {
      parts[current] += "\n" + line;
    }
  }
  return parts;
}

export async function sendSizToMax(file: Buffer, filename: string, summary: string, userId: string) {
  const token = await uploadFile(file, filename, await getUploadUrl());
  const parts = sizMessages(summary);
  async function deliver(target: string) {
    for (const [index, text] of parts.entries()) {
      await sendMessage(text, index === 0 ? token : undefined, target);
    }
  }
  const [group, personal] = await Promise.allSettled([
    deliver(`chat_id=${CHAT_ID}`),
    deliver(`user_id=${userId}`),
  ]);
  return { group: group.status === "fulfilled", personal: personal.status === "fulfilled" };
}
