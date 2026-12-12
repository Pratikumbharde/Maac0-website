import { useSearchParams } from 'react-router';
import Seo from '@/components/Seo';
import { LoadingBlock } from '@/components/ui';
import SectionBuilder from '../SectionBuilder';
import { PageHeader } from '../ui';
import { useOptions } from '../providers';
import { AdminError } from '../guards';
import { useApi } from '@/lib/hooks';

const OWNER_TYPES = [
  { value: 'Product', label: 'Product', source: 'products', path: (s) => `/products/${s}?preview=1` },
  { value: 'Page', label: 'Page', source: 'pages', path: (s) => `/${s}?preview=1` },
  { value: 'Solution', label: 'Solution', source: 'solutions', path: (s) => `/solutions/${s}` },
];

/** Pick any product, page or solution and edit its sections. */
export default function ProductSections() {
  const [params, setParams] = useSearchParams();
  const ownerType = params.get('type') || 'Product';
  const owner = params.get('owner') || '';
  const options = useOptions();
  // Pages are not part of /admin/options; load them directly.
  const pages = useApi(ownerType === 'Page' ? '/admin/pages?limit=500&sort=title' : null);
  const meta = OWNER_TYPES.find((o) => o.value === ownerType) || OWNER_TYPES[0];
  const items = ownerType === 'Page' ? pages.data?.items || options.data?.pages || [] : options.data?.[meta.source] || [];
  const selected = items.find((i) => i._id === owner);

  return (
    <>
      <Seo title="Section builder" noindex />
      <PageHeader title="Section builder" description="Enable, disable, reorder and edit the content blocks of any product, page or solution." />
      <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <label className="label">
          <span>Content type</span>
          <select className="input" value={ownerType} onChange={(e) => setParams({ type: e.target.value })}>
            {OWNER_TYPES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="label min-w-[260px] flex-1">
          <span>{meta.label}</span>
          <select className="input" value={owner} onChange={(e) => setParams({ type: ownerType, owner: e.target.value })}>
            <option value="">— Select {meta.label.toLowerCase()} —</option>
            {items.map((i) => (
              <option key={i._id} value={i._id}>
                {i.name || i.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {options.error ? (
        <AdminError error={options.error} onRetry={options.refresh} />
      ) : pages.error ? (
        <AdminError error={pages.error} onRetry={pages.reload} />
      ) : !options.data ? (
        <LoadingBlock />
      ) : owner ? (
        <SectionBuilder key={owner} ownerType={ownerType} owner={owner} previewUrl={selected?.slug ? meta.path(selected.slug) : undefined} />
      ) : (
        <p className="text-muted">Select a {meta.label.toLowerCase()} to edit its sections.</p>
      )}
    </>
  );
}
