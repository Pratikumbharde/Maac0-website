import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { PageHeader, Tabs } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useToast } from '../providers';
import { LabelsEditor } from '../SiteSettingsEditors';
import { useUnsavedWarning } from '../ResourceManager';

const TABS = [
  {
    key: 'general',
    label: 'General',
    intro: (
      <span className="block rounded-xl bg-sage p-3 text-ink">
        The home page and directory pages (Products, Demos, Solutions…) are edited in <Link to="/admin/pages" className="font-semibold underline">Pages</Link> with the visual editor.
      </span>
    ),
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
  { key: 'labels', label: 'Labels & text', fields: [], roots: ['labels'], editor: 'labels' },
  {
    key: 'theme',
    label: 'Theme',
    fields: [],
    roots: [],
    intro: (
      <span className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sage p-4 text-ink">
        <span>
          <b className="block">Colours, fonts and shapes now live in the theme builder.</b>
          Edit light and dark colours with a live preview of your site, apply presets and check contrast.
        </span>
        <Link to="/admin/theme" className="btn btn-dark btn-sm">
          Open the theme builder →
        </Link>
      </span>
    ),
  },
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

const KEYS = ['siteName', 'tagline', 'companyName', 'logo', 'favicon', 'contact', 'social', 'announcement', 'seo', 'leadNotifyEmails', 'privacyNotice', 'labels'];
const OBJECT_KEYS = ['contact', 'announcement', 'seo', 'labels'];
const pickSettings = (d = {}) => Object.fromEntries(KEYS.map((k) => [k, d[k] ?? (['social', 'leadNotifyEmails'].includes(k) ? [] : OBJECT_KEYS.includes(k) ? {} : '')]));
const tabRoots = (t) => t.roots || t.fields.map((f) => f.name?.split('.')[0]).filter(Boolean);

/** Remove empty-string emails that would fail server email validation. */
function toPayload(form) {
  const p = { ...form, announcement: { enabled: !!form.announcement?.enabled, text: form.announcement?.text || '', url: form.announcement?.url || '' } };
  p.leadNotifyEmails = (form.leadNotifyEmails || []).filter(Boolean);
  // Empty labels are dropped so the site falls back to the default wording.
  p.labels = Object.fromEntries(Object.entries(form.labels || {}).filter(([, v]) => v != null && String(v).trim() !== '').map(([k, v]) => [k, String(v)]));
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
        description="Branding, contact details, interface text, theme and SEO defaults."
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
              {tab.editor === 'labels' && <LabelsEditor value={form.labels} onChange={(labels) => setForm((f) => ({ ...f, labels }))} defaults={defaults?.labels} errors={errors} disabled={!canWrite} />}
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
