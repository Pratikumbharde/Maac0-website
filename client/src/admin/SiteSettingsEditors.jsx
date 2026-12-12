import { FieldInput, FormFields } from './fields';

/** `formSubmit` → "Form submit" */
export const humanize = (key = '') => {
  const s = String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function ResetButton({ onClick, disabled, children = 'Go back to the standard setting' }) {
  return (
    <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/* ---------- Labels ---------- */
const SEARCH_KEYS = ['search', 'searchPlaceholder', 'noResults', 'loading', 'relatedProducts'];
const LABEL_GROUPS = [
  { key: 'header', label: 'Top menu' },
  { key: 'buttons', label: 'Buttons' },
  { key: 'search', label: 'Search & general messages' },
  { key: 'status', label: 'Product status tags' },
  { key: 'form', label: 'Enquiry form' },
  { key: 'footer', label: 'Bottom of every page' },
];
const groupOf = (k) =>
  k.startsWith('header') ? 'header' : k.startsWith('maturity') ? 'status' : k.startsWith('form') ? 'form' : k.startsWith('footer') ? 'footer' : SEARCH_KEYS.includes(k) || k.startsWith('search') ? 'search' : 'buttons';
/** Friendly names for each wording key (the key itself is never shown). */
const LABEL_NAMES = {
  headerProductsTitle: 'Products drop-down: small heading',
  headerProductsEmpty: 'Products drop-down: message when there are no products',
  headerSolutionsTitle: 'Solutions drop-down: small heading',
  headerSolutionsEmpty: 'Solutions drop-down: message when there are no solutions',
  headerAllSolutions: 'Solutions drop-down: button',
  exploreProduct: 'Button to open a product',
  watchDemo: 'Button to watch a demo',
  requestDemo: 'Button to ask for a demo',
  talkToSales: 'Button to talk to sales',
  learnMore: '“Learn more” button',
  viewAll: '“View all” button',
  search: 'Search button',
  searchPlaceholder: 'Text inside the empty search box',
  noResults: 'Message when a search finds nothing',
  loading: 'Message while something is loading',
  relatedProducts: 'Heading above related products',
  maturityLive: 'Tag for products that are live',
  maturityBeta: 'Tag for products in testing (beta)',
  maturityComingSoon: 'Tag for products coming soon',
  formName: 'Name box',
  formEmail: 'Email box',
  formPhone: 'Phone box',
  formCompany: 'Company box',
  formDesignation: 'Job title box',
  formProduct: 'Product choice',
  formEnquiryType: 'Type of enquiry choice',
  formMessage: 'Message box',
  formConsent: 'Agreement tick box',
  formSubmit: 'Send button',
  formSuccessTitle: 'Thank-you heading after sending',
  formSuccessBody: 'Thank-you message after sending',
  footerCopyright: 'Copyright line',
};
const LABEL_HINTS = {
  headerProductsTitle: 'Shown at the top of the big drop-down menu that lists your products.',
  headerProductsEmpty: 'Shown in the products drop-down while no products are live on the website.',
  headerSolutionsTitle: 'Shown at the top of the big drop-down menu that lists your industry solutions.',
  headerSolutionsEmpty: 'Shown in the solutions drop-down while no solutions are live on the website.',
  headerAllSolutions: 'The button in the solutions drop-down that opens the page with all solutions.',
  footerCopyright: 'Type {year} for the current year and {company} for your official company name. They are filled in for you.',
  searchPlaceholder: 'Light grey example text shown in the search box before anyone types.',
  maturityBeta: 'Beta means the product works but is still being tested.',
};

export function LabelsEditor({ value, onChange, defaults, errors, disabled }) {
  const v = value || {};
  const keys = [...new Set([...Object.keys(defaults || {}), ...Object.keys(v)])];
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">The small bits of wording used all over your website, like button text and form labels. Leave a box empty to use the standard wording shown in light grey.</p>
        <ResetButton disabled={disabled || !defaults} onClick={() => onChange({ ...defaults })}>
          Go back to the standard wording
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
                label: LABEL_NAMES[k] || humanize(k),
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
  ['ink', 'Main text'],
  ['muted', 'Lighter text'],
  ['lime', 'Highlight colour (main buttons)'],
  ['limeStrong', 'Highlight colour when pointed at'],
  ['onLime', 'Text on the highlight colour'],
  ['mint', 'Second brand colour'],
  ['mintSoft', 'Second brand colour (light)'],
  ['moss', 'Coloured text'],
  ['forest', 'Dark brand colour'],
  ['teal', 'Footer bottom strip'],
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
          {error || 'Use a colour code like #d7f969, or pick a colour from the box'}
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
        <p className="max-w-2xl text-sm text-muted">The colours, font and corner roundness used on your website. Changes show after you save.</p>
        <ResetButton disabled={disabled || !defaults} onClick={() => onChange({ ...defaults })}>
          Go back to the standard look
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
            field={{ label: 'Font', type: 'text', placeholder: d.fontFamily, hint: 'The name of the font, for example Inter. You can list back-up fonts after a comma.' }}
            value={t.fontFamily}
            onChange={(nv) => set('fontFamily', nv)}
            error={errors?.['theme.fontFamily']}
            disabled={disabled}
          />
        </div>
        <FieldInput
          field={{ label: 'Corner roundness (0 = square, 40 = very round)', type: 'number', placeholder: String(d.radius ?? '') }}
          value={t.radius}
          onChange={(nv) => set('radius', nv === undefined ? undefined : Math.min(40, Math.max(0, nv)))}
          error={errors?.['theme.radius']}
          disabled={disabled}
        />
        <FieldInput
          field={{
            label: 'Light or dark when someone first visits',
            type: 'select',
            options: [
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Same as the visitor’s device' },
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
              Small heading
            </p>
            <h4 className="mt-1 text-xl font-semibold" style={{ color: c('ink') }}>
              A sample heading
            </h4>
            <p className="mt-1 text-sm" style={{ color: c('muted') }}>
              Lighter text looks like this on cards and descriptions.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-block px-4 py-2 text-sm font-semibold" style={{ background: c('lime'), color: c('onLime'), borderRadius: 999, border: `1px solid ${c('limeStrong')}` }}>
                Main button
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
              Footer strip colour
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
