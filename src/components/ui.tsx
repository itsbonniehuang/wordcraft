import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { play } from '../audio/audio';

export function Modal({ title, children, onClose, wide, className, closeLabel = 'Close' }: { title: string; children: ReactNode; onClose?: () => void; wide?: boolean; className?: string; closeLabel?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'wide' : ''} ${className ?? ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header className="modal-head">
          <h2>{title}</h2>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label={closeLabel}>
              <Icon name="close" />
            </button>
          )}
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Button({
  children,
  onClick,
  kind = 'secondary',
  disabled,
  icon,
  className = '',
  title,
  small,
}: {
  children?: ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
  disabled?: boolean;
  icon?: string;
  className?: string;
  title?: string;
  small?: boolean;
}) {
  return (
    <button
      className={`btn btn-${kind} ${small ? 'btn-small' : ''} ${className}`}
      disabled={disabled}
      title={title}
      onClick={() => {
        play('click');
        onClick?.();
      }}
    >
      {icon && <Icon name={icon} size={small ? 16 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function Toggle({ label, value, onChange, hint, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string; disabled?: boolean }) {
  return (
    <label className={`field toggle ${disabled ? 'disabled' : ''}`}>
      <span className="field-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <button type="button" role="switch" aria-checked={value} disabled={disabled} className={`switch ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
        <span />
      </button>
    </label>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange, hint }: { label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: NoInfer<T>) => void; hint?: string }) {
  return (
    <div className="field seg-field">
      {label && (
        <span className="field-label">
          {label}
          {hint && <small>{hint}</small>}
        </span>
      )}
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Select<T extends string | number>({ label, value, options, onChange, hint }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: NoInfer<T>) => void; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <select
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) onChange(o.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Stepper({ label, value, min, max, step = 1, onChange, hint, suffix }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; hint?: string; suffix?: string }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="field">
      <span className="field-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <div className="stepper">
        <button type="button" aria-label={`Less ${label}`} onClick={() => onChange(clamp(value - step))} disabled={value <= min}>
          −
        </button>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          aria-label={label}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(clamp(v));
          }}
        />
        {suffix && <span className="suffix">{suffix}</span>}
        <button type="button" aria-label={`More ${label}`} onClick={() => onChange(clamp(value + step))} disabled={value >= max}>
          +
        </button>
      </div>
    </div>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.05 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function ScreenHeader({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return (
    <header className="screen-head">
      <Button kind="ghost" icon="back" onClick={onBack}>
        Back
      </Button>
      <h1>{title}</h1>
      <div className="screen-head-actions">{children}</div>
    </header>
  );
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
