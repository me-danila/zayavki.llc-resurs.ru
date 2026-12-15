// Список расхода материалов, внесённого механиком (его участок, свежие сверху).
// reloadKey меняется после сохранения новой серии — это и есть сигнал перезапросить.

import React from 'react';
import PartIssueVoidModal from './PartIssueVoidModal';
import PartIssueEditModal from './PartIssueEditModal';
import { Loader2 } from 'lucide-react';
import * as api from '../../lib/gsmApi';
import type { PartIssue } from '../../lib/gsmTypes';
import { formatRu } from '../../lib/gsmDates';

export interface PartIssuesListProps {
  reloadKey: number;
  canEdit: boolean;
}

const PartIssuesList: React.FC<PartIssuesListProps> = ({ reloadKey, canEdit }) => {
  const [voiding, setVoiding] = React.useState<PartIssue | null>(null);
  const [editing, setEditing] = React.useState<PartIssue | null>(null);
  const [revision, setRevision] = React.useState(0);
  const [issues, setIssues] = React.useState<PartIssue[] | null>(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    api.getPartIssues().then(
      (list) => {
        if (!alive) return;
        setIssues(list);
        setError(false);
      },
      () => {
        if (alive) setError(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [reloadKey, revision]);

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-gray-700">
          Внесённый расход
        </h2>
        <p className="mt-0.5 text-[11px] text-gray-400">
          {canEdit ? 'Правка и отмена временно доступны до списания в 1С.' : 'Если ошиблись — сообщите менеджеру.'}
        </p>
      </div>

      {issues === null && !error && (
        <div className="flex items-center gap-2 px-4 py-5 text-xs text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          Загрузка…
        </div>
      )}
      {error && (
        <p className="px-4 py-5 text-xs text-red-500">Не удалось загрузить список.</p>
      )}
      {issues !== null && issues.length === 0 && !error && (
        <p className="px-4 py-5 text-xs text-gray-400">Записей пока нет.</p>
      )}

      <div className="divide-y divide-gray-50">
        {issues?.map((i) => (
          <div
            key={i.id}
            className={`flex items-start justify-between gap-3 px-4 py-3 ${
              i.voided ? 'opacity-50' : ''
            }`}
          >
            <div className="min-w-0">
              <p
                className={`truncate text-sm font-bold text-gray-900 ${
                  i.voided ? 'line-through' : ''
                }`}
              >
                {i.name}
              </p>
              <p className="truncate text-[11px] text-gray-400">
                № {i.partNumber} · {i.licensePlate} · {i.recipient}
              </p>
              {i.comment && (
                <p className="truncate text-[11px] text-gray-500">
                  Комментарий: {i.comment}
                </p>
              )}
              {i.voided && (
                <p className="text-[11px] text-red-500">отменено</p>
              )}
              {i.correction?.action === 'edit' && (
                <p className="text-[11px] text-amber-600">исправлено</p>
              )}
            </div>
            <div className="shrink-0 text-right">
              <div
                className={`text-sm font-bold ${
                  i.voided ? 'text-gray-400 line-through' : 'text-gray-900'
                }`}
              >
                {i.qty} шт
              </div>
              <div className="text-[11px] text-gray-400">{formatRu(i.issueDate)}</div>
              {canEdit && !i.voided && !i.exported && (
                <div className="flex flex-col items-end">
                  <button
                    type="button"
                    className="py-2 text-sm font-bold text-blue-700"
                    onClick={() => setEditing(i)}
                  >
                    Править
                  </button>
                  <button
                    type="button"
                    className="py-2 text-sm font-bold text-red-700"
                    onClick={() => setVoiding(i)}
                  >
                    Отменить
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {canEdit && voiding && (
        <PartIssueVoidModal
          voiding={voiding}
          onClose={() => setVoiding(null)}
          onSaved={() => {
            setVoiding(null);
            setRevision((value) => value + 1);
          }}
        />
      )}
      {canEdit && editing && (
        <PartIssueEditModal
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </div>
  );
};

export default PartIssuesList;
