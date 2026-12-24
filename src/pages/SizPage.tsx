import { useEffect, useState, type FormEvent } from 'react';
import { Download, LogOut, Plus, UserPlus, Send, UserRound } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { Button, ChoiceField, Field, RemoveButton } from '../components/ui/FormControls';
import LoginPage from './gsm/LoginPage';
import { ApiError } from '../lib/gsmApi';
import { formatRu, todayMsk } from '../lib/gsmDates';
import { suits, shoes, heights, sizes, shoeSizes, type SizSession } from '../../server/lib/siz';

type Result = {
  filename: string;
  summary: string;
  file: string;
  delivery: { group: boolean; personal: boolean } | null;
};

async function request(path: string, body?: unknown) {
  const res = await fetch('/api/siz/' + path, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(res.status, res.status === 409 ? await res.json() : null);
  return res;
}

function newItem() {
  return { product: '', size: '', height: '', quantity: 1, previous: '', notes: '' };
}
function newEmployee() {
  return { id: '', items: [newItem()] };
}
type Employee = ReturnType<typeof newEmployee>;
type Item = ReturnType<typeof newItem>;

const panel = 'rounded-lg border border-gray-200 bg-white p-4 sm:p-5';
const products = [...suits, ...shoes];

function ItemFields({ item, number, change, remove }: {
  item: Item; number: number; change: (patch: Partial<Item>) => void; remove?: () => void;
}) {
  const footwear = shoes.some(name => name === item.product);
  return <div className="border-t border-gray-200 py-4">
    <div className="mb-2 flex h-7 items-center justify-between">
      <h3 className="font-semibold text-gray-700">Товар {number}</h3>
      {remove && <RemoveButton label={`Удалить товар ${number}`} onClick={remove} />}
    </div>
    <div className="grid grid-cols-12 gap-3 sm:gap-4">
      <ChoiceField className="col-span-8 md:col-span-4" label="Наименование товара"
        options={products} value={item.product} placeholder="Выберите СИЗ"
        onChange={product => {
          if (product !== item.product) change({ product, size: '', height: '' });
        }} />
      <ChoiceField className="col-span-4 md:col-span-2" label="Кол-во" options={['1', '2']}
        value={String(item.quantity)} onChange={v => change({ quantity: Number(v) })} />
      <ChoiceField className={footwear ? 'col-span-12 md:col-span-6' : 'col-span-6 md:col-span-3'}
        label={footwear ? 'Размер обуви' : 'Размер'} options={footwear ? shoeSizes : sizes}
        disabled={!item.product} value={item.size} onChange={size => change({ size })} />
      {!footwear && <ChoiceField className="col-span-6 md:col-span-3" label="Рост" options={heights}
        disabled={!item.product} value={item.height} onChange={height => change({ height })} />}
      <Field className="col-span-12 md:col-span-4" label="Предыдущая выдача СИЗ">{id =>
        <div className="relative">
          <input id={id} className="resource-input peer h-10 min-w-0 text-transparent focus:text-gray-900" type="date"
            min="1900-01-01" max={todayMsk()} value={item.previous}
            onChange={e => change({ previous: e.target.value })} />
          <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 peer-focus:hidden">
            {item.previous ? formatRu(item.previous).slice(0, 6) + item.previous.slice(2, 4) : <span className="text-gray-400">дд.мм.гг</span>}
          </span>
        </div>}
      </Field>
      <Field className="col-span-12 md:col-span-8" label="Примечания">{id =>
        <textarea id={id} rows={1} className="resource-input block h-10 min-h-10 resize-y py-[9px] placeholder:text-gray-400"
          maxLength={300} placeholder="Необязательно" value={item.notes}
          onChange={e => change({ notes: e.target.value })} />}
      </Field>
    </div>
  </div>;
}

export default function SizPage() {
  const [session, setSession] = useState<SizSession | null>();
  const [employees, setEmployees] = useState<Employee[]>([newEmployee()]);
  const [requestNo, setRequestNo] = useState('');
  const [siteId, setSiteId] = useState('');
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    request('me').then(res => res.json()).then(data => {
      if (current) setSession(data);
    }).catch(e => {
      if (!current) return;
      if (e instanceof ApiError && e.status === 401) setSession(null);
      else setError('Раздел СИЗ недоступен. Проверьте настройки доступа и справочник сотрудников.');
    });
    return () => { current = false; };
  }, []);

  function applyDirectory(data: SizSession) {
    const valid = new Set(data.staff.map(p => p.id));
    setSession(data);
    if (!data.sites.some(s => s.id === siteId)) setSiteId('');
    setEmployees(rows => rows.map(row => valid.has(row.id) ? row : { ...row, id: '' }));
  }

  function reset() {
    setEmployees([newEmployee()]);
    setSiteId('');
    setRequestNo('');
    setResult(undefined);
    setError('');
  }

  async function logout() {
    try {
      await request('logout', {});
      reset();
      setSession(null);
    } catch {
      setError('Не удалось выйти. Попробуйте ещё раз.');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const missing = event.currentTarget.querySelector<HTMLInputElement>('[data-missing]');
    if (missing) {
      missing.focus();
      setError('Заполните обязательные поля.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await request('orders', { requestNo, siteId, employees });
      setResult(await res.json());
      window.scrollTo(0, 0);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setSession(null);
      else if (e instanceof ApiError && e.status === 409) {
        applyDirectory(e.body as SizSession);
        setError('Справочник обновился. Проверьте участок и сотрудников.');
      } else if (e instanceof ApiError && e.status === 503) {
        setError('Табель недоступен. Заявка не отправлена. Повторите попытку позже.');
      } else if (e instanceof ApiError && e.status === 400) setError('Проверьте данные заявки и актуальность списка сотрудников.');
      else setError('Результат неизвестен. Перед повторной отправкой проверьте сообщения MAX.');
    } finally {
      setBusy(false);
    }
  }

  if (session === undefined) return <p className="p-8" role="status">{error || 'Загрузка…'}</p>;
  if (!session) return <LoginPage title="заказ СИЗ" login={async credentials => {
    await request('login', credentials);
    const res = await request('me');
    applyDirectory(await res.json());
    setError('');
  }} />;

  function update(i: number, patch: Partial<Employee>) {
    setEmployees(rows => rows.map((row, index) => index === i ? { ...row, ...patch } : row));
  }

  const sites = new Map(session.sites.map(s => [s.id, s.name]));
  const staff = new Map(session.staff.map(p => [p.id, p]));
  const selected = new Set(employees.map(e => e.id));

  return <main className="mx-auto max-w-5xl space-y-4 px-4 py-5 text-sm sm:px-6 sm:py-8">
    <AppHeader title="Заказ СИЗ" name={session.displayName}>
      <Button disabled={busy} onClick={logout} aria-label="Выйти" title="Выйти"
        className="min-h-8 shrink-0 gap-1.5 px-2 py-1 text-[11px] sm:px-3">
        <LogOut size={14}/><span className="hidden sm:inline">Выйти</span>
      </Button>
    </AppHeader>
    {result ? <section className={panel + ' space-y-4'}>
      <h2 className="text-lg font-bold">Файл заявки готов</h2>
      <p className="whitespace-pre-line">{result.summary}</p>
      {result.delivery && <div role="status">
        <p>Группа MAX — {result.delivery.group ? 'отправлено' : 'отправка не подтверждена'}</p>
        <p>Личный чат — {result.delivery.personal ? 'отправлено' : 'отправка не подтверждена'}</p>
      </div>}
      <div className="flex gap-3 flex-wrap">
        <a download={result.filename} href={'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,' + result.file}
          className="resource-button-primary inline-flex items-center gap-2"><Download size={16}/> Скачать Excel</a>
        <Button onClick={reset}>Новая заявка</Button>
      </div>
    </section> : <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-4 min-w-0">
        <div className={panel + ' grid gap-3 sm:grid-cols-2 sm:gap-4'}>
          <Field label="Номер заявки">{id =>
            <input id={id} className="resource-input h-10 placeholder:text-gray-400" type="text"
              name="requestNo" placeholder="Например, СП01" required maxLength={40} pattern=".*\S.*"
              value={requestNo} onChange={e => setRequestNo(e.target.value)} />}
          </Field>
          <ChoiceField label="Подразделение / участок" searchable options={Array.from(sites.keys())}
            display={id => sites.get(id) ?? ''} disabled={busy}
            value={siteId} placeholder="Выберите участок" onChange={setSiteId} />
          {!session.sites.length && <p className="mt-2 text-gray-500">Нет действующих участков.</p>}
          {!staff.size && <p className="mt-2 text-gray-500">Нет действующих сотрудников.</p>}
        </div>
        {employees.map((employee, i) => {
          const person = staff.get(employee.id);
          const available = session.staff.filter(p => p.id === employee.id || !selected.has(p.id));
          return <section key={i} className={panel}>
            <div className="mb-4 flex h-7 items-center justify-between">
              <h2 className="flex items-center gap-2 font-bold uppercase tracking-wide text-gray-700">
                <UserRound size={17} className="text-gray-400" /> Сотрудник № {i + 1}
              </h2>
              {employees.length > 1 && <RemoveButton label={`Удалить сотрудника № ${i + 1}`}
                onClick={() => setEmployees(employees.filter((_, n) => n !== i))} />}
            </div>
            <div className="mb-4 grid grid-cols-12 gap-3 sm:gap-4">
              <ChoiceField className="col-span-12 md:col-span-6" label="ФИО" searchable
                disabled={busy || !staff.size}
                placeholder="Выберите сотрудника" options={available.map(p => p.id)}
                display={id => staff.get(id)?.name ?? ''} value={employee.id} onChange={id => update(i, { id })} />
              <Field className="col-span-12 md:col-span-6" label="Должность">{id =>
                <input id={id} readOnly className="resource-input h-10 bg-gray-50 placeholder:text-gray-400"
                  placeholder="Заполнится автоматически" value={person?.position ?? ''} />}
              </Field>
            </div>
            {employee.items.map((item, j) => <ItemFields key={j} item={item} number={j + 1}
              change={patch => update(i, { items: employee.items.map((v, k) => k === j ? { ...v, ...patch } : v) })}
              remove={employee.items.length > 1 ? () => update(i, { items: employee.items.filter((_, k) => k !== j) }) : undefined} />)}
            <Button className="w-full border-dashed" onClick={() => update(i, { items: [...employee.items, newItem()] })}>
              <Plus size={16}/> Добавить товар
            </Button>
          </section>;
        })}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
          <Button disabled={employees.length >= session.staff.length} onClick={() => setEmployees([...employees, newEmployee()])}>
            <UserPlus size={16}/> Добавить сотрудника
          </Button>
          <Button primary type="submit" disabled={!siteId || !staff.size}><Send size={16}/>{busy ? 'Обработка…' : session.mode === 'live' ? 'Отправить в MAX' : 'Сформировать заявку'}</Button>
        </div>
      </fieldset>
    </form>}
    {error && <p role="alert" className="text-red-600">{error}</p>}
  </main>;
}
