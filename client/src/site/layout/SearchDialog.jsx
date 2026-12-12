import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useApi, useDebounced } from '@/lib/hooks';
import { qs } from '@/lib/api';
import { Spinner } from '@/components/ui';
import { useSite } from '../context';

const GROUPS = [
  ['products', 'Products', (x) => `/products/${x.slug}`, (x) => x.name, (x) => x.tagline],
  ['solutions', 'Solutions', (x) => `/solutions/${x.slug}`, (x) => x.name, (x) => x.summary],
  ['demos', 'Demos', (x) => `/demo/${x.slug}`, (x) => x.title, (x) => x.summary],
  ['integrations', 'Integrations', (x) => `/integrations/${x.slug}`, (x) => x.name, (x) => x.summary],
  ['resources', 'Resources', (x) => `/resources/${x.slug}`, (x) => x.title, (x) => x.excerpt],
];

export default function SearchDialog({ open, onClose }) {
  const { t } = useSite();
  const ref = useRef(null);
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 250);
  const { data, loading, error } = useApi(open && dq.length >= 2 ? `/public/search${qs({ q: dq })}` : null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const total = data ? GROUPS.reduce((n, [k]) => n + (data[k]?.length || 0), 0) : 0;

  return (
    <dialog
      ref={ref}
      className="site-dialog mx-auto mt-[10vh] w-[min(680px,94vw)] max-w-none rounded-3xl border border-white bg-[#f7faf5] p-0 text-[#202522] shadow-[0_20px_70px_#0003]"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Search the site"
    >
      <div className="flex items-center gap-2 border-b border-[#e5e8e4] p-3">
        <span aria-hidden="true" className="pl-2 text-lg">
          ⌕
        </span>
        <input
          autoFocus
          type="search"
          className="w-full bg-transparent px-2 py-2 text-[16px] outline-none"
          placeholder={t('searchPlaceholder')}
          aria-label={t('search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {loading && <Spinner small />}
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Esc
        </button>
      </div>
      <div className="max-h-[60vh] overflow-auto p-3" aria-live="polite">
        {dq.length < 2 && <p className="p-3 text-[14px] text-[#647069]">Type at least two characters to search.</p>}
        {error && <p className="p-3 text-[14px] text-[#b42318]">Search is unavailable right now. Please try again.</p>}
        {data && dq.length >= 2 && !loading && total === 0 && <p className="p-3 text-[14px] text-[#647069]">{t('noResults')}</p>}
        {data &&
          dq.length >= 2 &&
          GROUPS.map(([key, label, href, name, sub]) =>
            data[key]?.length ? (
              <div key={key} className="mb-2">
                <h3 className="overline px-3 py-2 !text-[#607168]">{label}</h3>
                <ul>
                  {data[key].map((x) => (
                    <li key={x._id || x.slug}>
                      <Link to={href(x)} onClick={onClose} className="block rounded-xl px-3 py-2 hover:bg-[#edf2e9]">
                        <b className="block text-[14px]">{name(x)}</b>
                        {sub(x) && <span className="line-clamp-1 text-[12px] text-[#647069]">{sub(x)}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
      </div>
    </dialog>
  );
}
