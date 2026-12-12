import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { Card, PageHeader } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useToast } from '../providers';
import { useUnsavedWarning } from '../ResourceManager';
import { PAGES_LIST, pageTree } from '../builder/PagesAdmin';

/* ---------- URL input with a "Choose page" dropdown ---------- */
const PagesCtx = createContext([]);

function PageUrlInput({ value, onChange, disabled, id, label = 'Link' }) {
  const pages = useContext(PagesCtx);
  const match = pages.find(({ page }) => page.path === value);
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
      <input id={id} className="input" inputMode="url" aria-label={label} placeholder="Choose a page, or paste a web address" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      <select className="input sm:max-w-[220px]" aria-label={`Choose a page for ${label}`} value={match ? match.page.path : ''} disabled={disabled || !pages.length} onChange={(e) => e.target.value && onChange(e.target.value)}>
        <option value="">{pages.length ? 'Choose a page…' : 'Loading pages…'}</option>
        {pages.map(({ page, depth }) => (
          <option key={page._id} value={page.path}>
            {'\u00a0\u00a0'.repeat(depth)}
            {page.title} — {page.path}
            {page.status !== 'published' ? ' (hidden, draft)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
const urlField = (name = 'url', label = 'Link to') => ({ name, label, type: 'custom', full: true, render: (p) => <PageUrlInput {...p} label={label} /> });

function LinkWithPage({ value, onChange, disabled, label, placeholder = 'Button text' }) {
  const v = value || {};
  return (
    <div className="grid gap-2">
      <input className="input" aria-label={`${label}: text`} placeholder={placeholder} value={v.label ?? ''} disabled={disabled} onChange={(e) => onChange({ ...v, label: e.target.value })} />
      <PageUrlInput value={v.url} disabled={disabled} label={`${label}: link`} onChange={(url) => onChange({ ...v, url })} />
    </div>
  );
}

const HEADER_FIELDS = [
  {
    name: 'header',
    label: 'Top menu',
    type: 'list',
    itemName: 'menu link',
    maxItems: 12,
    hint: 'Choose a “Big drop-down menu” to list your products or industries automatically.',
    itemLabel: (it) => `${it.label || 'Untitled'}${it.mega && it.mega !== 'none' ? ` · big drop-down of ${it.mega}` : ''}${it.children?.length ? ` · ${it.children.length} drop-down links` : ''}`,
    defaultItem: () => ({ label: '', url: '', mega: 'none', children: [] }),
    itemFields: [
      { name: 'label', label: 'Text shown in the menu', type: 'text' },
      urlField(),
      {
        name: 'mega',
        label: 'Big drop-down menu',
        type: 'select',
        options: [
          { value: 'none', label: 'No (a simple link, or the drop-down links below)' },
          { value: 'products', label: 'Yes, list all products by category' },
          { value: 'solutions', label: 'Yes, list all industry solutions' },
        ],
      },
      {
        name: 'children',
        label: 'Drop-down links', hint: 'Optional. Links that open under this menu item.',
        type: 'list',
        itemName: 'link',
        itemLabel: (it) => it.label,
        defaultItem: { label: '', url: '', description: '' },
        itemFields: [
          { name: 'label', label: 'Link text', type: 'text', full: true },
          urlField(),
          { name: 'description', label: 'Short description (optional)', type: 'text', full: true },
        ],
      },
    ],
  },
  {
    name: 'headerCta',
    label: 'Highlighted button in the top menu',
    hint: 'The coloured button on the right of the top menu. Leave the text empty to show “Request a demo”.',
    type: 'custom',
    full: true,
    render: (p) => <LinkWithPage {...p} label="Highlighted button" />,
  },
  { type: 'heading', label: '“Contact” button in the top menu' },
  { name: 'headerContact.show', label: 'Show the “Contact” button', type: 'toggle', full: true, hint: 'The plain button just before the highlighted button.' },
  {
    name: 'headerContact',
    label: 'Contact button text and link',
    hint: 'Leave empty to show “Contact” and open the contact page.',
    type: 'custom',
    full: true,
    render: (p) => <LinkWithPage {...p} label="Contact button" placeholder="Contact" />,
  },
];

const FOOTER_FIELDS = [
  {
    name: 'footer',
    label: 'Footer link columns',
    type: 'list',
    itemName: 'column',
    maxItems: 8,
    itemLabel: (it) => `${it.title || 'No heading'} · ${it.links?.length || 0} links`,
    defaultItem: () => ({ title: '', links: [] }),
    itemFields: [
      { name: 'title', label: 'Column heading', type: 'text', full: true },
      {
        name: 'links',
        label: 'Links',
        type: 'list',
        itemName: 'link',
        itemLabel: (it) => it.label,
        defaultItem: { label: '', url: '' },
        itemFields: [
          { name: 'label', label: 'Link text', type: 'text', full: true },
          urlField(),
        ],
      },
    ],
  },
];

const pickNav = (d = {}) => ({
  header: d.header || [],
  headerCta: { label: d.headerCta?.label || '', url: d.headerCta?.url || '' },
  headerContact: { show: d.headerContact?.show !== false, label: d.headerContact?.label || '', url: d.headerContact?.url || '' },
  footer: d.footer || [],
});

export default function NavigationPage() {
  return (
    <Guard perm="navigation:read">
      <NavigationEditor />
    </Guard>
  );
}

function NavigationEditor() {
  const { can } = useAuth();
  const canWrite = can('navigation:write');
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const { data, error, reload } = useApi('/admin/navigation');
  const pagesList = useApi(can('pages:read') ? PAGES_LIST : null);
  const pageOptions = pageTree(pagesList.data?.items || []);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setForm(pickNav(data));
      setSaved(pickNav(data));
    }
  }, [data]);
  const dirty = form && JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedWarning(dirty);

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const doc = await api.put('/admin/navigation', form);
      setForm(pickNav(doc));
      setSaved(pickNav(doc));
      toast.success('Menus saved. The website is updated.');
    } catch (e) {
      onAuthErr(e);
      setErrors(e.fieldErrors || {});
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Seo title="Menus" noindex />
      <PageHeader
        title="Menus"
        description="The top menu, its big drop-down menus, its buttons, and the footer links."
        actions={
          canWrite && (
            <Button loading={saving} disabled={!dirty} onClick={save}>
              Save menus
            </Button>
          )
        }
      />
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !form ? (
        <LoadingBlock />
      ) : (
        <PagesCtx.Provider value={pageOptions}>
        <div className="grid gap-5">
          {Object.keys(errors).length > 0 && (
            <ul role="alert" className="rounded-2xl border border-[#f3c4bf] bg-[#fff4f2] p-4 text-sm text-[#7a1c12]">
              {Object.entries(errors).map(([k, m]) => (
                <li key={k}>
                  {m}
                </li>
              ))}
            </ul>
          )}
          <Card title="Top menu">
            <FormFields fields={HEADER_FIELDS} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />
          </Card>
          <Card title="Footer links" description="The columns of links at the bottom of every page.">
            <FormFields fields={FOOTER_FIELDS} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />
          </Card>
          {canWrite && (
            <div className="flex justify-end">
              <Button loading={saving} disabled={!dirty} onClick={save}>
                Save menus
              </Button>
            </div>
          )}
        </div>
        </PagesCtx.Provider>
      )}
    </>
  );
}
