import React from 'react';
import { Loader2 } from 'lucide-react';
import * as api from '../../lib/gsmApi';
import { ApiError } from '../../lib/gsmApi';
import type { PartIssue } from '../../lib/gsmTypes';
import { LICENSE_PLATES } from '../../data/licenceNumberData';
import { Combobox } from '../ui/Combobox';
import Modal from './Modal';

// Черновик правки: строковые поля, чтобы не спорить с пустым вводом.
type EditDraft = {
  issueDate: string;
  partNumber: string;
  name: string;
  qty: string;
  licensePlate: string;
  recipient: string;
  comment: string;
};

function draftFrom(issue: PartIssue): EditDraft {
  return {
    issueDate: issue.issueDate,
    partNumber: issue.partNumber,
    name: issue.name,
    qty: String(issue.qty),
    licensePlate: issue.licensePlate,
    recipient: issue.recipient,
    comment: issue.comment ?? '',
  };
}

interface Props {
  editing: PartIssue;
  onClose: () => void;
  onSaved: () => void;
}

export default function PartIssueEditModal({ editing, onClose, onSaved }: Props) {
  const [draft, setDraft] = React.useState(() => draftFrom(editing));
  const [busy, setBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const onSaveEdit = async () => {
    const qty = Number(draft.qty);
    if (
      !draft.partNumber.trim() ||
      !draft.name.trim() ||
      !Number.isInteger(qty) ||
      qty <= 0 ||
      !draft.licensePlate.trim() ||
      !draft.recipient.trim()
    ) {
      setActionError('Заполните все поля, количество — целое число больше нуля.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await api.correctPartIssue(editing.id, {
        action: 'edit',
        issueDate: draft.issueDate,
        partNumber: draft.partNumber.trim(),
        name: draft.name.trim(),
        qty,
        licensePlate: draft.licensePlate.trim(),
        recipient: draft.recipient.trim(),
        comment: draft.comment.trim() ? draft.comment.trim() : null,
      });
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setActionError('Нет доступа к правке. Обновите страницу.');
      } else if (err instanceof ApiError && err.status === 409) {
        setActionError('Запись отменена или списана в 1С.');
      } else {
        setActionError('Не удалось сохранить правку.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Правка: ${editing.name}`}
      wide
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="resource-label">Дата</label>
            <input
              type="date"
              value={draft.issueDate}
              onChange={(e) => setDraft({ ...draft, issueDate: e.target.value })}
              className="resource-input text-sm"
            />
          </div>
          <div>
            <label className="resource-label">Номер детали</label>
            <input
              type="text"
              value={draft.partNumber}
              onChange={(e) => setDraft({ ...draft, partNumber: e.target.value })}
              className="resource-input text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="resource-label">Наименование</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="resource-input text-sm"
            />
          </div>
          <div>
            <label className="resource-label">Кол-во</label>
            <input
              type="text"
              inputMode="numeric"
              value={draft.qty}
              onChange={(e) => setDraft({ ...draft, qty: e.target.value })}
              className="resource-input text-sm"
            />
          </div>
          <div>
            <label className="resource-label">Гос. номер</label>
            <Combobox
              options={LICENSE_PLATES}
              value={draft.licensePlate}
              onChange={(v) => setDraft({ ...draft, licensePlate: v })}
              placeholder="Номер..."
            />
          </div>
          <div className="sm:col-span-2">
            <label className="resource-label">Получил</label>
            <input
              type="text"
              value={draft.recipient}
              onChange={(e) => setDraft({ ...draft, recipient: e.target.value })}
              className="resource-input text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="resource-label">
              Комментарий <span className="text-gray-300">— не обязательно</span>
            </label>
            <input
              type="text"
              value={draft.comment}
              onChange={(e) => setDraft({ ...draft, comment: e.target.value })}
              className="resource-input text-sm"
            />
          </div>
        </div>

        {actionError && <p className="text-xs text-red-500">{actionError}</p>}

        <p className="text-[11px] text-gray-400">
          Исходные значения сохранятся в истории — правка не затирает запись.
        </p>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-gray-200 px-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-gray-900"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={() => void onSaveEdit()}
            disabled={busy}
            className="flex h-10 items-center gap-2 rounded-lg bg-gray-900 px-5 text-xs font-bold uppercase tracking-widest text-white hover:bg-black disabled:opacity-50"
          >
            Сохранить
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          </button>
        </div>
      </div>
    </Modal>
  );
}
