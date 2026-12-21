import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import express from 'express';

// Импорты БД выполняются только после выбора изолированной временной базы.
const directory = mkdtempSync(join(tmpdir(), 'gsm-writeoff-policy-'));
const previousPath = process.env.GSM_DB_PATH;
process.env.GSM_DB_PATH = join(directory, 'test.db');
const { db, bootstrap } = await import('../db');
const sites = await import('../repo/sites');
const sessions = await import('../repo/sessions');
const { gsmRouter } = await import('../routes/gsm');
const { authRouter } = await import('../auth/routes');
const { attachUser } = await import('../auth/middleware');
const { todayMsk } = await import('../lib/dates');
const { WriteOffSchema } = await import('../../src/lib/gsmSchemas');

let server: Server;
let base: string;
let managerCookie: string;
let workerCookie: string;
let adminCookie: string;
let siteId: number;
let otherSiteId: number;
let receiptId: number;
const today = todayMsk();
const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

const row = (date: string) => ({ date, licensePlate: 'А123АА', amount: 1, reason: 'Работа' });
const count = () => db.query<{ n: number }, []>('SELECT COUNT(*) AS n FROM writeoffs').get()!.n;
const request = (path: string, cookie?: string, method = 'GET', body?: unknown) => fetch(`${base}/api/gsm${path}`, {
  method,
  headers: { ...(cookie ? { cookie } : {}), 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

beforeAll(async () => {
  const available = sites.list();
  siteId = available[0].id;
  otherSiteId = available[1].id;
  const insertUser = (username: string, role: string, site: number | null) => Number(db.run(
    'INSERT INTO users (username, password_hash, role, site_id) VALUES (?, ?, ?, ?)',
    [username, 'unused', role, site],
  ).lastInsertRowid);
  const manager = insertUser('manager', 'manager', null);
  const worker = insertUser('worker', 'worker', siteId);
  const admin = insertUser('admin', 'superadmin', null);
  db.run('INSERT INTO user_sites (user_id, site_id) VALUES (?, ?)', [manager, siteId]);
  managerCookie = `gsm_sid=${sessions.create(manager).token}`;
  workerCookie = `gsm_sid=${sessions.create(worker).token}`;
  adminCookie = `gsm_sid=${sessions.create(admin).token}`;
  receiptId = Number(db.run(
    'INSERT INTO receipts (site_id, name, code, qty_initial, received_date, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    [siteId, 'Масло', 'test', 1000, yesterday, manager],
  ).lastInsertRowid);
  const app = express();
  app.use(express.json(), attachUser, authRouter, gsmRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No address');
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
  if (previousPath === undefined) delete process.env.GSM_DB_PATH;
  else process.env.GSM_DB_PATH = previousPath;
  rmSync(directory, { recursive: true, force: true });
});

test('по умолчанию прошлые даты разрешены; менеджер видит только свои настройки', async () => {
  expect(sites.getById(siteId)?.allowBackdatedWriteoffs).toBe(true);
  const response = await request('/sites', managerCookie);
  const body = await response.json();
  expect(body.sites.map((s: { id: number }) => s.id)).toEqual([siteId]);
  expect(body.sites[0].allowBackdatedWriteoffs).toBe(true);
  expect((await request(`/lots/${receiptId}/writeoffs`, workerCookie, 'POST', { rows: [row(yesterday)] })).status).toBe(201);
});

test('изменение настройки требует менеджера и доступа к участку; тело строго boolean', async () => {
  const path = `/sites/${siteId}/writeoff-policy`;
  expect((await request(path, undefined, 'PATCH', { allowBackdatedWriteoffs: false })).status).toBe(401);
  expect((await request(path, workerCookie, 'PATCH', { allowBackdatedWriteoffs: false })).status).toBe(403);
  expect((await request(`/sites/${otherSiteId}/writeoff-policy`, managerCookie, 'PATCH', { allowBackdatedWriteoffs: false })).status).toBe(404);
  for (const value of ['false', 0, null, undefined]) {
    expect((await request(path, managerCookie, 'PATCH', { allowBackdatedWriteoffs: value })).status).toBe(400);
  }
  expect(sites.getById(siteId)?.allowBackdatedWriteoffs).toBe(true);
  expect((await request(path, managerCookie, 'PATCH', { allowBackdatedWriteoffs: false })).status).toBe(204);
  expect(sites.getById(siteId)?.allowBackdatedWriteoffs).toBe(false);
  expect(sites.getById(otherSiteId)?.allowBackdatedWriteoffs).toBe(true);
});

test('запрет действует в старой сессии; вся серия откатывается; сегодня разрешено', async () => {
  const before = count();
  const response = await request(`/lots/${receiptId}/writeoffs`, workerCookie, 'POST', {
    rows: [row(today), row(yesterday)], allowBackdatedWriteoffs: true,
  });
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: 'backdating_forbidden' });
  expect(count()).toBe(before);
  expect((await request(`/lots/${receiptId}/writeoffs`, workerCookie, 'POST', { rows: [row(today)] })).status).toBe(201);
  const active = await (await request('/sites/active', workerCookie)).json();
  expect(active.sites[0].allowBackdatedWriteoffs).toBe(false);
});

test('супер-админ может вернуть разрешение; диапазон дат и остаток сохраняются', async () => {
  expect((await request(`/sites/${siteId}/writeoff-policy`, adminCookie, 'PATCH', { allowBackdatedWriteoffs: true })).status).toBe(204);
  expect((await request(`/lots/${receiptId}/writeoffs`, workerCookie, 'POST', { rows: [row(yesterday)] })).status).toBe(201);
  for (const date of ['2000-01-01', '2999-01-01', '2026-02-30']) {
    expect((await request(`/lots/${receiptId}/writeoffs`, workerCookie, 'POST', { rows: [row(date)] })).status).toBe(400);
  }
  expect((await request(`/lots/${receiptId}/writeoffs`, workerCookie, 'POST', { rows: [{ ...row(today), amount: 2000 }] })).status).toBe(409);
});

test('клиентская схема учитывает запрет и разрешение', () => {
  const lot = { id: receiptId, siteId, siteName: 'Участок', name: 'Масло', code: 'test', unit: 'л', initialQty: 1000, balance: 900, receivedDate: yesterday, author: { username: 'manager', displayName: null } };
  const values = (date: string) => ({ rows: [{ date, plate: 'А123АА', amount: 1, reason: 'Работа' }] });
  expect(WriteOffSchema(lot, false).safeParse(values(yesterday)).success).toBe(false);
  expect(WriteOffSchema(lot, false).safeParse(values(today)).success).toBe(true);
  expect(WriteOffSchema(lot, true).safeParse(values(yesterday)).success).toBe(true);
});

test('миграция v8 сохраняет данные и не возвращает отозванные права; повторный запуск сохраняет запрет', () => {
  const before = count();
  db.exec('ALTER TABLE sites DROP COLUMN allow_backdated_writeoffs');
  db.exec('PRAGMA user_version = 8');
  bootstrap();
  expect(sites.getById(siteId)?.allowBackdatedWriteoffs).toBe(true);
  expect(count()).toBe(before);
  expect(db.query<{ n: number }, []>('SELECT COUNT(*) AS n FROM user_permissions').get()!.n).toBe(0);
  sites.setAllowBackdatedWriteoffs(siteId, false);
  bootstrap();
  expect(sites.getById(siteId)?.allowBackdatedWriteoffs).toBe(false);
  expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
});

test('правка и отмена ограничены механиком, участком и сроком в открытой сессии', async () => {
  const worker = db.query<{ id: number }, []>("SELECT id FROM users WHERE username='worker'").get()!.id;
  const peer = db.run(
    "INSERT INTO users (username,password_hash,role,site_id) VALUES ('peer','unused','worker',?)",
    [siteId],
  ).lastInsertRowid;
  const peerCookie = `gsm_sid=${sessions.create(Number(peer)).token}`;
  const createRows = (site: number) => {
    const lot = db.run(
      "INSERT INTO receipts (site_id,name,code,qty_initial,received_date,created_by) VALUES (?,'Тест','T',20,?,?)",
      [site, today, worker],
    ).lastInsertRowid;
    const writeoff = db.run(
      "INSERT INTO writeoffs (receipt_id,qty,writeoff_date,license_plate,reason,created_by) VALUES (?,1,?,'А123АА','Тест',?)",
      [lot, today, worker],
    ).lastInsertRowid;
    const part = db.run(
      "INSERT INTO part_issues (site_id,issue_date,part_number,name,qty,license_plate,recipient,created_by) VALUES (?,?,'1','Фильтр',1,'А123АА','Иван',?)",
      [site, today, worker],
    ).lastInsertRowid;
    return [`/receipts/${lot}/correct`, `/writeoffs/${writeoff}/correct`, `/part-issues/${part}/correct`];
  };
  const own = createRows(siteId);
  const toVoid = createRows(siteId);
  const foreign = createRows(otherSiteId);
  const enabled = async () => (await (await request('/me', workerCookie)).json()).user.canEditInventory;
  const edits = [{ quantity: 19 }, { amount: 2 }, { qty: 3 }];
  expect(await enabled()).toBe(false);
  db.run('INSERT INTO inventory_edit_grants VALUES (?, ?, unixepoch()+600)', [worker, otherSiteId]);
  expect(await enabled()).toBe(false);
  db.run('UPDATE inventory_edit_grants SET site_id=?', [siteId]);
  expect(await enabled()).toBe(true);
  for (const [index, path] of own.entries()) {
    const edit = { action: 'edit', ...edits[index] };
    expect((await request(path, peerCookie, 'POST', edit)).status).toBe(403);
    expect((await request(foreign[index], workerCookie, 'POST', edit)).status).toBe(404);
    expect((await request(path, peerCookie, 'POST', { action: 'void' })).status).toBe(403);
    expect((await request(foreign[index], workerCookie, 'POST', { action: 'void' })).status).toBe(404);
    expect((await request(toVoid[index], workerCookie, 'POST', edit)).status).toBe(201);
    expect((await request(path, workerCookie, 'POST', edit)).status).toBe(201);
  }
  // Приход можно отменить только после отмены списания.
  expect((await request(toVoid[0], workerCookie, 'POST', { action: 'void' })).status).toBe(409);
  for (const path of toVoid.reverse()) {
    expect((await request(path, workerCookie, 'POST', { action: 'void' })).status).toBe(201);
    expect((await request(path, workerCookie, 'POST', { action: 'void' })).status).toBe(409);
  }
  expect((await request('/part-issues/1c', workerCookie, 'POST', {})).status).toBe(403);
  db.run('UPDATE inventory_edit_grants SET expires_at=unixepoch()');
  expect(await enabled()).toBe(false);
  for (const path of own) {
    expect((await request(path, workerCookie, 'POST', { action: 'void' })).status).toBe(403);
    expect((await request(path, workerCookie, 'POST', { action: 'edit' })).status).toBe(403);
  }
  expect((await request(own[0], managerCookie, 'POST', { action: 'edit', quantity: 18 })).status).toBe(201);
});

test('учёт всех участков доступен менеджерам без назначения, история сохраняет каждую версию', async () => {
  const author = Number(db.run(
    "INSERT INTO users (username,password_hash,role) VALUES ('second','unused','manager')",
  ).lastInsertRowid);
  const second = `gsm_sid=${sessions.create(author).token}`;
  const lot = Number(db.run(
    "INSERT INTO receipts (site_id,name,code,qty_initial,received_date,created_by) VALUES (?,'Топливо','F',20,?,?)",
    [otherSiteId, today, author],
  ).lastInsertRowid);
  const writeoff = Number(db.run(
    "INSERT INTO writeoffs (receipt_id,qty,writeoff_date,license_plate,reason,created_by) VALUES (?,1,?,'А123АА','Тест',?)",
    [lot, today, author],
  ).lastInsertRowid);
  const part = Number(db.run(
    "INSERT INTO part_issues (site_id,issue_date,part_number,name,qty,license_plate,recipient,created_by) VALUES (?,?,'1','Фильтр',1,'А123АА','Иван',?)",
    [otherSiteId, today, author],
  ).lastInsertRowid);
  const read = async (path: string, cookie = managerCookie) => {
    const response = await request(path, cookie);
    expect(response.status).toBe(200);
    return response.json();
  };
  const post = async (path: string, body: unknown, cookie = managerCookie) =>
    expect((await request(path, cookie, 'POST', body)).status).toBe(201);
  const filter = `/part-issues?siteId=${otherSiteId}`;
  for (const cookie of [managerCookie, second]) {
    expect((await read('/sites?inventory=1', cookie)).sites).toContainEqual(expect.objectContaining({ id: otherSiteId }));
    expect((await read(filter, cookie)).issues).toContainEqual(expect.objectContaining({ id: part }));
    expect((await read('/lots', cookie)).lots).toContainEqual(expect.objectContaining({ id: lot }));
  }
  expect((await read(filter, workerCookie)).issues).toEqual([]);
  expect((await request(`/lots/${lot}/history`, workerCookie)).status).toBe(404);
  expect((await request('/changes/stock', workerCookie)).status).toBe(403);
  expect((await request(`/changes/part?id=${part}`, workerCookie)).status).toBe(403);
  expect((await request('/changes/stock')).status).toBe(401);
  await post(`/receipts/${lot}/correct`, { action: 'edit', quantity: 18 });
  const path = `/writeoffs/${writeoff}/correct`;
  await post(path, { action: 'edit', amount: 2 });
  await post(path, { action: 'edit', amount: 3 }, second);
  expect((await read(`/lots/${lot}/history`)).lot.balance).toBe(15);
  const stock = await read(`/changes/writeoff?id=${writeoff}`);
  expect(stock.entries.map((e: { username: string; before: { qty: number }; after: { qty: number } }) =>
    [e.username, e.before.qty, e.after.qty])).toEqual([['second', 2, 3], ['manager', 1, 2]]);
  expect(stock.entries[0].at).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  await post(path, { action: 'void' });
  await post(`/receipts/${lot}/correct`, { action: 'void' });
  expect((await read('/changes/stock')).entries[0]).toMatchObject({
    kind: 'receipt', targetId: lot, action: 'void', before: { qty: 18 }, after: null,
  });
  const partPath = `/part-issues/${part}/correct`;
  await post(partPath, { action: 'edit', qty: 3, comment: 'Замена' });
  await post(partPath, { action: 'edit', comment: null }, second);
  for (const exported of [true, false]) await post('/part-issues/1c', { ids: [part], exported });
  const changes = (await read(`/changes/part?id=${part}`)).entries;
  expect(changes).toHaveLength(5);
  expect(changes).toContainEqual(expect.objectContaining({
    action: 'edit', username: 'second', before: expect.objectContaining({ qty: 3, comment: 'Замена' }),
    after: expect.objectContaining({ qty: 3, comment: null }),
  }));
});
