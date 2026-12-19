import { useId, useRef, type ReactNode } from 'react';
import './BoostPanel.css';

export function countSelectedBoosts(values: object): number {
  return Object.values(values).filter((value) => value === true || (typeof value === 'number' && value > 0)).length;
}

/** Standard modal for boost controls. Calculators continue to own their state. */
export default function BoostPanel({
  title = 'Бусты',
  triggerLabel,
  status,
  count,
  subtitle,
  controls,
  footer,
  children,
}: {
  title?: string;
  triggerLabel?: string;
  status?: string;
  count?: number;
  subtitle?: string;
  controls?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const badge = status ?? (count != null ? `Выбрано: ${count}` : null);

  return (
    <div className="ref-boost-panel">
      <button type="button" className="gc-boost-trigger" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        {triggerLabel ?? title} {badge && <span className="gc-boost-badge">{badge}</span>}
      </button>
      <dialog className="gc-boost-dialog" ref={ref} aria-labelledby={titleId} onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}>
        <div className="gc-boost-shell">
          <header className="gc-boost-head">
            <div>
              {subtitle && <small>{subtitle}</small>}
              <h2 id={titleId}>{title}</h2>
            </div>
            <button type="button" className="gc-boost-close" aria-label="Закрыть" onClick={() => ref.current?.close()}>×</button>
          </header>
          {controls && <div className="gc-boost-controls">{controls}</div>}
          <div className="gc-boost-body">{children}</div>
          <footer className="gc-boost-footer">
            {footer}
            <button type="button" className="gc-boost-done" onClick={() => ref.current?.close()}>Готово</button>
          </footer>
        </div>
      </dialog>
    </div>
  );
}
