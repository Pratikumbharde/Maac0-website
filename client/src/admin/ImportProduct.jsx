// "Import from a website" (Products list) and "Update from website" (product form).
// Server: POST /api/admin/import/read and /api/admin/import/apply — see server/API.md and docs/PRODUCT-MANIFEST.md.
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '@/lib/api';
import { Button, cx } from '@/components/ui';
import { Modal } from './ui';
import { useAuth, useOptions, useToast } from './providers';
import { useAuthAware } from './guards';
import { slugify } from './lib';

const STAGES = [
  { value: 'live', label: 'Available now' },
  { value: 'beta', label: 'Early version (beta)' },
  { value: 'coming_soon', label: 'Coming soon' },
  { value: 'internal', label: 'Internal only (not listed)' },
];
const stageLabel = (v) => STAGES.find((s) => s.value === v)?.label || v || '';

/** Plain names of the section types an import can make. */
const SECTION_LABELS = { featuresGrid: 'Feature cards', workflow: 'Steps', faq: 'Questions & answers', cta: 'Call to action banner' };
const sectionSummary = (s) => {
  const d = s.data || {};
  const n = (d.items || d.steps || []).length;
  const what = s.type === 'featuresGrid' ? 'cards' : s.type === 'workflow' ? 'steps' : s.type === 'faq' ? 'questions' : '';
  return [d.heading, n && what ? `${n} ${what}` : ''].filter(Boolean).join(' · ');
};

const FIELD_LABELS = {
  name: 'Product name',
  slug: 'Web address',
  tagline: 'Short description',
  description: 'Full description',
  websiteUrl: 'Link to the product',
  demoUrl: 'Link to the demo',
  maturity: 'Product stage',
  tags: 'Keywords',
  category: 'Category',
  cta: 'Buttons',
  seo: 'Google title and description',
};

/** Find the existing category the website names (by web address or name). */
function matchCategory(categories = [], value) {
  if (!value) return null;
  const v = String(value).trim().toLowerCase();
  return categories.find((c) => c._id === value || c.slug === slugify(v) || String(c.name).trim().toLowerCase() === v) || null;
}

const btnText = (b) => (b?.label && b?.url ? `${b.label} → ${b.url}` : '');
const ctaText = (cta) => [btnText(cta?.primary), btnText(cta?.secondary)].filter(Boolean).join('\n');

/* ---------------- shared bits ---------------- */
function UrlStep({ url, setUrl, onRead, busy, error, intro }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onRead();
      }}
    >
      <p className="mb-4 text-sm text-muted">{intro}</p>
      <label className="label">
        <span>Link of the product’s website</span>
        <input className="input" type="text" inputMode="url" placeholder="https://taskpilot-demo.vercel.app" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus disabled={busy} />
        <small className="font-normal text-muted">Copy it from the address bar of your browser. Only public websites can be read.</small>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
          {error}
        </p>
      )}
      {busy && <p className="mt-3 text-sm text-muted">Reading the website… this can take up to 10 seconds.</p>}
      <div className="mt-5 flex justify-end">
        <Button type="submit" loading={busy} disabled={!url.trim()}>
          Read website
        </Button>
      </div>
    </form>
  );
}

