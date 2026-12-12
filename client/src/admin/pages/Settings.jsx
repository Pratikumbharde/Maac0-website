import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { PageHeader, Tabs } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useToast } from '../providers';
import { HomeSectionsEditor, LabelsEditor, PageHeadersEditor, ThemeEditor } from '../SiteSettingsEditors';
import { useUnsavedWarning } from '../ResourceManager';

const TABS = [
  {
    key: 'general',
    label: 'General',
    fields: [
      { name: 'siteName', label: 'Site name', type: 'text' },
      { name: 'companyName', label: 'Legal company name', type: 'text' },
      { name: 'tagline', label: 'Tagline', type: 'text', full: true },
      { name: 'logo', label: 'Logo', type: 'image' },
      { name: 'favicon', label: 'Favicon', type: 'image' },
      { type: 'heading', label: 'Announcement bar' },
      { name: 'announcement.enabled', label: 'Show announcement bar', type: 'toggle', full: true },
      { name: 'announcement.text', label: 'Announcement text', type: 'text' },
      { name: 'announcement.url', label: 'Announcement link', type: 'url' },
    ],
  },
  {
    key: 'contact',
    label: 'Contact & social',
    fields: [
      { name: 'contact.email', label: 'General email', type: 'email' },
      { name: 'contact.salesEmail', label: 'Sales email', type: 'email' },
      { name: 'contact.supportEmail', label: 'Support email', type: 'email' },
      { name: 'contact.phone', label: 'Phone', type: 'text' },
      { name: 'contact.address', label: 'Address', type: 'textarea', rows: 3 },
      {
        name: 'social',
        label: 'Social links',
        type: 'list',
        itemName: 'link',
        maxItems: 12,
        itemLabel: (it) => it.label,
        defaultItem: { label: '', url: '' },
        itemFields: [
          { name: 'label', label: 'Network', type: 'text', placeholder: 'LinkedIn' },
          { name: 'url', label: 'URL', type: 'url' },
        ],
      },
    ],
  },
  {
    key: 'home',
    label: 'Homepage',
    intro: 'Text and imagery for the homepage. Products, categories, solutions and demos on the homepage come from the catalog automatically.',
    fields: [
      { type: 'heading', label: 'Hero' },
      { name: 'home.heroEyebrow', label: 'Eyebrow', type: 'text', placeholder: 'MAA0 · Unified business ecosystem' },
      { name: 'home.heroTitle', label: 'Headline', type: 'text', placeholder: 'Everything your business needs.' },
      { name: 'home.heroHighlight', label: 'Highlighted headline line', type: 'text', placeholder: 'One intelligent ecosystem.' },
      { name: 'home.heroSubtitle', label: 'Subtitle', type: 'textarea', rows: 2 },
      { name: 'home.heroImage', label: 'Hero image (genuine product screenshot)', type: 'image' },
      { name: 'home.heroImageAlt', label: 'Hero image alt text', type: 'text', full: true },
      { name: 'home.primaryCta', label: 'Primary button', type: 'link' },
      { name: 'home.secondaryCta', label: 'Secondary button', type: 'link' },
      { type: 'heading', label: 'Ecosystem overview' },
      { name: 'home.ecosystemTitle', label: 'Title', type: 'text', full: true },
      { name: 'home.ecosystemBody', label: 'Body', type: 'textarea', rows: 3 },
      { type: 'heading', label: 'Company advantages' },
      {
        name: 'home.advantages',
        label: 'Advantages',
        type: 'list',
        itemName: 'advantage',
        hint: 'Factual differentiators only — no unverified claims.',
        itemLabel: (it) => it.title,
        defaultItem: { title: '', description: '' },
        itemFields: [
          { name: 'title', label: 'Title', type: 'text' },
          { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
        ],
      },
      { type: 'heading', label: 'Final call to action' },
      { name: 'home.finalCtaTitle', label: 'Title', type: 'text', full: true },
      { name: 'home.finalCtaBody', label: 'Body', type: 'textarea', rows: 2 },
      { type: 'heading', label: 'Homepage sections', hint: 'Order, visibility and headings of every homepage section.' },
    ],
    editor: 'homeSections',
  },
  {
    key: 'pageHeaders',
    label: 'Page headings',
    intro: 'The overline, title and intro shown at the top of each listing page.',
    fields: [],
    roots: ['pageHeaders'],
    editor: 'pageHeaders',
  },
  { key: 'labels', label: 'Labels & text', fields: [], roots: ['labels'], editor: 'labels' },
  { key: 'theme', label: 'Theme', fields: [], roots: ['theme'], editor: 'theme' },
  {
    key: 'seo',
    label: 'SEO defaults',
    fields: [
      { name: 'seo.defaultTitle', label: 'Default title', type: 'text', recommended: 60, max: 120 },
      { name: 'seo.titleTemplate', label: 'Title template', type: 'text', placeholder: '%s | MAA0', hint: 'Use %s where the page title goes.' },
      { name: 'seo.defaultDescription', label: 'Default meta description', type: 'textarea', rows: 3, recommended: 160, max: 320 },
      { name: 'seo.ogImage', label: 'Default social sharing image', type: 'image' },
    ],
  },
  {
    key: 'leads',
    label: 'Leads & privacy',
    fields: [
      { name: 'leadNotifyEmails', label: 'Lead notification recipients', type: 'tags', placeholder: 'sales@company.com', hint: 'New enquiries are emailed to these addresses via SMTP (max 10).' },
      { name: 'privacyNotice', label: 'Privacy notice shown on forms', type: 'textarea', rows: 4 },
    ],
  },
];

const KEYS = ['siteName', 'tagline', 'companyName', 'logo', 'favicon', 'contact', 'social', 'announcement', 'home', 'seo', 'leadNotifyEmails', 'privacyNotice', 'pageHeaders', 'labels', 'theme'];
const OBJECT_KEYS = ['contact', 'announcement', 'home', 'seo', 'pageHeaders', 'labels', 'theme'];
const pickSettings = (d = {}) => Object.fromEntries(KEYS.map((k) => [k, d[k] ?? (['social', 'leadNotifyEmails'].includes(k) ? [] : OBJECT_KEYS.includes(k) ? {} : '')]));
const tabRoots = (t) => t.roots || t.fields.map((f) => f.name?.split('.')[0]).filter(Boolean);
const omitLabel = ({ label: _label, ...rest }) => rest;

/** Remove empty-string emails that would fail server email validation. */
function toPayload(form) {
  const p = { ...form, announcement: { enabled: !!form.announcement?.enabled, text: form.announcement?.text || '', url: form.announcement?.url || '' } };
  p.leadNotifyEmails = (form.leadNotifyEmails || []).filter(Boolean);
  // `label` on sections / page headers is a display name from the defaults, not stored data.
  const home = form.home || {};
  p.home = { ...home };
  if (Array.isArray(home.sections)) p.home.sections = home.sections.filter((s) => s?.key).map((s) => ({ ...omitLabel(s), enabled: s.enabled !== false }));
  p.pageHeaders = Object.fromEntries(Object.entries(form.pageHeaders || {}).map(([k, v]) => [k, omitLabel(v || {})]));
  // Empty labels are dropped so the site falls back to the default wording.
  p.labels = Object.fromEntries(Object.entries(form.labels || {}).filter(([, v]) => v != null && String(v).trim() !== '').map(([k, v]) => [k, String(v)]));
  const theme = { ...(form.theme || {}) };
  if (theme.radius === '' || theme.radius == null || !Number.isFinite(Number(theme.radius))) delete theme.radius;
  else theme.radius = Number(theme.radius);
  for (const [k, v] of Object.entries(theme)) if (v === '' || v == null) delete theme[k];
  p.theme = theme;
  return p;
}

export default function SettingsPage() {
  return (
    <Guard perm="settings:read">
      <SettingsEditor />
    </Guard>
  );
}

function SettingsEditor() {
  const { can } = useAuth();
  const canWrite = can('settings:write');
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('tab')) || TABS[0];
  const { data, error, reload } = useApi('/admin/settings');
  const { data: defaults } = useApi('/admin/settings/defaults');
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setForm(pickSettings(data));
      setSaved(pickSettings(data));
    }
  }, [data]);
  const dirty = form && JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedWarning(dirty);

  const save = async (e) => {
    e?.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const doc = await api.put('/admin/settings', toPayload(form));
      setForm(pickSettings(doc));
      setSaved(pickSettings(doc));
      toast.success('Settings saved');
    } catch (err) {
      onAuthErr(err);
      setErrors(err.fieldErrors || {});
      toast.error(err.message);
      const first = err.errors?.[0]?.path?.split('.')[0];
      const t = first && TABS.find((tb) => tabRoots(tb).includes(first));
      if (t) setParams({ tab: t.key });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Seo title="Settings" noindex />
      <PageHeader
        title="Site settings"
        description="Branding, contact details, homepage content, page headings, interface text and theme."
        actions={
          canWrite && (
            <Button loading={saving} disabled={!dirty} onClick={save}>
              Save settings
            </Button>
          )
        }
      />
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !form ? (
        <LoadingBlock />
      ) : (
        <>
          <Tabs tabs={TABS} active={tab.key} onChange={(k) => setParams({ tab: k })} />
          {Object.keys(errors).length > 0 && (
            <ul role="alert" className="mb-4 rounded-2xl border border-[#f3c4bf] bg-[#fff4f2] p-4 text-sm text-[#7a1c12]">
              {Object.entries(errors).map(([k, m]) => (
                <li key={k}>
                  <code>{k}</code>: {m}
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={save}>
            <div className="card p-5 sm:p-6">
              {tab.intro && <p className="mb-4 text-sm text-muted">{tab.intro}</p>}
              {tab.fields.length > 0 && <FormFields fields={tab.fields} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />}
              {tab.editor === 'homeSections' && (
                <div className="mt-4">
                  <HomeSectionsEditor
                    value={form.home?.sections}
                    onChange={(sections) => setForm((f) => ({ ...f, home: { ...f.home, sections } }))}
                    defaults={defaults?.homeSections}
                    errors={errors}
                    disabled={!canWrite}
                  />
                </div>
              )}
              {tab.editor === 'pageHeaders' && (
                <PageHeadersEditor value={form.pageHeaders} onChange={(pageHeaders) => setForm((f) => ({ ...f, pageHeaders }))} defaults={defaults?.pageHeaders} errors={errors} disabled={!canWrite} />
              )}
              {tab.editor === 'labels' && <LabelsEditor value={form.labels} onChange={(labels) => setForm((f) => ({ ...f, labels }))} defaults={defaults?.labels} errors={errors} disabled={!canWrite} />}
              {tab.editor === 'theme' && <ThemeEditor value={form.theme} onChange={(theme) => setForm((f) => ({ ...f, theme }))} defaults={defaults?.theme} errors={errors} disabled={!canWrite} />}
            </div>
            {canWrite && (
              <div className="mt-4 flex items-center justify-end gap-3">
                {dirty && <span className="text-xs font-semibold text-[#b25e09]">● Unsaved changes</span>}
                <Button type="submit" loading={saving} disabled={!dirty}>
                  Save settings
                </Button>
              </div>
            )}
          </form>
        </>
      )}
    </>
  );
}
