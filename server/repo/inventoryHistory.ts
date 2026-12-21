import { db } from "../db";

type Snapshot = Record<string, string | number | null>;
type Entry = {
  kind: "receipt" | "writeoff" | "part";
  targetId: number;
  site: string;
  name: string;
  action: "create" | "edit" | "void" | "mark" | "unmark";
  username: string;
  displayName: string | null;
  at: string;
  before: string | null;
  after: string | null;
};

function decode(row: Entry) {
  return {
    ...row,
    before: row.before ? JSON.parse(row.before) as Snapshot : null,
    after: row.after ? JSON.parse(row.after) as Snapshot : null,
  };
}

// Предыдущая версия по id, включая несколько правок в одну секунду.
// Читаем исходные таблицы, чтобы отмена прихода не скрыла историю партии.
export function stockChanges(kind: "stock" | "receipt" | "writeoff", id: number, offset: number) {
  const filter = kind === "stock" ? "" : "WHERE target_kind = ? AND target_id = ?";
  const args = kind === "stock" ? [offset] : [kind, id, offset];
  return db.query<Entry, (string | number)[]>(`
    WITH page AS (
      SELECT * FROM corrections ${filter} ORDER BY id DESC LIMIT 51 OFFSET ?
    )
    SELECT c.target_kind kind, c.target_id targetId, s.name site, r.name, c.action,
           u.username, u.display_name displayName, datetime(c.created_at, '+3 hours') at,
           CASE WHEN w.id IS NULL THEN json_object(
             'date', coalesce(p.new_date,r.received_date), 'qty', coalesce(p.new_qty,r.qty_initial),
             'name', coalesce(p.new_name,r.name), 'code', coalesce(p.new_code,r.code), 'unit', coalesce(p.new_unit,r.unit))
           ELSE json_object('date', coalesce(p.new_date,w.writeoff_date), 'qty', coalesce(p.new_qty,w.qty),
             'plate', coalesce(p.new_license_plate,w.license_plate), 'reason', coalesce(p.new_reason,w.reason)) END AS "before",
           CASE WHEN c.action = 'void' THEN NULL
             WHEN w.id IS NULL THEN json_object('date',c.new_date,'qty',c.new_qty,'name',c.new_name,'code',c.new_code,'unit',c.new_unit)
             ELSE json_object('date',c.new_date,'qty',c.new_qty,'plate',c.new_license_plate,'reason',c.new_reason)
           END AS "after"
    FROM page c
    LEFT JOIN corrections p ON p.id = (
      SELECT max(id) FROM corrections WHERE target_kind=c.target_kind AND target_id=c.target_id AND id<c.id
    )
    LEFT JOIN writeoffs w ON c.target_kind='writeoff' AND w.id=c.target_id
    JOIN receipts r ON r.id=CASE WHEN c.target_kind='receipt' THEN c.target_id ELSE w.receipt_id END
    JOIN sites s ON s.id=r.site_id
    JOIN users u ON u.id=c.created_by
    ORDER BY c.id DESC
  `).all(...args).map(decode);
}

export function partChanges(id: number) {
  const rows = db.query<Entry, [number]>(`
    WITH events AS (
      SELECT 0 seq, 'create' action, created_at, created_by,
        json_object('date',issue_date,'qty',qty,'number',part_number,'name',name,
                    'plate',license_plate,'recipient',recipient,'comment',comment) snapshot
      FROM part_issues WHERE id=?1
      UNION ALL
      SELECT id, action, created_at, created_by,
        CASE WHEN action='edit' THEN json_object('date',new_date,'qty',new_qty,'number',new_part_number,
          'name',new_name,'plate',new_license_plate,'recipient',new_recipient,'comment',new_comment) END
      FROM part_issue_corrections WHERE target_id=?1
      UNION ALL
      SELECT id, action, created_at, created_by, NULL FROM part_issue_1c WHERE target_id=?1
    )
    SELECT 'part' kind, i.id targetId, s.name site, i.name, e.action, u.username, u.display_name displayName,
           datetime(e.created_at, '+3 hours') at, NULL AS "before", e.snapshot AS "after"
    FROM events e JOIN users u ON u.id=e.created_by
    JOIN part_issues i ON i.id=?1 JOIN sites s ON s.id=i.site_id
    ORDER BY e.created_at, e.seq, e.action
  `).all(id);
  let previous: Snapshot | null = null;
  return rows.map((row) => {
    const event = decode(row);
    if (event.action === "edit" || event.action === "void") event.before = previous;
    if (event.after) previous = event.after;
    return event;
  }).reverse();
}
