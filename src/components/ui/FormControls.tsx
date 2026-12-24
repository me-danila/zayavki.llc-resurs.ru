import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { Check, ChevronDown, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export function Field({ label, className, children }: {
  label: string;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return <div className={cn('min-w-0', className)}>
    <label htmlFor={id} className="resource-label">{label}</label>
    {children(id)}
  </div>;
}

export function ChoiceField({ label, className, options, value, onChange, placeholder = 'Выберите',
  disabled, display = v => v, searchable = false }: {
  label: string;
  className?: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  display?: (value: string) => string;
  searchable?: boolean;
}) {
  const [query, setQuery] = useState('');
  const filtered = query ? options.filter(v => display(v).toLowerCase().includes(query.trim().toLowerCase())) : options;
  return <Field label={label} className={className}>{id =>
    <Combobox value={value} onChange={v => { if (v) onChange(v); }} disabled={disabled}
      immediate onClose={() => setQuery('')}>
      <div className="relative">
        <ComboboxInput id={id} aria-required="true" data-missing={!disabled && !value || undefined}
          autoComplete="off" placeholder={placeholder} displayValue={(v: string) => v ? display(v) : ''}
          readOnly={!searchable} onChange={e => setQuery(e.target.value)}
          onFocus={e => e.currentTarget.select()}
          className={cn('resource-input h-10 pr-9 text-sm placeholder:text-gray-400', !searchable && 'cursor-pointer')} />
        <ComboboxButton aria-label={`Выбрать: ${label}`}
          className={cn('absolute inset-y-0 right-0 flex items-center justify-end pr-3 text-gray-500', !searchable && 'w-full')}>
          <ChevronDown size={16} />
        </ComboboxButton>
      </div>
      <ComboboxOptions anchor={{ to: 'bottom start', gap: 4 }} modal={false}
        className="z-50 max-h-60 w-(--input-width) overflow-auto rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg outline-none">
        {filtered.map(v => <ComboboxOption key={v} value={v}
          className="group flex cursor-pointer items-center justify-between gap-1 rounded-md px-2 py-2 text-gray-800 data-focus:bg-gray-100 data-selected:font-medium">
          {display(v)}<Check size={15} className="invisible shrink-0 group-data-selected:visible" />
        </ComboboxOption>)}
        {!filtered.length && <p className="p-2 text-gray-500">Ничего не найдено</p>}
      </ComboboxOptions>
    </Combobox>
  }</Field>;
}

export function Button({ className, primary, type = 'button', ...props }: ComponentProps<'button'> & { primary?: boolean }) {
  return <button type={type} className={cn(primary ? 'resource-button-primary' : 'resource-button-secondary',
    'inline-flex min-h-10 items-center justify-center gap-2 disabled:opacity-50', className)} {...props}/>;
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick}
    className="resource-button-danger -mr-2 text-gray-400 hover:text-red-600"><Trash2 size={16} /></button>;
}
