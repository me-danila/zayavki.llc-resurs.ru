// Зеркало бэкенд-контракта §4 (docs/gsm-roadmap.md). Источник истины — сервер.
// Эти типы — то, что приходит/уходит по /api/gsm/*.

export type Role = 'superadmin' | 'manager' | 'worker';

// Права матрицы RBAC (server/repo/types.ts). Супер-админ имеет все неявно.
export const ALL_PERMISSIONS = [
  'sites.manage',
  'users.manage',
  'access.manage',
  'initiators.manage',
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

// Человекочитаемые подписи галочек в матрице прав.
export const PERMISSION_LABELS: Record<Permission, string> = {
  'sites.manage': 'Участки',
  'users.manage': 'Сотрудники',
  'access.manage': 'Доступы к участкам',
  'initiators.manage': 'Инициаторы',
};

// Управляемый участок (раньше был статичный LOTS). active=false → архивный (is_active=0).
export type Site = {
  id: number;
  name: string;
  active: boolean;
  allowBackdatedWriteoffs: boolean;
};

export type User = {
  id: number;
  username: string;
  displayName: string | null;
  role: Role;
  siteId: number | null;
  siteName: string | null;
  canEditInventory: boolean;
  // Эффективные права (у супер-админа — все) и область видимости участков
  // (null = все участки). Приходят в ответах /login и /me.
  permissions: Permission[];
  siteIds: number[] | null;
};

// Строка админки пользователей (GET /users).
export type AdminUser = {
  id: number;
  username: string;
  displayName: string | null;
  role: Role;
  siteId: number | null;
  siteName: string | null;
  active: boolean;
  permissions: Permission[];
  siteIds: number[];
};

// Инициатор заявки (справочник в БД, GET /api/initiators публично).
export type Initiator = {
  id: number;
  name: string;
  position: string;
  active: boolean;
};

// Расход штучных материалов (v6). Значения ЭФФЕКТИВНЫЕ (с учётом корректировки);
// voided=true — запись отменена, показываем зачёркнутой.
export type PartIssue = {
  id: number;
  siteId: number;
  siteName: string;
  issueDate: string;
  partNumber: string;
  name: string;
  qty: number;
  licensePlate: string;
  recipient: string;
  comment: string | null;
  voided: boolean;
  // v8: строка перенесена в 1С — уходит в архив журнала, правка запрещена.
  exported: boolean;
  author: { username: string; displayName: string | null };
  export1c?: {
    date: string;
    author: { username: string; displayName: string | null };
  };
  correction?: {
    action: 'void' | 'edit';
    date: string;
    author: { username: string; displayName: string | null };
    original: {
      issueDate: string;
      partNumber: string;
      name: string;
      qty: number;
      licensePlate: string;
      recipient: string;
      comment: string | null;
    };
  };
};

// Фильтр журнала расхода (query-параметры GET /part-issues).
export type PartIssueFilter = {
  siteId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  licensePlate?: string;
  authorId?: number;
  // Статус переноса в 1С. Без значения сервер отдаёт всё.
  status?: PartIssueStatus;
};

export type PartIssueStatus = 'actual' | 'voided' | 'exported' | 'all';

export type Lot = {
  id: number;
  name: string;
  code: string;
  siteId: number;
  siteName: string;
  unit: string;
  initialQty: number;
  balance: number;
  receivedDate: string;
  author: { username: string; displayName: string | null };
};

export type HistoryEvent = {
  kind: 'receipt' | 'writeoff' | 'transfer_out' | 'transfer_in';
  date: string;
  qty: number;
  balanceAfter: number;
  licensePlate?: string;
  reason?: string;
  // На чей участок ушло (transfer_out) / с чьего пришло (transfer_in).
  counterSiteName?: string;
  author: { username: string; displayName: string | null };
  // id списания — для кнопок отмены/правки (у прихода есть id партии).
  writeoffId?: number;
  // Действующая корректировка (v4): значения события уже эффективные,
  // original — то, что было ДО корректировки; date — день правки (YYYY-MM-DD).
  correction?: {
    action: 'void' | 'edit';
    author: { username: string; displayName: string | null };
    date: string;
    original: {
      qty: number;
      date: string;
      licensePlate?: string;
      reason?: string;
      name?: string;
      code?: string;
      unit?: string;
    };
  };
};

// Сотрудник (воркер) в списке менеджера — ответ GET /api/gsm/employees.
// active=false → архивный (soft-delete is_active=0): показываем замьюченным
// с кнопкой «Восстановить». Активные приходят с сервера сверху.
export type Employee = {
  id: number;
  username: string;
  displayName: string | null;
  siteId: number | null;
  siteName: string | null;
  active: boolean;
};

export type InventoryChange = {
  kind: 'receipt' | 'writeoff' | 'part';
  targetId: number;
  site: string;
  name: string;
  action: 'create' | 'edit' | 'void' | 'mark' | 'unmark';
  username: string;
  displayName: string | null;
  at: string;
  before: Record<string, string | number | null> | null;
  after: Record<string, string | number | null> | null;
};

export type ChangeTarget = { kind: 'stock' } | { kind: InventoryChange['kind']; id: number };
