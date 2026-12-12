import { useMemo, useState } from 'react';
import { useApi } from '@/lib/hooks';
import { LoadingBlock } from '@/components/ui';
import { Modal } from '../ui';
import { SECTION_TYPES } from '../sectionFields';
import { Thumb } from './thumbs';

export const GROUPS = [
  { key: 'content', label: 'Text & layout' },
  { key: 'media', label: 'Pictures & video' },
  { key: 'catalog', label: 'From your products' },
  { key: 'module', label: 'Ready-made lists & forms' },
];
// The contact form is a form, so it lives with the ready-made lists & forms.
const groupOf = (t) => (t.type === 'leadForm' ? 'module' : t.group || 'content');

/** "Add a section" gallery. Calls onPick(type). */
export default function SectionGallery({ ownerType, onPick, onClose }) {
  const types = useApi('/admin/sections/types');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const server = types.data?.types;
    const base = server?.length
      ? server.filter((t) => SECTION_TYPES[t.type])
      : Object.entries(SECTION_TYPES).map(([type, m]) => ({ type, label: m.label, description: m.description, group: 'content' }));
    const needle = q.trim().toLowerCase();
    return base
      .filter((t) => !SECTION_TYPES[t.type]?.productOnly || ownerType === 'Product')
      .filter((t) => !needle || `${t.label} ${t.description} ${t.type}`.toLowerCase().includes(needle));
  }, [types.data, q, ownerType]);

  return (
    <Modal title="Add a section" onClose={onClose} size="xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Pick the kind of section you want. You can change all of its text and pictures afterwards.</p>
        <input type="search" className="input max-w-xs" placeholder="Search, e.g. picture or button" aria-label="Search sections" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      {!types.data && !types.error ? (
        <LoadingBlock />
      ) : list.length === 0 ? (
        <p className="py-8 text-center text-muted">Nothing found for “{q}”. Try another word, such as text, picture or form.</p>
      ) : (
        GROUPS.map((g) => {
          const items = list.filter((t) => groupOf(t) === g.key);
          if (!items.length) return null;
          return (
            <section key={g.key} className="mb-6" aria-labelledby={`sg-${g.key}`}>
              <h3 id={`sg-${g.key}`} className="overline mb-2">
                {g.label}
              </h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {items.map((t) => (
                  <li key={t.type}>
                    <button
                      type="button"
                      onClick={() => onPick(t.type)}
                      className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition hover:border-lime-strong hover:shadow-md focus-visible:border-lime-strong"
                    >
                      <Thumb type={t.type} className="block aspect-[3/2] w-full border-b border-line" />
                      <span className="block px-3 pt-2 text-sm font-semibold">{t.label}</span>
                      <span className="block px-3 pb-3 text-xs text-muted">{t.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </Modal>
  );
}
