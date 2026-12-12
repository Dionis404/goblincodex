import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { TypeIcon } from './ui';
import './type-picker.css';

interface Props {
  label: string;
  hideLabel?: boolean;
  value: string;
  options: { id: string; label: string }[];
  onChange: (id: string) => void;
}

export default function TypePicker({ label, hideLabel, value, options, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const menu = list.current;
    const selected = menu?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (menu && selected) {
      selected.focus({ preventScroll: true });
      menu.scrollTop = selected.offsetTop - (menu.clientHeight - selected.offsetHeight) / 2;
    }
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !field.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function handleListKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    const index = buttons.findIndex((button) => button === document.activeElement);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? buttons.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next]?.focus();
  }

  const selected = options.find((option) => option.id === value);

  return (
    <div className="yk-duel-type" ref={field} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <span id={`${id}-label`} hidden={hideLabel}>{label}</span>
      <button
        ref={trigger}
        type="button"
        className="yk-select yk-duel-type-button"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-options` : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <TypeIcon type={value} /> <span className="yk-duel-type-value" id={`${id}-value`}>{selected?.label}</span>
      </button>
      {open && (
        <div ref={list} id={`${id}-options`} className="yk-duel-type-menu" role="listbox"
          aria-labelledby={`${id}-label`} onKeyDown={handleListKey}>
          {options.map((option) => (
            <button type="button" className="yk-duel-type-option" role="option" aria-selected={value === option.id} key={option.id} tabIndex={-1}
              onClick={() => { onChange(option.id); close(); }}>
              <TypeIcon type={option.id} /> <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
