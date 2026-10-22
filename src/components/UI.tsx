import { useEffect, useRef, type ReactNode } from 'react';
import { X, Search, ArrowUpRight, Info } from 'lucide-react';
export function Badge({ children }: { children: ReactNode }) {
  const s = String(children);
  return (
    <span
      className={`badge ${/Crítico|vencida|Parado|Parada|atrasad/i.test(s) ? 'red' : /Alto|Em manutenção|Aberta|próxima/i.test(s) ? 'amber' : /Disponível|Concluída|Resolvido|Ativo/i.test(s) ? 'green' : 'blue'}`}
    >
      {children}
    </span>
  );
}
export function PageTitle({
  eyebrow = 'INTELIGÊNCIA OPERACIONAL',
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Stat({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: ReactNode;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
export function Panel({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {description && <p className="muted small">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Empty({
  text = 'Nenhum registro para os filtros selecionados.',
}: {
  text?: string;
}) {
  return (
    <div className="empty">
      <Info size={24} />
      <p>{text}</p>
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current
      ?.querySelector<HTMLElement>('input,select,textarea,button')
      ?.focus();
    return () => previous?.focus();
  }, []);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'Tab') {
            const items = Array.from(
              ref.current?.querySelectorAll<HTMLElement>(
                'button,input,select,textarea,a[href]',
              ) || [],
            ).filter((x) => !x.hasAttribute('disabled'));
            const first = items[0],
              last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="panel-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={22} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function SearchBar({
  search,
  setSearch,
  children,
}: {
  search: string;
  setSearch: (s: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="toolbar">
      <div className="search">
        <Search size={18} />
        <input
          placeholder="Pesquisar registros…"
          aria-label="Pesquisar registros"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {children}
    </div>
  );
}
export const linkIcon = <ArrowUpRight size={17} />;
