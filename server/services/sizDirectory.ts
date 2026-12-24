import { directorySchema, type SizSession } from "../lib/siz";

const demoSites = [
  { id: "har", name: "Харампур" },
  { id: "mur", name: "Муравленко" },
  { id: "nya", name: "Нягань" },
];

export async function sizDirectory(mode: SizSession["mode"]): Promise<SizSession> {
  if (mode === "demo") {
    const staff = [
      { id: "1", name: "Алексеев Иван Сергеевич", position: "Водитель" },
      { id: "2", name: "Кузнецова Анна Павловна", position: "Инженер" },
      { id: "3", name: "Орлов Михаил Андреевич", position: "Механик" },
      { id: "4", name: "Петров Иван Олегович", position: "Слесарь" },
    ];
    return {
      mode, initiator: "Специалист ОМТС Иванова А. В.", sites: demoSites,
      staff,
    };
  }

  const token = process.env.SIZ_INTEGRATION_TOKEN;
  if (!token || token.length < 32) throw new Error("Missing SIZ_INTEGRATION_TOKEN");
  const url = new URL("/api/integrations/siz", process.env.TABEL_URL);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw new Error("Invalid TABEL_URL");
  }
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Tabel HTTP ${response.status}`);
  const data = directorySchema.parse(await response.json());
  return { ...data, mode, displayName: process.env.SIZ_DISPLAY_NAME, initiator: process.env.SIZ_INITIATOR! };
}
