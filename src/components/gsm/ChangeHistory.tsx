import { useEffect, useState } from 'react';
import { getChanges } from '../../lib/gsmApi';
import { formatRu } from '../../lib/gsmDates';
import type { ChangeTarget, InventoryChange } from '../../lib/gsmTypes';
import Modal from './Modal';

const labels: Record<string, string> = {
  date: 'Дата', qty: 'Количество', name: 'Название', code: 'Код', unit: 'Ед. изм.',
  plate: 'Гос. номер', reason: 'Причина', recipient: 'Получатель',
  number: 'Номер детали', comment: 'Комментарий',
};
const actions = {
  create: 'Создание', edit: 'Правка', void: 'Отмена',
  mark: 'Списание в 1С', unmark: 'Возврат из 1С',
};
const kinds = { receipt: 'Приход', writeoff: 'Списание', part: 'Материал' };

function Change({ entry }: { entry: InventoryChange }) {
  const { before, after, at, displayName, username } = entry;
  const keys = Object.keys(after ?? before ?? {}).filter(
    (key) => !before || !after || before[key] !== after[key],
  );
  const value = (key: string, v: string | number | null) =>
    key === 'date' ? formatRu(String(v)) : v ?? '—';
  return (
    <li className="space-y-1 break-words border-b py-3 text-xs text-gray-700">
      <strong>{actions[entry.action]} · {entry.site} · {kinds[entry.kind]} №{entry.targetId} · {entry.name}</strong>
      <p>{displayName ? `${displayName} (${username})` : username} · {formatRu(at.slice(0, 10))} {at.slice(11)} МСК</p>
      {keys.map((key) => (
        <p key={key}>
          {labels[key]} · {before && value(key, before[key])}
          {before && after && ' → '}{after && value(key, after[key])}
        </p>
      ))}
      {entry.action === 'edit' && !keys.length && <p>Без изменения значений</p>}
    </li>
  );
}

function HistoryPage({ target, offset, next }: {
  target: ChangeTarget;
  offset: number;
  next: (offset: number) => void;
}) {
  const [page, setPage] = useState<Awaited<ReturnType<typeof getChanges>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    getChanges(target, offset).then(
      (data) => { if (alive) setPage(data); },
      () => { if (alive) setFailed(true); },
    );
    return () => { alive = false; };
  }, [target, offset]);
  if (failed) return <p role="alert">Не удалось загрузить историю.</p>;
  if (!page) return <p>Загрузка…</p>;
  return (
    <>
      {!page.entries.length && <p>Изменений нет.</p>}
      <ol className="max-h-[60vh] overflow-y-auto">
        {page.entries.map((entry, i) => <Change key={i} entry={entry} />)}
      </ol>
      <div className="mt-2 flex gap-4 text-xs font-bold">
        {offset > 0 && <button type="button" onClick={() => next(offset - 50)}>Новее</button>}
        {page.more && <button type="button" onClick={() => next(offset + page.entries.length)}>Старее</button>}
      </div>
    </>
  );
}

export default function ChangeHistory(target: ChangeTarget) {
  const [offset, setOffset] = useState<number | null>(null);
  return (
    <>
      <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={() => setOffset(0)}>
        История изменений
      </button>
      {offset !== null && (
        <Modal open onClose={() => setOffset(null)} title="История изменений">
          <HistoryPage key={offset} target={target} offset={offset} next={setOffset} />
        </Modal>
      )}
    </>
  );
}
