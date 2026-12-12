import { useId, useMemo, useState } from 'react';
import { Img, cx } from '@/components/ui';
import { getIn, setIn, labelOf } from './lib';
import { renderMarkdown } from './markdown';
import { MediaPicker } from './MediaPicker';
import { Switch, IconButton } from './ui';
import { useOptions } from './providers';

/**
 * Config-driven form renderer.
 * fields: [{ name, label, type, hint, options, source, itemFields, itemLabel, defaultItem, full, rows, max, placeholder, render, showIf }]
 * Types: text, url, email, password, textarea, markdown, number, select, toggle, ref, refs, tags, stringList,
 *        image, link, list, seo, heading, custom
 */
export function FormFields({ fields, value, onChange, errors = {}, prefix = '', disabled, root }) {
  const rootValue = root ?? value;
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
      {fields.map((f, i) => {
        if (f.showIf && !f.showIf(value, rootValue)) return null;
        if (f.type === 'heading')
          return (
            <div key={`h${i}`} className="mt-3 border-t border-line pt-4 md:col-span-2">
              <h3 className="text-sm font-semibold tracking-wide uppercase text-overline">{f.label}</h3>
              {f.hint && <p className="mt-1 text-xs text-muted">{f.hint}</p>}
            </div>
          );
        const full = f.full ?? ['textarea', 'markdown', 'list', 'seo', 'image', 'refs', 'tags', 'stringList', 'link', 'custom'].includes(f.type);
        const path = f.name;
        const v = path ? getIn(value, path) : value;
        const set = (nv) => onChange(path ? setIn(value, path, nv) : nv);
        const errKey = `${prefix}${path}`;
        const nestedErrors = Object.entries(errors).filter(([k]) => k.startsWith(`${errKey}.`));
        const err = errors[errKey] || (f.type !== 'list' && f.type !== 'seo' && nestedErrors.length ? nestedErrors.map(([, m]) => m).join('; ') : undefined);
        return (
          <div key={path || i} className={cx(full && 'md:col-span-2')}>
            <FieldInput field={f} value={v} onChange={set} error={err} errors={errors} errKey={errKey} disabled={disabled || f.disabled} root={rootValue} />
          </div>
        );
      })}
    </div>
  );
}

