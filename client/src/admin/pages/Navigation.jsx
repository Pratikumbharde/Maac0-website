import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { Card, PageHeader } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useToast } from '../providers';
import { useUnsavedWarning } from '../ResourceManager';

const HEADER_FIELDS = [
  {
    name: 'header',
    label: 'Header menu items',
    type: 'list',
    itemName: 'menu item',
    maxItems: 12,
    hint: 'Use “Mega menu” to show product categories or industries automatically.',
    itemLabel: (it) => `${it.label || 'Untitled'}${it.mega && it.mega !== 'none' ? ` · ${it.mega} mega menu` : ''}${it.children?.length ? ` · ${it.children.length} links` : ''}`,
    defaultItem: () => ({ label: '', url: '', mega: 'none', children: [] }),
    itemFields: [
      { name: 'label', label: 'Label', type: 'text' },
      { name: 'url', label: 'URL', type: 'url' },
      {
        name: 'mega',
        label: 'Mega menu',
        type: 'select',
        options: [
          { value: 'none', label: 'None (simple link / dropdown)' },
          { value: 'products', label: 'Products — categories & featured products' },
          { value: 'solutions', label: 'Solutions — industries' },
        ],
      },
      {
        name: 'children',
        label: 'Dropdown links',
        type: 'list',
        itemName: 'link',
        itemLabel: (it) => it.label,
        defaultItem: { label: '', url: '', description: '' },
        itemFields: [
          { name: 'label', label: 'Label', type: 'text' },
          { name: 'url', label: 'URL', type: 'url' },
          { name: 'description', label: 'Short description', type: 'text', full: true },
        ],
      },
    ],
  },
  { name: 'headerCta', label: 'Header call-to-action button', type: 'link' },
];

const FOOTER_FIELDS = [
  {
    name: 'footer',
    label: 'Footer columns',
    type: 'list',
    itemName: 'column',
    maxItems: 8,
    itemLabel: (it) => `${it.title || 'Untitled'} · ${it.links?.length || 0} links`,
    defaultItem: () => ({ title: '', links: [] }),
    itemFields: [
      { name: 'title', label: 'Column title', type: 'text', full: true },
      {
        name: 'links',
        label: 'Links',
        type: 'list',
        itemName: 'link',
        itemLabel: (it) => it.label,
        defaultItem: { label: '', url: '' },
        itemFields: [
          { name: 'label', label: 'Label', type: 'text' },
          { name: 'url', label: 'URL', type: 'url' },
        ],
      },
    ],
  },
];

const pickNav = (d = {}) => ({ header: d.header || [], headerCta: { label: d.headerCta?.label || '', url: d.headerCta?.url || '' }, footer: d.footer || [] });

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
      toast.success('Navigation saved');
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
      <Seo title="Navigation" noindex />
      <PageHeader
        title="Navigation"
        description="Header menu, mega menus and footer links."
        actions={
          canWrite && (
            <Button loading={saving} disabled={!dirty} onClick={save}>
              Save navigation
            </Button>
          )
        }
      />
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !form ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-5">
          {Object.keys(errors).length > 0 && (
            <ul role="alert" className="rounded-2xl border border-[#f3c4bf] bg-[#fff4f2] p-4 text-sm text-[#7a1c12]">
              {Object.entries(errors).map(([k, m]) => (
                <li key={k}>
                  <code>{k}</code>: {m}
                </li>
              ))}
            </ul>
          )}
          <Card title="Header">
            <FormFields fields={HEADER_FIELDS} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />
          </Card>
          <Card title="Footer">
            <FormFields fields={FOOTER_FIELDS} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />
          </Card>
          {canWrite && (
            <div className="flex justify-end">
              <Button loading={saving} disabled={!dirty} onClick={save}>
                Save navigation
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
