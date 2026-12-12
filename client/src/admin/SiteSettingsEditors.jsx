import { useState } from 'react';
import { cx } from '@/components/ui';
import { FieldInput, FormFields } from './fields';
import { IconButton, Switch } from './ui';

/** `formSubmit` → "Form submit" */
export const humanize = (key = '') => {
  const s = String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const errorsUnder = (errors, prefix) => Object.keys(errors || {}).some((k) => k === prefix || k.startsWith(`${prefix}.`));

function ResetButton({ onClick, disabled, children = 'Reset to default' }) {
  return (
    <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/* ---------- Homepage sections ---------- */
const SECTION_FIELD_DEFS = {
  overline: { name: 'overline', label: 'Overline', type: 'text', max: 120 },
  title: { name: 'title', label: 'Title', type: 'text', max: 200, full: true },
  subtitle: { name: 'subtitle', label: 'Subtitle', type: 'textarea', rows: 2, max: 600 },
  ctaLabel: { name: 'ctaLabel', label: 'Button label', type: 'text', max: 80 },
  ctaUrl: { name: 'ctaUrl', label: 'Button URL', type: 'url' },
};
const NO_HEADING = ['hero', 'finalCta'];

function sectionFields(sec, def) {
  if (NO_HEADING.includes(sec.key)) return [];
  const shape = def || sec;
  return Object.keys(SECTION_FIELD_DEFS)
    .filter((k) => k in shape)
    .map((k) => SECTION_FIELD_DEFS[k]);
}

export function HomeSectionsEditor({ value, onChange, defaults, errors, disabled }) {
  const sections = Array.isArray(value) ? value : [];
  const byKey = Object.fromEntries((defaults || []).map((s) => [s.key, s]));
  const [expanded, setExpanded] = useState({});
  const [dragKey, setDragKey] = useState(null);
  const [overKey, setOverKey] = useState(null);

  const move = (i, d) => {
    const next = [...sections];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const drop = (targetKey) => {
    if (!dragKey || dragKey === targetKey) return;
    const next = [...sections];
    const from = next.findIndex((s) => s.key === dragKey);
    const to = next.findIndex((s) => s.key === targetKey);
    if (from < 0 || to < 0) return;
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    onChange(next);
  };
  const update = (key, nv) => onChange(sections.map((s) => (s.key === key ? nv : s)));
  const resetOrder = () => {
    if (!defaults?.length) return;
    const order = defaults.map((d) => d.key);
    onChange([...sections].sort((a, b) => (order.indexOf(a.key) + 1 || 999) - (order.indexOf(b.key) + 1 || 999)));
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-xs text-muted">Drag or use the arrows to reorder. Hidden sections are not shown on the homepage. Expand a section to edit its heading and button.</p>
        <ResetButton onClick={resetOrder} disabled={disabled || !defaults?.length}>
          Reset order
        </ResetButton>
      </div>
      <ol className="grid gap-2">
        {sections.map((sec, idx) => {
          const def = byKey[sec.key];
          const fields = sectionFields(sec, def);
          const errPrefix = `home.sections.${idx}`;
          const hasErr = errorsUnder(errors, errPrefix);
          const isOpen = (expanded[sec.key] || hasErr) && fields.length > 0;
          return (
            <li
              key={sec.key}
              draggable={!disabled && !isOpen}
              onDragStart={(e) => {
                setDragKey(sec.key);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', sec.key);
              }}
              onDragEnd={() => {
                setDragKey(null);
                setOverKey(null);
              }}
              onDragOver={(e) => {
                if (!dragKey) return;
                e.preventDefault();
                setOverKey(sec.key);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(sec.key);
              }}
              className={cx(
                'rounded-xl border bg-surface transition-shadow',
                hasErr ? 'border-[#e8a39b]' : 'border-line',
                overKey === sec.key && dragKey !== sec.key && 'ring-2 ring-lime-strong',
                dragKey === sec.key && 'opacity-50',
                !sec.enabled && 'opacity-70',
              )}
            >
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:flex-nowrap">
                {!disabled && (
                  <span className="cursor-grab px-1 text-muted select-none" aria-hidden="true" title="Drag to reorder">
                    ⋮⋮
                  </span>
                )}
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  aria-expanded={fields.length ? !!isOpen : undefined}
                  disabled={!fields.length}
                  onClick={() => setExpanded((x) => ({ ...x, [sec.key]: !x[sec.key] }))}
                >
                  <span className="block truncate text-sm font-semibold">
                    {idx + 1}. {sec.label || def?.label || humanize(sec.key)}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {fields.length ? sec.title || sec.overline || 'No heading' : 'Content edited above'}
                    {!sec.enabled && ' · hidden'}
                  </span>
                </button>
                <div className="flex items-center gap-0.5">
                  <Switch checked={sec.enabled !== false} onChange={(v) => update(sec.key, { ...sec, enabled: v })} label={sec.enabled !== false ? 'Visible' : 'Hidden'} disabled={disabled} />
                  <IconButton label="Move up" disabled={disabled || idx === 0} onClick={() => move(idx, -1)}>
                    ↑
                  </IconButton>
                  <IconButton label="Move down" disabled={disabled || idx === sections.length - 1} onClick={() => move(idx, 1)}>
                    ↓
                  </IconButton>
                  {fields.length > 0 && (
                    <IconButton label={isOpen ? 'Collapse' : 'Expand'} onClick={() => setExpanded((x) => ({ ...x, [sec.key]: !x[sec.key] }))}>
                      {isOpen ? '▴' : '▾'}
                    </IconButton>
                  )}
                </div>
              </div>
              {isOpen && (
                <div className="border-t border-line p-3">
                  <FormFields fields={fields.map((f) => ({ ...f, placeholder: def?.[f.name] || f.placeholder }))} value={sec} onChange={(nv) => update(sec.key, nv)} errors={errors} prefix={`${errPrefix}.`} disabled={disabled} />
                  {def && (
                    <div className="mt-3 flex justify-end">
                      <ResetButton
                        disabled={disabled}
                        onClick={() => {
                          const reset = { ...sec };
                          for (const f of fields) reset[f.name] = def[f.name] ?? '';
                          update(sec.key, reset);
                        }}
                      >
                        Reset text to default
                      </ResetButton>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------- Page headings ---------- */
const HEADER_FIELDS = [
  { name: 'overline', label: 'Overline', type: 'text', max: 120 },
  { name: 'title', label: 'Title', type: 'text', max: 200 },
  { name: 'intro', label: 'Intro', type: 'textarea', rows: 2, max: 600 },
];

export function PageHeadersEditor({ value, onChange, defaults, errors, disabled }) {
  const v = value || {};
  const keys = [...new Set([...Object.keys(defaults || {}), ...Object.keys(v)])];
  return (
    <div className="grid gap-4">
      {keys.map((key) => {
        const def = defaults?.[key];
        const cur = v[key] || {};
        return (
          <section key={key} className={cx('rounded-xl border bg-surface p-4', errorsUnder(errors, `pageHeaders.${key}`) ? 'border-[#e8a39b]' : 'border-line')}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{def?.label || cur.label || humanize(key)}</h3>
              {def && (
                <ResetButton disabled={disabled} onClick={() => onChange({ ...v, [key]: { ...cur, overline: def.overline ?? '', title: def.title ?? '', intro: def.intro ?? '' } })} />
              )}
            </div>
            <FormFields
              fields={HEADER_FIELDS.map((f) => ({ ...f, placeholder: def?.[f.name] || undefined }))}
              value={cur}
              onChange={(nv) => onChange({ ...v, [key]: nv })}
              errors={errors}
              prefix={`pageHeaders.${key}.`}
              disabled={disabled}
            />
          </section>
        );
      })}
    </div>
  );
}

/* ---------- Labels ---------- */
const SEARCH_KEYS = ['search', 'searchPlaceholder', 'noResults', 'loading', 'relatedProducts'];
const LABEL_GROUPS = [
  { key: 'buttons', label: 'Buttons' },
  { key: 'search', label: 'Search & general' },
  { key: 'status', label: 'Status badges' },
  { key: 'form', label: 'Lead form' },
  { key: 'footer', label: 'Footer' },
];
const groupOf = (k) =>
  k.startsWith('maturity') ? 'status' : k.startsWith('form') ? 'form' : k.startsWith('footer') ? 'footer' : SEARCH_KEYS.includes(k) || k.startsWith('search') ? 'search' : 'buttons';
const LABEL_HINTS = {
  footerCopyright: 'Use {year} for the current year and {company} for the legal company name.',
  searchPlaceholder: 'Shown inside the empty search box.',
};

export function LabelsEditor({ value, onChange, defaults, errors, disabled }) {
  const v = value || {};
  const keys = [...new Set([...Object.keys(defaults || {}), ...Object.keys(v)])];
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">Interface wording used across the public site. Clear a field to fall back to the default wording shown as its placeholder.</p>
        <ResetButton disabled={disabled || !defaults} onClick={() => onChange({ ...defaults })}>
          Reset all to defaults
        </ResetButton>
      </div>
      {LABEL_GROUPS.map((g) => {
        const gk = keys.filter((k) => groupOf(k) === g.key);
        if (!gk.length) return null;
        return (
          <FormFields
            key={g.key}
            fields={[
              { type: 'heading', label: g.label },
              ...gk.map((k) => ({
                name: k,
                label: humanize(k),
                type: (defaults?.[k] || '').length > 70 ? 'textarea' : 'text',
                rows: 2,
                max: 300,
                placeholder: defaults?.[k],
                hint: LABEL_HINTS[k],
              })),
            ]}
            value={v}
            onChange={onChange}
            errors={errors}
            prefix="labels."
            disabled={disabled}
          />
        );
      })}
    </div>
  );
}

/* ---------- Theme ---------- */
const COLOURS = [
  ['ink', 'Text'],
  ['muted', 'Muted text'],
  ['lime', 'Accent (lime)'],
  ['limeStrong', 'Accent hover'],
  ['onLime', 'Text on accent'],
  ['mint', 'Mint'],
  ['mintSoft', 'Mint (soft)'],
  ['moss', 'Moss'],
  ['forest', 'Primary dark green'],
  ['teal', 'Teal'],
  ['deep', 'Dark sections background'],
];
export const THEME_COLOUR_KEYS = COLOURS.map(([k]) => k);
const HEX = /^#[0-9a-fA-F]{6}$/;

function ColourInput({ name, label, value, fallback, onChange, error, disabled }) {
  const valid = HEX.test(value || '');
  return (
    <div className="grid gap-1.5">
      <span className="text-[13px] font-semibold" id={`theme-${name}-label`}>
        {label}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-labelledby={`theme-${name}-label`}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-[10px] border border-line bg-surface p-1"
          value={valid ? value.toLowerCase() : fallback || '#000000'}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          className="input font-mono"
          aria-labelledby={`theme-${name}-label`}
          aria-invalid={error || !valid ? true : undefined}
          value={value ?? ''}
          placeholder={fallback}
          maxLength={7}
          disabled={disabled}
          onChange={(e) => {
            let s = e.target.value.trim();
            if (s && !s.startsWith('#')) s = `#${s}`;
            onChange(s);
          }}
        />
      </div>
      {(error || (!valid && value)) && (
        <small className="text-xs text-[#b42318]" role="alert">
          {error || 'Use a 6-digit hex colour like #d7f969'}
        </small>
      )}
    </div>
  );
}

export function ThemeEditor({ value, onChange, defaults, errors, disabled }) {
  const t = value || {};
  const d = defaults || {};
  const set = (k, nv) => onChange({ ...t, [k]: nv });
  const c = (k) => (HEX.test(t[k] || '') ? t[k] : d[k]);
  const radius = Number.isFinite(Number(t.radius)) ? Number(t.radius) : (d.radius ?? 18);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">Brand colours, font and corner radius used across the public site. Changes apply after saving.</p>
        <ResetButton disabled={disabled || !defaults} onClick={() => onChange({ ...defaults })}>
          Reset theme to default
        </ResetButton>
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {COLOURS.map(([k, label]) => (
          <ColourInput key={k} name={k} label={label} value={t[k]} fallback={d[k]} onChange={(nv) => set(k, nv)} error={errors?.[`theme.${k}`]} disabled={disabled} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-4 border-t border-line pt-4 md:grid-cols-3">
        <div className="md:col-span-3">
          <FieldInput
            field={{ label: 'Font family', type: 'text', placeholder: d.fontFamily, hint: "CSS font stack, e.g. 'Inter', system-ui, sans-serif. Letters, spaces, quotes, commas and hyphens only." }}
            value={t.fontFamily}
            onChange={(nv) => set('fontFamily', nv)}
            error={errors?.['theme.fontFamily']}
            disabled={disabled}
          />
        </div>
        <FieldInput
          field={{ label: 'Corner radius (px, 0–40)', type: 'number', placeholder: String(d.radius ?? '') }}
          value={t.radius}
          onChange={(nv) => set('radius', nv === undefined ? undefined : Math.min(40, Math.max(0, nv)))}
          error={errors?.['theme.radius']}
          disabled={disabled}
        />
        <FieldInput
          field={{
            label: 'Default colour mode',
            type: 'select',
            options: [
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Follow visitor’s system' },
            ],
          }}
          value={t.defaultMode || d.defaultMode || 'light'}
          onChange={(nv) => set('defaultMode', nv)}
          error={errors?.['theme.defaultMode']}
          disabled={disabled}
        />
      </div>

      <div className="border-t border-line pt-4">
        <h3 className="mb-3 text-sm font-semibold tracking-wide uppercase text-overline">Preview</h3>
        <div className="grid gap-3 rounded-xl border border-line p-4 md:grid-cols-2" style={{ background: c('mintSoft'), fontFamily: t.fontFamily || d.fontFamily }} aria-label="Theme preview">
          <div className="p-5" style={{ background: '#ffffff', borderRadius: radius, border: `1px solid ${c('mint')}` }}>
            <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: c('moss') }}>
              Overline
            </p>
            <h4 className="mt-1 text-xl font-semibold" style={{ color: c('ink') }}>
              A sample heading
            </h4>
            <p className="mt-1 text-sm" style={{ color: c('muted') }}>
              Muted body text appears like this on cards and descriptions.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-block px-4 py-2 text-sm font-semibold" style={{ background: c('lime'), color: c('onLime'), borderRadius: 999, border: `1px solid ${c('limeStrong')}` }}>
                Primary button
              </span>
              <span className="inline-block px-4 py-2 text-sm font-semibold" style={{ background: c('forest'), color: '#ffffff', borderRadius: 999 }}>
                Dark button
              </span>
            </div>
          </div>
          <div className="p-5" style={{ background: c('deep'), borderRadius: radius }}>
            <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: c('lime') }}>
              Dark section
            </p>
            <h4 className="mt-1 text-xl font-semibold" style={{ color: '#ffffff' }}>
              Heading on dark
            </h4>
            <p className="mt-1 text-sm" style={{ color: c('mint') }}>
              Text on the dark background.
            </p>
            <span className="mt-4 inline-block px-4 py-2 text-sm font-semibold" style={{ background: c('teal'), color: '#ffffff', borderRadius: radius }}>
              Teal tag
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