function Shell({ id, label, hint, error, children, counter, as = 'label' }) {
  const Tag = as;
  return (
    <div className="grid gap-1.5">
      {label && (
        <div className="flex items-baseline justify-between gap-2">
          <Tag {...(as === 'label' ? { htmlFor: id } : { id })} className="text-[13px] font-semibold">
            {label}
          </Tag>
          {counter}
        </div>
      )}
      {children}
      {hint && <small className="text-xs text-muted">{hint}</small>}
      {error && (
        <small className="text-xs text-[#b42318]" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

function Counter({ value = '', max, recommended }) {
  const n = String(value || '').length;
  const over = (recommended && n > recommended) || (max && n > max);
  return (
    <span className={cx('text-[11px] tabular-nums', over ? 'text-[#b25e09]' : 'text-muted')}>
      {n}
      {recommended ? ` / ${recommended} recommended` : max ? ` / ${max}` : ''}
    </span>
  );
}

export function FieldInput({ field: f, value, onChange, error, errors, errKey, disabled, root }) {
  const id = useId();
  const common = { id, disabled, 'aria-invalid': error ? true : undefined, placeholder: f.placeholder };
  const counter = f.max || f.recommended ? <Counter value={value} max={f.max} recommended={f.recommended} /> : null;

  switch (f.type) {
    case 'textarea':
      return (
        <Shell id={id} label={f.label} hint={f.hint} error={error} counter={counter}>
          <textarea className="input min-h-[90px]" rows={f.rows || 3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...common} />
        </Shell>
      );
    case 'markdown':
      return <MarkdownField id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'number':
      return (
        <Shell id={id} label={f.label} hint={f.hint} error={error}>
          <input type="number" className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} {...common} />
        </Shell>
      );
    case 'select':
      return (
        <Shell id={id} label={f.label} hint={f.hint} error={error}>
          <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...common}>
            {f.empty !== undefined && <option value="">{f.empty}</option>}
            {(f.options || []).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Shell>
      );
    case 'toggle':
      return (
        <div className="pt-1">
          <Switch checked={!!value} onChange={onChange} label={f.label} description={f.hint} disabled={disabled} />
          {error && <small className="text-xs text-[#b42318]">{error}</small>}
        </div>
      );
    case 'ref':
      return <RefSelect id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'refs':
      return <RefMulti id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'tags':
      return <TagsInput id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'stringList':
      return <StringList id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'image':
      return <ImageField id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'link':
      return <LinkEditor id={id} f={f} value={value} onChange={onChange} error={error} disabled={disabled} />;
    case 'list':
      return <ListEditor f={f} value={value} onChange={onChange} errors={errors} errKey={errKey} disabled={disabled} root={root} />;
    case 'seo':
      return <SeoPanel f={f} value={value} onChange={onChange} errors={errors} errKey={errKey} disabled={disabled} root={root} />;
    case 'custom':
      return (
        <Shell id={id} label={f.label} hint={f.hint} error={error} as="span">
          {f.render({ value, onChange, disabled, error, root, id })}
        </Shell>
      );
    default:
      return (
        <Shell id={id} label={f.label} hint={f.hint} error={error} counter={counter}>
          <input
            type={f.type === 'email' ? 'email' : f.type === 'password' ? 'password' : 'text'}
            inputMode={f.type === 'url' ? 'url' : undefined}
            autoComplete={f.type === 'password' ? 'new-password' : f.autoComplete || 'off'}
            className="input"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            {...common}
            placeholder={f.placeholder || (f.type === 'url' ? 'https://… or /path' : undefined)}
          />
        </Shell>
      );
  }
}

/* ---------- Markdown with preview ---------- */
function MarkdownField({ id, f, value, onChange, error, disabled }) {
  const [preview, setPreview] = useState(false);
  return (
    <Shell
      id={id}
      label={f.label}
      hint={f.hint || 'Markdown supported: # Heading, **bold**, *italic*, [link](https://…), - list, 1. list, > quote'}
      error={error}
      counter={
        <div className="flex gap-1 text-xs" role="group" aria-label="Editor mode">
          <button type="button" className={cx('rounded-full px-2.5 py-0.5', !preview && 'bg-[#202522] text-white')} onClick={() => setPreview(false)} aria-pressed={!preview}>
            Write
          </button>
          <button type="button" className={cx('rounded-full px-2.5 py-0.5', preview && 'bg-[#202522] text-white')} onClick={() => setPreview(true)} aria-pressed={preview}>
            Preview
          </button>
        </div>
      }
    >
      {preview ? (
        <div className="prose-cms min-h-[160px] rounded-[10px] border border-line bg-surface p-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(value || '') || '<p><em>Nothing to preview.</em></p>' }} />
      ) : (
        <textarea id={id} className="input min-h-[160px] font-mono text-[13px]" rows={f.rows || 8} value={value ?? ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
      )}
    </Shell>
  );
}

/* ---------- Reference selects (from /admin/options) ---------- */
function useSource(source) {
  const { data, loading, error } = useOptions();
  return { items: data?.[source] || [], loading, error };
}

function RefSelect({ id, f, value, onChange, error, disabled }) {
  const { items, loading } = useSource(f.source);
  const current = value && typeof value === 'object' ? value._id : value || '';
  return (
    <Shell id={id} label={f.label} hint={f.hint} error={error}>
      <select id={id} className="input" value={current} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">{loading ? 'Loading…' : f.empty || '— None —'}</option>
        {items.map((o) => (
          <option key={o._id} value={o._id}>
            {labelOf(o)}
          </option>
        ))}
      </select>
    </Shell>
  );
}

function RefMulti({ id, f, value, onChange, error, disabled }) {
  const { items, loading } = useSource(f.source);
  const selected = (Array.isArray(value) ? value : []).map((v) => (v && typeof v === 'object' ? v._id : v));
  const byId = useMemo(() => Object.fromEntries(items.map((o) => [o._id, o])), [items]);
  const available = items.filter((o) => !selected.includes(o._id) && (!f.exclude || !f.exclude(o)));
  return (
    <Shell id={id} label={f.label} hint={f.hint} error={error}>
      <div className="rounded-[10px] border border-line bg-surface p-2">
        <ul className="flex flex-wrap gap-1.5" aria-label={`Selected ${f.label}`}>
          {selected.length === 0 && <li className="px-1 py-1 text-xs text-muted">None selected</li>}
          {selected.map((sid) => (
            <li key={sid} className="flex items-center gap-1 rounded-full bg-sage py-1 pr-1 pl-3 text-xs font-medium">
              {labelOf(byId[sid]) || 'Unknown item'}
              <button type="button" disabled={disabled} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#00000014]" aria-label={`Remove ${labelOf(byId[sid])}`} onClick={() => onChange(selected.filter((x) => x !== sid))}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <select
          id={id}
          className="input mt-2"
          value=""
          disabled={disabled || (!loading && available.length === 0)}
          onChange={(e) => e.target.value && onChange([...selected, e.target.value])}
        >
          <option value="">{loading ? 'Loading…' : available.length ? `Add ${f.itemName || 'item'}…` : 'All items selected'}</option>
          {available.map((o) => (
            <option key={o._id} value={o._id}>
              {labelOf(o)}
            </option>
          ))}
        </select>
      </div>
    </Shell>
  );
}

/* ---------- Tags ---------- */
function TagsInput({ id, f, value, onChange, error, disabled }) {
  const tags = Array.isArray(value) ? value : [];
  const [draft, setDraft] = useState('');
  const add = () => {
    const parts = draft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !tags.includes(s));
    if (parts.length) onChange([...tags, ...parts]);
    setDraft('');
  };
  return (
    <Shell id={id} label={f.label} hint={f.hint || 'Press Enter or comma to add'} error={error}>
      <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-surface p-2">
        {tags.map((t) => (
          <span key={t} className="flex items-center gap-1 rounded-full bg-sage py-1 pr-1 pl-3 text-xs font-medium">
            {t}
            <button type="button" disabled={disabled} aria-label={`Remove ${t}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#00000014]" onClick={() => onChange(tags.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          className="min-w-[140px] flex-1 bg-transparent px-1 py-1 text-sm outline-none"
          value={draft}
          disabled={disabled}
          placeholder={f.placeholder || 'Add…'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            } else if (e.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1));
          }}
          onBlur={add}
        />
      </div>
    </Shell>
  );
}

/* ---------- List of plain strings ---------- */
function StringList({ id, f, value, onChange, error, disabled }) {
  const items = Array.isArray(value) ? value : [];
  const move = (i, d) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <Shell id={id} label={f.label} hint={f.hint} error={error} as="span">
      <div className="grid gap-2">
        {items.map((s, i) => (
          <div key={i} className="flex items-center gap-1">
            <input className="input" aria-label={`${f.label} ${i + 1}`} value={s} disabled={disabled} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
            <IconButton label="Move up" disabled={disabled || i === 0} onClick={() => move(i, -1)}>↑</IconButton>
            <IconButton label="Move down" disabled={disabled || i === items.length - 1} onClick={() => move(i, 1)}>↓</IconButton>
            <IconButton label="Remove" disabled={disabled} onClick={() => onChange(items.filter((_, j) => j !== i))}>×</IconButton>
          </div>
        ))}
        <div>
          <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={() => onChange([...items, ''])}>
            + Add {f.itemName || 'item'}
          </button>
        </div>
      </div>
    </Shell>
  );
}

/* ---------- Image picker ---------- */
export function ImageField({ id, f, value, onChange, error, disabled }) {
  const [open, setOpen] = useState(false);
  return (
    <Shell id={id} label={f.label} hint={f.hint} error={error}>
      <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-surface p-3 sm:flex-row sm:items-center">
        <div className="grid h-24 w-36 shrink-0 place-items-center overflow-hidden rounded-lg bg-sage">
          {value ? <Img src={value} alt="" className="h-full w-full object-contain" /> : <span className="text-xs text-muted">No image</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input id={id} className="input" value={value ?? ''} placeholder="/uploads/… or https://…" onChange={(e) => onChange(e.target.value)} disabled={disabled} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-dark btn-sm" disabled={disabled} onClick={() => setOpen(true)}>
              Choose from library
            </button>
            {value && (
              <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={() => onChange('')}>
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
      {open && (
        <MediaPicker
          onClose={() => setOpen(false)}
          onSelect={(url) => {
            onChange(url);
            setOpen(false);
          }}
        />
      )}
    </Shell>
  );
}

/* ---------- Link {label,url} ---------- */
function LinkEditor({ id, f, value, onChange, error, disabled }) {
  const v = value || {};
  return (
    <Shell id={id} label={f.label} hint={f.hint} error={error} as="span">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className="input" aria-label={`${f.label} label`} placeholder="Button label" value={v.label ?? ''} disabled={disabled} onChange={(e) => onChange({ ...v, label: e.target.value })} />
        <input className="input" aria-label={`${f.label} URL`} placeholder="/contact or https://…" value={v.url ?? ''} disabled={disabled} onChange={(e) => onChange({ ...v, url: e.target.value })} />
      </div>
    </Shell>
  );
}

/* ---------- Repeatable list of objects ---------- */
export function ListEditor({ f, value, onChange, errors, errKey, disabled, root }) {
  const items = Array.isArray(value) ? value : [];
  const [collapsed, setCollapsed] = useState({});
  const move = (i, d) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const listError = errors?.[errKey];
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold">{f.label}</span>
        <span className="text-xs text-muted">{items.length} item(s)</span>
      </div>
      {f.hint && <small className="-mt-1 text-xs text-muted">{f.hint}</small>}
      {listError && <small className="text-xs text-[#b42318]">{listError}</small>}
      <ol className="grid gap-2">
        {items.map((item, i) => {
          const itemErrPrefix = `${errKey}.${i}.`;
          const hasErr = Object.keys(errors || {}).some((k) => k.startsWith(itemErrPrefix));
          const isCollapsed = collapsed[i] && !hasErr;
          return (
            <li key={i} className={cx('rounded-xl border bg-surface', hasErr ? 'border-[#e8a39b]' : 'border-line')}>
              <div className="flex items-center gap-1 px-3 py-2">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium" onClick={() => setCollapsed((c) => ({ ...c, [i]: !c[i] }))} aria-expanded={!isCollapsed}>
                  <span className="text-xs text-muted" aria-hidden="true">{isCollapsed ? '▸' : '▾'}</span>
                  <span className="truncate">{(f.itemLabel && f.itemLabel(item, i)) || `${f.itemName || 'Item'} ${i + 1}`}</span>
                </button>
                <IconButton label="Move up" disabled={disabled || i === 0} onClick={() => move(i, -1)}>↑</IconButton>
                <IconButton label="Move down" disabled={disabled || i === items.length - 1} onClick={() => move(i, 1)}>↓</IconButton>
                <IconButton label="Remove" disabled={disabled} onClick={() => onChange(items.filter((_, j) => j !== i))}>×</IconButton>
              </div>
              {!isCollapsed && (
                <div className="border-t border-line p-3">
                  <FormFields
                    fields={f.itemFields}
                    value={item}
                    onChange={(nv) => onChange(items.map((x, j) => (j === i ? nv : x)))}
                    errors={errors}
                    prefix={itemErrPrefix}
                    disabled={disabled}
                    root={root}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || (f.maxItems && items.length >= f.maxItems)}
          onClick={() => onChange([...items, typeof f.defaultItem === 'function' ? f.defaultItem() : { ...(f.defaultItem || {}) }])}
        >
          + Add {f.itemName || 'item'}
        </button>
      </div>
    </div>
  );
}

/* ---------- SEO panel with snippet preview ---------- */
const SEO_FIELDS = [
  { name: 'title', label: 'Meta title', type: 'text', recommended: 60, max: 120, hint: 'Leave empty to use the item name.' },
  { name: 'canonical', label: 'Canonical URL', type: 'url', hint: 'Only set when this content lives at another URL.' },
  { name: 'description', label: 'Meta description', type: 'textarea', recommended: 160, max: 320, rows: 3 },
  { name: 'ogImage', label: 'Social sharing image', type: 'image', hint: 'Recommended 1200×630. Falls back to the cover image.' },
  { name: 'noindex', label: 'Hide from search engines (noindex)', type: 'toggle' },
];

export function SeoPanel({ f, value, onChange, errors, errKey, disabled, root }) {
  const v = value || {};
  const fb = f.fallback ? f.fallback(root || {}) : {};
  const title = v.title || fb.title || 'Untitled';
  const desc = v.description || fb.description || 'Add a meta description to control how this page appears in search results.';
  const path = fb.path || '/';
  return (
    <div className="grid gap-4">
      <div className="rounded-xl border border-line bg-white p-4 text-left dark:bg-[#f7faf5]" aria-label="Search result preview">
        <span className="text-[11px] font-semibold tracking-wide text-[#647069] uppercase">Search preview</span>
        <p className="mt-2 truncate text-xs text-[#4d5156]">{(typeof window !== 'undefined' ? window.location.host : 'example.com') + path}</p>
        <p className="truncate text-lg text-[#1a0dab]">{title}</p>
        <p className="line-clamp-2 text-sm text-[#4d5156]">{desc}</p>
        {v.noindex && <p className="mt-2 text-xs font-semibold text-[#b25e09]">This page is hidden from search engines.</p>}
      </div>
      <FormFields fields={SEO_FIELDS} value={v} onChange={onChange} errors={errors} prefix={`${errKey}.`} disabled={disabled} />
    </div>
  );
}
