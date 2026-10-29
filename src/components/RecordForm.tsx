import { useState, type FormEvent } from 'react';
export interface Field {
  key: string;
  label: string;
  type?: string;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  required?: boolean;
  wide?: boolean;
}
export function RecordForm({
  fields,
  initial,
  onSave,
  onCancel,
  submit = 'Salvar registro',
}: {
  fields: Field[];
  initial: Record<string, string | number>;
  onSave: (values: Record<string, string>) => void | Promise<void>;
  onCancel: () => void;
  submit?: string;
}) {
  const [error, setError] = useState('');
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const entries = Object.fromEntries(
        new FormData(e.currentTarget).entries(),
      ) as Record<string, string>;
      await onSave(entries);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Verifique os dados do formulário.',
      );
    }
  }
  return (
    <form onSubmit={save}>
      <div className="form-grid">
        {fields.map((f) => (
          <label key={f.key} className={`field ${f.wide ? 'wide' : ''}`}>
            {f.label}
            {f.options ? (
              <select
                aria-label={f.label}
                name={f.key}
                required={f.required !== false}
                defaultValue={initial[f.key] ?? ''}
              >
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea
                aria-label={f.label}
                name={f.key}
                required={f.required !== false}
                defaultValue={initial[f.key] ?? ''}
              />
            ) : (
              <input
                aria-label={f.label}
                name={f.key}
                type={f.type || 'text'}
                required={f.required !== false}
                defaultValue={initial[f.key] ?? ''}
                min={f.min}
                max={f.max}
                step={f.type === 'number' ? 'any' : undefined}
              />
            )}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Cancelar
        </button>
        <button className="primary" type="submit">
          {submit}
        </button>
      </div>
    </form>
  );
}
export const options = (values: string[]) =>
  values.map((v) => ({ value: v, label: v }));
export const localInput = (value: string) => {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
