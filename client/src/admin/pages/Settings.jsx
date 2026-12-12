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
        To change the home page or pages like Products, Demos and Solutions, go to <Link to="/admin/pages" className="font-semibold underline">Pages</Link> and use the visual editor.
      </span>
    ),
    fields: [
      { name: 'siteName', label: 'Website name', type: 'text', hint: 'Shown in the browser tab and in Google.' },
      { name: 'companyName', label: 'Official company name', type: 'text', hint: 'Used in the copyright line at the bottom of every page.' },
      { name: 'tagline', label: 'Short slogan', type: 'text', full: true },
      { name: 'logo', label: 'Logo', type: 'image' },
      { name: 'favicon', label: 'Small browser-tab icon', type: 'image', hint: 'A small square picture shown next to the page name in the browser tab.' },
      { type: 'heading', label: 'Message bar at the top of the website' },
      { name: 'announcement.enabled', label: 'Show the message bar', type: 'toggle', full: true },
      { name: 'announcement.text', label: 'Message', type: 'text' },
      { name: 'announcement.url', label: 'Link (optional)', hint: 'Where visitors go when they click the message.', type: 'url' },
    ],
  },
  {
    key: 'contact',
    label: 'Contact details & social media',
    fields: [
      { name: 'contact.email', label: 'Main email address', type: 'email' },
      { name: 'contact.salesEmail', label: 'Sales email address', type: 'email' },
      { name: 'contact.supportEmail', label: 'Support email address', type: 'email' },
      { name: 'contact.phone', label: 'Phone number', type: 'text' },
      { name: 'contact.address', label: 'Address', type: 'textarea', rows: 3 },
      {
        name: 'social',
        label: 'Social media links',
        type: 'list',
        itemName: 'link',
        maxItems: 12,
        itemLabel: (it) => it.label,
        defaultItem: { label: '', url: '' },
        itemFields: [
          { name: 'label', label: 'Name', type: 'text', placeholder: 'LinkedIn' },
          { name: 'url', label: 'Web address', type: 'url', placeholder: 'https://…' },
        ],
      },
    ],
  },
  { key: 'labels', label: 'Labels & text', fields: [], roots: ['labels'], editor: 'labels' },
  {
    key: 'theme',
    label: 'Colours & fonts',
    fields: [],
    roots: [],
    intro: (
      <span className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sage p-4 text-ink">
        <span>
          <b className="block">Colours, fonts and shapes have their own page.</b>
          Change the light and dark colours while you see your website, try ready-made looks and check that text is easy to read.
        </span>
        <Link to="/admin/theme" className="btn btn-dark btn-sm">
          Open colours & fonts →
        </Link>
      </span>
    ),
  },
  {
    key: 'seo',
    label: 'Google & sharing',
    fields: [
      { name: 'seo.defaultTitle', label: 'Title shown in Google', type: 'text', recommended: 60, max: 120, hint: 'Used for any page that has no title of its own.' },
      { name: 'seo.titleTemplate', label: 'Page title pattern', type: 'text', placeholder: '%s | MAAC0', hint: 'Type %s where each page’s own title should go. Example: “%s | MAAC0” shows as “Pricing | MAAC0”.' },
      { name: 'seo.defaultDescription', label: 'Description shown in Google', hint: 'One or two sentences about your business, used when a page has no description of its own.', type: 'textarea', rows: 3, recommended: 160, max: 320 },
      { name: 'seo.ogImage', label: 'Picture shown when shared on WhatsApp, Facebook…', hint: 'Used when a page has no picture of its own.', type: 'image' },
    ],
  },
  {
    key: 'leads',
    label: 'Enquiries & privacy',
    fields: [
      { name: 'leadNotifyEmails', label: 'Who gets an email for each new enquiry', type: 'tags', placeholder: 'sales@company.com', hint: 'Type an email address and press Enter. Up to 10 addresses.' },
      { name: 'privacyNotice', label: 'Privacy note shown under the forms', type: 'textarea', rows: 4 },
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
      toast.success('Settings saved. The website is updated.');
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
        title="Website settings"
        description="Your logo, contact details, button wording and how you appear in Google."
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
                  {m}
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
                {dirty && <span className="text-xs font-semibold text-[#b25e09]">● Changes not saved yet</span>}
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