function SourceNote({ result }) {
  return (
    <p className="mb-4 text-sm text-muted">
      {result.source === 'manifest' ? 'Read from the product file (maac0.json) of ' : 'Read from the web page '}
      <a href={result.finalUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline">
        {result.finalUrl}
      </a>
    </p>
  );
}

function Warnings({ items, title = 'Please check' }) {
  if (!items?.length) return null;
  return (
    <div className="mt-4 rounded-2xl border border-[#f0dca8] bg-[#fdf8e8] p-4 text-sm text-[#5a4716]">
      <strong>{title}</strong>
      <ul className="mt-1 list-disc pl-5">
        {items.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
    </div>
  );
}

function Thumb({ src, label, square }) {
  return (
    <span className={cx('grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white text-xs text-muted', square ? 'h-16 w-16' : 'h-16 w-28')}>
      {src ? <img src={src} alt={label} referrerPolicy="no-referrer" className="h-full w-full object-contain" /> : 'none'}
    </span>
  );
}

function Check({ checked, onChange, disabled, children, hint }) {
  return (
    <label className={cx('flex items-start gap-2 text-sm', disabled && 'opacity-60')}>
      <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {children}
        {hint && <small className="block text-muted">{hint}</small>}
      </span>
    </label>
  );
}

function SectionChecks({ sections, chosen, setChosen }) {
  if (!sections.length) return <p className="text-sm text-muted">No page sections were found on the website. You can add them later in the page editor.</p>;
  return (
    <div className="grid gap-2">
      {sections.map((s, i) => (
        <Check key={i} checked={chosen[i]} onChange={(v) => setChosen({ ...chosen, [i]: v })} hint={sectionSummary(s)}>
          {SECTION_LABELS[s.type] || s.name}
        </Check>
      ))}
    </div>
  );
}

function useReader(initialUrl = '') {
  const onAuthErr = useAuthAware();
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const read = async () => {
    setBusy(true);
    setError('');
    try {
      setResult(await api.post('/admin/import/read', { url: url.trim() }));
    } catch (e) {
      onAuthErr(e);
      setError(e.message || 'The website could not be read. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return { url, setUrl, busy, error, result, setResult, read };
}

/* ---------------- Products list: "Import from a website" ---------------- */
export function ImportFromWebsiteButton({ canWrite }) {
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        Import from a website
      </button>
      {open && <ImportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportDialog({ onClose }) {
  const reader = useReader();
  const { can } = useAuth();
  const canMedia = can('media:write');
  const options = useOptions();
  const toast = useToast();
  const navigate = useNavigate();
  const onAuthErr = useAuthAware();
  const categories = options.data?.categories || [];

  const [edit, setEdit] = useState(null); // { name, tagline, category, maturity, logo, cover, sections: {i: bool} }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const r = reader.result;

  // Fresh choices each time a website is read.
  const start = async () => {
    await reader.read();
  };
  if (r && !edit) {
    const match = matchCategory(categories, r.product.category);
    setEdit({
      name: r.product.name,
      tagline: r.product.tagline,
      category: match?._id || '',
      maturity: r.product.maturity || 'coming_soon',
      logo: !!r.images.logo && canMedia,
      cover: !!r.images.coverImage && canMedia,
      sections: Object.fromEntries(r.sections.map((s, i) => [i, true])),
    });
  }
  const catMissing = r?.product.category && !matchCategory(categories, r.product.category);

  const create = async () => {
    setSaving(true);
    setError('');
    try {
      const out = await api.post('/admin/import/apply', {
        url: r.url,
        source: r.source,
        product: { ...r.product, name: edit.name, tagline: edit.tagline, maturity: edit.maturity, category: edit.category || null },
        images: { logo: edit.logo ? r.images.logo : null, coverImage: edit.cover ? r.images.coverImage : null },
        sections: r.sections.filter((s, i) => edit.sections[i]),
      });
      options.refresh();
      toast.success(`${edit.name} was added. It is hidden from visitors until you put it live.`);
      const remaining = r.warnings.filter((w) => !/category/i.test(w) || !edit.category);
      navigate(`/admin/products/${out.productId}`, { state: { imported: { name: edit.name, warnings: [...new Set([...out.warnings, ...remaining])] } } });
    } catch (e) {
      onAuthErr(e);
      setError(e.errors?.length ? e.errors.map((x) => x.message).join(' ') : e.message);
    } finally {
      setSaving(false);
    }
  };

  const back = () => {
    reader.setResult(null);
    setEdit(null);
    setError('');
  };

  return (
    <Modal
      title="Import a product from its website"
      onClose={onClose}
      size="lg"
      footer={
        r &&
        edit && (
          <>
            <Button variant="secondary" onClick={back} disabled={saving}>
              Back
            </Button>
            <Button onClick={create} loading={saving} disabled={!edit.name.trim()}>
              Create hidden product
            </Button>
          </>
        )
      }
    >
      {!r || !edit ? (
        <UrlStep
          {...reader}
          onRead={start}
          intro="Paste the link of the product’s own website. We read its texts, pictures, features, steps and questions, and show you what we found. Nothing is saved until you click “Create hidden product”."
        />
      ) : (
        <div>
          <SourceNote result={r} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label">
              <span>Product name</span>
              <input className="input" value={edit.name} maxLength={120} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </label>
            <label className="label">
              <span>Product stage</span>
              <select className="input" value={edit.maturity} onChange={(e) => setEdit({ ...edit, maturity: e.target.value })}>
                {STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="label sm:col-span-2">
              <span>Short description</span>
              <textarea className="input min-h-[70px]" rows={2} maxLength={300} value={edit.tagline} onChange={(e) => setEdit({ ...edit, tagline: e.target.value })} />
            </label>
            <label className="label">
              <span>Category</span>
              <select className="input" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
                <option value="">No category yet</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {catMissing && <small className="font-normal text-[#8a5a00]">The website says “{r.product.category}”, but there is no such category yet. Pick one, or add it later.</small>}
            </label>
            <div className="label">
              <span>Buttons</span>
              <p className="whitespace-pre-line text-sm font-normal text-muted">{ctaText(r.product.cta) || 'None found'}</p>
            </div>
          </div>

          <h3 className="mt-6 mb-2 font-semibold">Pictures</h3>
          {!canMedia && <p className="mb-2 text-sm text-muted">You may not add pictures, so they will not be copied. Ask an admin to add them.</p>}
          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-3">
              <Thumb src={r.images.logo} label="Logo found on the website" square />
              <Check checked={edit.logo} disabled={!r.images.logo || !canMedia} onChange={(v) => setEdit({ ...edit, logo: v })} hint={r.images.logo ? 'Copied into Pictures & files' : 'Not found'}>
                Logo
              </Check>
            </div>
            <div className="flex items-center gap-3">
              <Thumb src={r.images.coverImage} label="Main picture found on the website" />
              <Check checked={edit.cover} disabled={!r.images.coverImage || !canMedia} onChange={(v) => setEdit({ ...edit, cover: v })} hint={r.images.coverImage ? 'Copied into Pictures & files' : 'Not found'}>
                Main picture
              </Check>
            </div>
          </div>

          <h3 className="mt-6 mb-2 font-semibold">Page sections found</h3>
          <SectionChecks sections={r.sections} chosen={edit.sections} setChosen={(sections) => setEdit({ ...edit, sections })} />

          <Warnings items={r.warnings.filter((w) => !(edit.category && /category/i.test(w)))} />
          <p className="mt-4 text-sm text-muted">The product is created <b>hidden</b>. Visitors cannot see it until you click “Save and put live”.</p>
          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ---------------- Product form: message after an import ---------------- */
export function ImportNotice({ item, isNew }) {
  const location = useLocation();
  const navigate = useNavigate();
  const info = location.state?.imported;
  if (isNew || !info || !item?._id) return null;
  const dismiss = () => navigate(location.pathname, { replace: true, state: null });
  return (
    <div role="status" className="mb-4 rounded-2xl border border-[#cfe7a6] bg-[#f3fae4] p-4 text-sm text-[#263b20]">
      <div className="flex items-start justify-between gap-3">
        <strong>{info.name} was created from its website. It is hidden from visitors.</strong>
        <button type="button" className="opacity-70 hover:opacity-100" aria-label="Close message" onClick={dismiss}>
          ×
        </button>
      </div>
      <p className="mt-1">What to check next:</p>
      <ol className="mt-1 list-decimal pl-5">
        <li>Read the details below: name, descriptions, category, stage and buttons. Change anything that is not right, then click Save changes.</li>
        <li>
          Click{' '}
          <Link className="font-semibold underline" to={`/admin/builder/Product/${item._id}`}>
            Edit the page
          </Link>{' '}
          to check the sections (features, steps, questions).
        </li>
        <li>When everything looks right, click “Save and put live”.</li>
      </ol>
      <Warnings items={info.warnings} />
    </div>
  );
}

/* ---------------- Product form: "Update from website" ---------------- */
export function UpdateFromWebsiteButton({ item, isNew, reload, canWrite, dirty }) {
  const [open, setOpen] = useState(false);
  if (isNew || !item?._id || !canWrite) return null;
  const link = item.source?.url || item.websiteUrl;
  if (!link || !/^https?:\/\//i.test(link)) return null;
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)} title="Read the product’s website again and choose what to update">
        Update from website
      </button>
      {open && <UpdateDialog item={item} link={link} dirty={dirty} onClose={(changed) => { setOpen(false); if (changed) reload?.(); }} />}
    </>
  );
}

const show = (field, v, categories) => {
  if (v == null || v === '') return '';
  if (field === 'maturity') return stageLabel(v);
  if (field === 'tags') return (v || []).join(', ');
  if (field === 'cta') return ctaText(v);
  if (field === 'seo') return [v.title, v.description].filter(Boolean).join('\n');
  if (field === 'category') return (typeof v === 'object' ? v.name : categories.find((c) => c._id === v)?.name) || String(v);
  return String(v);
};

function UpdateDialog({ item, link, dirty, onClose }) {
  const reader = useReader(link);
  const { can } = useAuth();
  const canMedia = can('media:write');
  const options = useOptions();
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const categories = options.data?.categories || [];
  const [pick, setPick] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const r = reader.result;

  // One row per product field: what is there now, and what the website says.
  const rows = useMemo(() => {
    if (!r) return [];
    return Object.keys(FIELD_LABELS)
      .map((f) => {
        let next = r.product[f];
        if (f === 'cta' && next) {
          // The website's demo link names the product by the website's slug; this product may use another one.
          const from = `/contact?type=demo&product=${r.product.slug}`;
          const to = `/contact?type=demo&product=${item.slug}`;
          const fix = (b) => (b?.url === from ? { ...b, url: to } : b);
          next = { primary: fix(next.primary), secondary: fix(next.secondary) };
        }
        let unknownCategory = '';
        if (f === 'category') {
          const m = matchCategory(categories, next);
          if (next && !m) unknownCategory = `“${next}” is not one of your categories`;
          next = m?._id || null;
        }
        const now = show(f, item[f], categories);
        const nw = show(f, next, categories);
        return { f, now, nw, value: next, blocked: unknownCategory, same: !!nw && now === nw };
      })
      .filter((row) => row.nw || row.blocked); // parts the website does not mention are not shown
  }, [r, item, categories]);

  if (r && !pick) {
    setPick({
      fields: Object.fromEntries(rows.map((row) => [row.f, !row.blocked && !row.same && row.f !== 'slug'])),
      logo: !!r.images.logo && !item.logo && canMedia,
      cover: !!r.images.coverImage && !item.coverImage && canMedia,
      sections: Object.fromEntries(r.sections.map((s, i) => [i, true])),
    });
  }

  const update = async () => {
    setSaving(true);
    setError('');
    try {
      const fields = Object.keys(pick.fields).filter((f) => pick.fields[f]);
      const product = { ...r.product };
      const cat = rows.find((row) => row.f === 'category');
      if (cat) product.category = cat.value;
      const sections = r.sections.filter((s, i) => pick.sections[i]);
      const out = await api.post('/admin/import/apply', {
        url: r.url,
        source: r.source,
        productId: item._id,
        product,
        images: { logo: pick.logo ? r.images.logo : null, coverImage: pick.cover ? r.images.coverImage : null },
        sections,
        include: { fields, images: pick.logo || pick.cover, sections: sections.length > 0 },
      });
      setDone({ ...out, sectionCount: sections.length, fieldCount: fields.length + (pick.logo ? 1 : 0) + (pick.cover ? 1 : 0) });
      toast.success('The product was updated from its website');
    } catch (e) {
      onAuthErr(e);
      setError(e.errors?.length ? e.errors.map((x) => x.message).join(' ') : e.message);
    } finally {
      setSaving(false);
    }
  };

  const nothingChosen = pick && !Object.values(pick.fields).some(Boolean) && !pick.logo && !pick.cover && !Object.values(pick.sections).some(Boolean);

  return (
    <Modal
      title="Update from website"
      onClose={() => onClose(!!done)}
      size="lg"
      footer={
        done ? (
          <>
            <Link className="btn btn-secondary" to={`/admin/builder/Product/${item._id}`}>
              Open Edit page
            </Link>
            <Button onClick={() => onClose(true)}>Close</Button>
          </>
        ) : (
          r &&
          pick && (
            <>
              <Button variant="secondary" onClick={() => { reader.setResult(null); setPick(null); }} disabled={saving}>
                Back
              </Button>
              <Button onClick={update} loading={saving} disabled={nothingChosen}>
                Update
              </Button>
            </>
          )
        )
      }
    >
      {dirty && !done && <p className="mb-4 rounded-xl bg-[#fdf8e8] p-3 text-sm text-[#5a4716]">You have changes that are not saved yet. Save them first — updating from the website reloads this form.</p>}
      {done ? (
        <div role="status">
          <p className="font-semibold">Done. {done.fieldCount ? `${done.fieldCount} part(s) of the product were updated.` : 'No product details were changed.'}</p>
          {done.sectionCount > 0 && <p className="mt-2">Sections were added as a draft — open Edit page to review and publish.</p>}
          <p className="mt-2 text-sm text-muted">The product’s visibility was not changed.</p>
          <Warnings items={done.warnings} />
        </div>
      ) : !r || !pick ? (
        <UrlStep {...reader} onRead={reader.read} intro="We read the product’s website again and show what is different. You choose what to update. Nothing changes until you click “Update”." />
      ) : (
        <div>
          <SourceNote result={r} />
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-sage/50">
                <tr>
                  <th className="p-2 font-semibold">Update?</th>
                  <th className="p-2 font-semibold">Part</th>
                  <th className="p-2 font-semibold">Now</th>
                  <th className="p-2 font-semibold">On the website</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.f} className="border-t border-line align-top">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        aria-label={`Update ${FIELD_LABELS[row.f]}`}
                        checked={!!pick.fields[row.f]}
                        disabled={!!row.blocked}
                        onChange={(e) => setPick({ ...pick, fields: { ...pick.fields, [row.f]: e.target.checked } })}
                      />
                    </td>
                    <td className="p-2 font-medium">
                      {FIELD_LABELS[row.f]}
                      {row.f === 'slug' && <small className="block font-normal text-muted">Changing it changes the page link.</small>}
                    </td>
                    <td className="max-w-[260px] whitespace-pre-line break-words p-2 text-muted">{row.now ? clipText(row.now) : '—'}</td>
                    <td className="max-w-[260px] whitespace-pre-line break-words p-2">{row.blocked ? <span className="text-muted">{row.blocked}</span> : row.same ? <span className="text-muted">Same as now</span> : clipText(row.nw)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="mt-6 mb-2 font-semibold">Pictures</h3>
          {!canMedia && <p className="mb-2 text-sm text-muted">You may not add pictures, so they cannot be updated.</p>}
          <div className="grid gap-3">
            {[
              ['logo', 'Logo', item.logo, r.images.logo, true],
              ['cover', 'Main picture', item.coverImage, r.images.coverImage, false],
            ].map(([key, label, now, next, square]) => (
              <div key={key} className="flex flex-wrap items-center gap-3">
                <Check checked={pick[key]} disabled={!next || !canMedia} onChange={(v) => setPick({ ...pick, [key]: v })} hint={next ? (now ? 'Replaces the current picture' : 'There is none now') : 'Not found on the website'}>
                  {label}
                </Check>
                <span className="text-xs text-muted">Now</span>
                <Thumb src={now} label={`Current ${label.toLowerCase()}`} square={square} />
                <span aria-hidden="true">→</span>
                <Thumb src={next} label={`${label} on the website`} square={square} />
              </div>
            ))}
          </div>

          <h3 className="mt-6 mb-2 font-semibold">Page sections</h3>
          <p className="mb-2 text-sm text-muted">Chosen sections are added to the page editor as a <b>draft</b>. Visitors see nothing new until you publish the page.</p>
          <SectionChecks sections={r.sections} chosen={pick.sections} setChosen={(sections) => setPick({ ...pick, sections })} />

          <Warnings items={r.warnings} />
          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}

const clipText = (s) => (s.length > 400 ? `${s.slice(0, 400)}…` : s);
