import React from 'react';
import { Loader2 } from 'lucide-react';
import { ApiError, correctPartIssue } from '../../lib/gsmApi';
import type { PartIssue } from '../../lib/gsmTypes';
import Modal from './Modal';

interface PartIssueVoidModalProps {
  voiding: PartIssue;
  onClose: () => void;
  onSaved: () => void;
}

const PartIssueVoidModal: React.FC<PartIssueVoidModalProps> = ({ voiding, onClose, onSaved }) => {
  const [busy, setBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const onVoid = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await correctPartIssue(voiding.id, { action: 'void' });
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setActionError('Нет доступа к отмене. Обновите страницу.');
        return;
      }
      setActionError(
        err instanceof ApiError && err.status === 409
          ? 'Запись уже отменена или списана в 1С.'
          : 'Не удалось отменить запись.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Отмена записи">
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          {voiding.name} № {voiding.partNumber}, {voiding.qty} шт —{' '}
          {voiding.licensePlate}, {voiding.recipient}.
        </p>
        <p className="text-[11px] text-gray-400">
          Запись останется в журнале зачёркнутой и перестанет учитываться в итогах.
          Вернуть её обратно нельзя.
        </p>

        {actionError && <p className="text-xs text-red-500">{actionError}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-gray-200 px-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-gray-900"
          >
            Оставить
          </button>
          <button
            type="button"
            onClick={() => void onVoid()}
            disabled={busy}
            className="flex h-10 items-center gap-2 rounded-lg bg-red-600 px-5 text-xs font-bold uppercase tracking-widest text-white hover:bg-red-700 disabled:opacity-50"
          >
            Отменить запись
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default PartIssueVoidModal;
