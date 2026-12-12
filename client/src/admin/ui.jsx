import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/components/ui';

/* Modal / drawer with Escape-to-close, focus management and scroll lock. */
export function Modal({ title, onClose, children, size = 'md', side, footer }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const prev = document.activeElement;
    const el = ref.current;
    const focusable = el?.querySelector('[autofocus], input, select, textarea, button:not([aria-label="Close"])');
    (focusable || el)?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
      if (e.key === 'Tab' && el) {
        const items = [...el.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])')];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' };
  return createPortal(
    <div className={cx('fixed inset-0 z-[90] flex bg-[#20252266] backdrop-blur-[2px]', side ? 'justify-end' : 'items-start justify-center overflow-y-auto p-4 sm:p-8')} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          'flex w-full flex-col bg-[#f7faf5] text-ink shadow-2xl outline-none dark:bg-[#1e2a23]',
          side ? 'h-full max-w-xl overflow-hidden border-l border-line' : cx('my-auto max-h-[calc(100vh-4rem)] rounded-[22px] border border-white dark:border-line', widths[size]),
        )}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button className="grid h-9 w-9 place-items-center rounded-full hover:bg-sage" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function PageHeader({ title, description, actions, overline = 'Admin' }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <span className="overline">{overline}</span>
        <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-[40px]">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES = {
  published: 'bg-[#e5f4c0] text-[#263b20]',
  draft: 'bg-[#f3ecd6] text-[#5a4716]',
  archived: 'bg-[#ececec] text-[#3a3a3a]',
  new: 'bg-[#d7f969] text-[#17251c]',
  contacted: 'bg-[#dbe9f7] text-[#1f3b57]',
  qualified: 'bg-[#d8e9df] text-[#204d3b]',
  won: 'bg-[#c9efb0] text-[#1f4a14]',
  lost: 'bg-[#f6dcd8] text-[#7a1c12]',
  closed: 'bg-[#ececec] text-[#3a3a3a]',
  available: 'bg-[#e5f4c0] text-[#263b20]',
  beta: 'bg-[#dbe9f7] text-[#1f3b57]',
  planned: 'bg-[#f3ecd6] text-[#5a4716]',
  approved: 'bg-[#e5f4c0] text-[#263b20]',
  pending: 'bg-[#f3ecd6] text-[#5a4716]',
};
/** Plain-language names for stored status values (the values themselves never change). */
const STATUS_LABELS = { published: 'Live on the website', draft: 'Hidden (draft)', archived: 'Archived (hidden)', pending: 'Waiting for approval', qualified: 'Interested', won: 'Became a customer', lost: 'Not interested' };
export function StatusBadge({ status, label }) {
  if (!status) return null;
  const text = label || STATUS_LABELS[status];
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold', !text && 'capitalize', STATUS_STYLES[status] || 'bg-sage text-ink')}>
      <span aria-hidden="true">●</span>
      {text || String(status).replace(/_/g, ' ')}
    </span>
  );
}

export function Switch({ checked, onChange, label, disabled, description }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors', checked ? 'border-lime-strong bg-lime' : 'border-line bg-[#d9ded8] dark:bg-[#3b4a41]', disabled && 'opacity-50')}
      >
        <span className={cx('absolute top-0.5 h-[18px] w-[18px] rounded-full bg-[#202522] shadow transition-[left]', checked ? 'left-[22px]' : 'left-0.5 bg-white')} />
        <span className="sr-only">{label}</span>
      </button>
      {label && (
        <label htmlFor={id} className="cursor-pointer text-sm">
          <span className="font-medium">{label}</span>
          {description && <span className="block text-xs text-muted">{description}</span>}
        </label>
      )}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          type="button"
          aria-selected={active === t.key}
          disabled={t.disabled}
          title={t.disabled ? t.disabledReason : undefined}
          onClick={() => onChange(t.key)}
          className={cx('whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors', active === t.key ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage', t.disabled && 'opacity-40')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, pages, total, onChange }) {
  if (!pages || pages <= 1) return total != null ? <p className="mt-3 text-xs text-muted">{total} in total</p> : null;
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="More pages">
      <span className="text-muted">
        Page {page} of {pages} · {total} in total
      </span>
      <div className="flex gap-2">
        <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          ← Previous
        </button>
        <button className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next →
        </button>
      </div>
    </nav>
  );
}

/** Horizontally scrollable table inside a card. */
export function TableCard({ children, className }) {
  return (
    <div className={cx('card overflow-hidden p-0', className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-4 [&_td]:py-3 [&_th]:bg-sage/60 [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:tracking-wide [&_th]:text-muted [&_th]:uppercase">
          {children}
        </table>
      </div>
    </div>
  );
}

export function IconButton({ label, children, className, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx('grid h-8 w-8 place-items-center rounded-full text-sm hover:bg-sage disabled:opacity-40', className)} {...rest}>
      {children}
    </button>
  );
}

export function Card({ title, actions, children, className, description }) {
  return (
    <section className={cx('card p-5', className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-lg font-semibold">{title}</h2>}
            {description && <p className="text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
