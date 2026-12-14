import React from 'react';
import { Copy } from 'lucide-react';
import Modal from './Modal';

export interface Credentials {
  displayName: string;
  username: string;
  password: string;
}

export default function CreatedCredentials({
  credentials,
  onClose,
}: {
  credentials: Credentials;
  onClose: () => void;
}) {
  const [status, setStatus] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  const { displayName, username, password } = credentials;
  const text = `Логин: ${username}\nПароль: ${password}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <Modal open onClose={onClose} title="Доступ создан">
      <p className="break-words font-semibold">{displayName}</p>
      <p className="mt-1 text-sm text-gray-600">
        Скопируйте данные для входа. После закрытия окна пароль больше не покажется.
      </p>
      <pre className="my-4 select-all whitespace-pre-wrap break-all rounded-lg bg-gray-50 p-3 text-sm">{text}</pre>
      <button
        type="button"
        onClick={copy}
        className="flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-3 text-sm font-bold text-white"
      >
        <Copy className="h-4 w-4" />
        Скопировать логин и пароль
      </button>
      <p role="status" className="mt-2 text-sm">
        {status === 'copied' && 'Скопировано'}
        {status === 'failed' && 'Не удалось скопировать. Выделите текст выше и скопируйте вручную.'}
      </p>
    </Modal>
  );
}
