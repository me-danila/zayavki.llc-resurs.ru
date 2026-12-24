import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { parseCookies } from "../auth/cookies";
import { loginLimiter, registerFailure, resetFailures } from "../auth/rateLimit";
import { sizDirectory } from "../services/sizDirectory";
import { orderSchema } from "../lib/siz";
import { makeSizOrder } from "../services/sizXlsx";
import { sendSizToMax } from "../services/maxService";

export const sizRouter = Router();
const configured = process.env.SIZ_MODE || (process.env.NODE_ENV === "production" ? "" : "demo");
const demo = configured === "demo";
const mode = configured === "live" ? "live" : demo ? "demo" : "preview";
const username = demo ? "siz" : process.env.SIZ_USERNAME;
const password = demo ? "siz-demo" : process.env.SIZ_PASSWORD;
const userId = process.env.SIZ_MAX_USER_ID;
const ttl = 12 * 60 * 60 * 1000;
const cookie = { path: "/api/siz", httpOnly: true, sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production" };
const sessions = new Map<string, number>();

sizRouter.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  const missingAccess = !username || !password || password.length < 8 || !process.env.SIZ_INITIATOR;
  const missingMax = !userId || !/^[1-9]\d*$/.test(userId) ||
    !process.env.MAX_TOKEN || !/^-?\d+$/.test(process.env.MAX_CHAT_ID ?? "");
  if (mode !== configured || (!demo && missingAccess) || (mode === "live" && missingMax)) {
    res.sendStatus(503);
    return;
  }
  next();
});

sizRouter.post("/login", (req, res) => {
  const key = `siz|${req.ip}`;
  if (!loginLimiter(key)) return void res.sendStatus(429);
  const input = req.body?.password;
  if (req.body?.username !== username || typeof input !== "string" ||
      Buffer.byteLength(input) !== Buffer.byteLength(password!) ||
      !timingSafeEqual(Buffer.from(input), Buffer.from(password!))) {
    registerFailure(key);
    return void res.sendStatus(401);
  }
  resetFailures(key);
  for (const [id, expires] of sessions) if (expires <= Date.now()) sessions.delete(id);
  const token = crypto.randomUUID();
  sessions.set(token, Date.now() + ttl);
  res.cookie("siz_sid", token, { ...cookie, maxAge: ttl }).sendStatus(204);
});

sizRouter.post("/logout", (req, res) => {
  sessions.delete(parseCookies(req.headers.cookie).siz_sid);
  res.clearCookie("siz_sid", cookie).sendStatus(204);
});

sizRouter.use((req, res, next) => {
  const token = parseCookies(req.headers.cookie).siz_sid;
  if ((sessions.get(token) ?? 0) <= Date.now()) return void res.sendStatus(401);
  next();
});

sizRouter.get("/me", async (_req, res) => {
  try {
    res.json(await sizDirectory(mode));
  } catch {
    res.sendStatus(503);
  }
});

sizRouter.post("/orders", async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return void res.sendStatus(400);
  const { siteId, employees } = parsed.data;
  // Повторная сверка до формирования файла и отправки в MAX.
  const session = await sizDirectory(mode).catch(() => null);
  if (!session) return void res.sendStatus(503);
  const site = session.sites.find(s => s.id === siteId);
  const ids = new Set(session.staff.map(p => p.id));
  if (!site || employees.some(e => !ids.has(e.id))) {
    return void res.status(409).json(session);
  }
  try {
    const { file, summary, filename } = await makeSizOrder(parsed.data, session);
    const delivery = mode !== "live" ? null : await sendSizToMax(file, filename, summary, userId!)
      .catch(() => ({ group: false, personal: false }));
    res.json({ filename, summary, delivery, file: file.toString("base64") });
  } catch {
    res.sendStatus(500);
  }
});
