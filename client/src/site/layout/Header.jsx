import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { ButtonLink, SmartLink, cx } from '@/components/ui';
import { Maturity } from '../components/common';
import { useSite } from '../context';
import SearchDialog from './SearchDialog';

function Announcement() {
  const { settings } = useSite();
  const { pathname } = useLocation();
  const a = settings.announcement;
  const key = `ann-dismissed:${a?.text || ''}`;
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  // Never shown inside the builder preview.
  if (!a?.enabled || !a.text || hidden || pathname === '/__preview') return null;
  return (
    <div className="site-announcement relative bg-announce-bg px-10 py-2 text-center text-[12px] text-announce-text">
      {a.url ? (
        <SmartLink to={a.url} className="font-semibold hover:underline">
          {a.text} ↗
        </SmartLink>
      ) : (
        <span>{a.text}</span>
      )}
      <button
        type="button"
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2 text-base leading-none"
        aria-label="Dismiss announcement"
        onClick={() => {
          setHidden(true);
          try {
            sessionStorage.setItem(key, '1');
          } catch {
            /* ignore */
          }
        }}
      >
        ×
      </button>
    </div>
  );
}

function ProductsMega({ onNavigate }) {
  const { categories, megaProducts, t } = useSite();
  const groups = categories
    .map((c) => ({ ...c, products: megaProducts.filter((p) => p.category?.slug === c.slug) }))
    .filter((g) => g.products.length);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="overline">{t('headerProductsTitle')}</span>
          <p className="text-[14px] text-muted">
            {megaProducts.length} product{megaProducts.length === 1 ? '' : 's'} across {groups.length} categor{groups.length === 1 ? 'y' : 'ies'}
          </p>
        </div>
        <ButtonLink to="/products" size="sm" onClick={onNavigate}>
          {t('viewAll')} →
        </ButtonLink>
      </div>
      {groups.length ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map((g) => (
            <div key={g.slug}>
              <Link to={`/categories/${g.slug}`} onClick={onNavigate} className="mb-1.5 block text-[13px] font-bold hover:underline">
                {g.icon && <span aria-hidden="true">{g.icon} </span>}
                {g.name}
              </Link>
              <ul>
                {g.products.map((p) => (
                  <li key={p.slug}>
                    <Link to={`/products/${p.slug}`} onClick={onNavigate} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-sage">
                      <span>{p.name}</span>
                      {p.maturity && p.maturity !== 'live' && <Maturity maturity={p.maturity} className="!text-[10px]" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-muted">{t('headerProductsEmpty')}</p>
      )}
    </div>
  );
}

function SolutionsMega({ onNavigate }) {
  const { solutions, t } = useSite();
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <span className="overline">{t('headerSolutionsTitle')}</span>
        <ButtonLink to="/solutions" size="sm" onClick={onNavigate}>
          {t('headerAllSolutions')} →
        </ButtonLink>
      </div>
      {solutions.length ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {solutions.map((s) => (
            <Link key={s.slug} to={`/solutions/${s.slug}`} onClick={onNavigate} className="flex gap-3 rounded-xl p-3 hover:bg-sage">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint-soft text-on-mint" aria-hidden="true">
                {s.icon || '◇'}
              </span>
              <span>
                <b className="block text-[14px]">{s.name}</b>
                {s.summary && <span className="line-clamp-2 text-[12px] text-muted">{s.summary}</span>}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-muted">{t('headerSolutionsEmpty')}</p>
      )}
    </div>
  );
}

function ChildrenMega({ item, onNavigate }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {item.children.map((c) => (
        <SmartLink key={c.url + c.label} to={c.url} onClick={onNavigate} className="block rounded-xl p-3 hover:bg-sage">
          <b className="block text-[14px]">{c.label}</b>
          {c.description && <span className="text-[12px] text-muted">{c.description}</span>}
        </SmartLink>
      ))}
    </div>
  );
}

const hasPanel = (item) => (item.mega && item.mega !== 'none') || item.children?.length > 0;

export default function Header() {
  const { header, headerCta, headerContact, settings, siteName, dark, toggleDark: toggleTheme, t } = useSite();
  const [openIdx, setOpenIdx] = useState(-1);
  const [mobile, setMobile] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const ref = useRef(null);

  // Close menus on navigation.
  useEffect(() => {
    setOpenIdx(-1);
    setMobile(false);
  }, [location.pathname, location.search]);

  // Escape + outside click close the mega menu; Ctrl/Cmd+K opens search.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpenIdx(-1);
        setMobile(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpenIdx(-1);
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, []);

  const close = () => {
    setOpenIdx(-1);
    setMobile(false);
  };
  const openItem = header[openIdx];

  return (
    <>
      <Announcement />
      <header ref={ref} className="site-header sticky top-0 z-40 w-full border-b border-white bg-header-bg text-header-text shadow-[0_5px_25px_#303c3010]">
        <div className="wrap flex items-center gap-4 py-3">
          <Link to="/" className="flex shrink-0 items-center" aria-label={`${siteName} home`}>
            <img src={settings.logo || '/logo.svg'} alt={siteName} className="site-logo h-auto w-[96px] md:w-[116px]" width="116" height="35" />
          </Link>

          <nav aria-label="Main" className="hidden flex-1 items-center gap-0.5 lg:flex">
            {header.map((item, i) =>
              hasPanel(item) ? (
                <button
                  key={item.label}
                  type="button"
                  className={cx('rounded-full px-3 py-2 text-[13px] hover:bg-sage', openIdx === i && 'bg-sage')}
                  aria-expanded={openIdx === i}
                  aria-controls="mega-panel"
                  onClick={() => setOpenIdx(openIdx === i ? -1 : i)}
                >
                  {item.label} <span aria-hidden="true">⌄</span>
                </button>
              ) : (
                <NavLink
                  key={item.label}
                  to={item.url || '/'}
                  className={({ isActive }) => cx('rounded-full px-3 py-2 text-[13px] hover:bg-sage', isActive && 'bg-sage font-semibold')}
                >
                  {item.label}
                </NavLink>
              ),
            )}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" className="btn btn-secondary btn-sm !px-3" onClick={() => setSearchOpen(true)} aria-label="Search (Ctrl+K)">
              ⌕<span className="hidden xl:inline"> {t('search')}</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm !px-3" onClick={toggleTheme} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} aria-pressed={dark}>
              {dark ? '☀' : '☾'}
            </button>
            {headerContact && (
              <ButtonLink to={headerContact.url} variant="ghost" size="sm" className="hidden md:inline-flex">
                {headerContact.label}
              </ButtonLink>
            )}
            {headerCta?.label && (
              <ButtonLink to={headerCta.url || '/contact'} size="sm" className="hidden sm:inline-flex">
                {headerCta.label}
              </ButtonLink>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm !px-3 lg:hidden"
              aria-expanded={mobile}
              aria-controls="mobile-nav"
              aria-label="Menu"
              onClick={() => setMobile((m) => !m)}
            >
              {mobile ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {openItem && hasPanel(openItem) && (
          <div id="mega-panel" className="site-mega absolute inset-x-0 top-full border-b border-white bg-header-bg text-header-text shadow-[0_20px_60px_#20252220]">
            <div className="wrap max-h-[72vh] overflow-auto py-6">
              {openItem.mega === 'products' ? (
                <ProductsMega onNavigate={close} />
              ) : openItem.mega === 'solutions' ? (
                <SolutionsMega onNavigate={close} />
              ) : (
                <ChildrenMega item={openItem} onNavigate={close} />
              )}
            </div>
          </div>
        )}

        {mobile && (
          <nav id="mobile-nav" aria-label="Mobile" className="site-mega border-t border-line bg-header-bg text-header-text lg:hidden">
            <ul className="wrap max-h-[75vh] overflow-auto py-3">
              {header.map((item) => (
                <li key={item.label} className="border-b border-line last:border-0">
                  <SmartLink to={item.url || (item.mega === 'products' ? '/products' : item.mega === 'solutions' ? '/solutions' : '/')} className="block py-3 font-semibold" onClick={close}>
                    {item.label}
                  </SmartLink>
                  {item.children?.length > 0 && (
                    <ul className="pb-2 pl-3">
                      {item.children.map((c) => (
                        <li key={c.label}>
                          <SmartLink to={c.url} className="block py-1.5 text-[14px] text-muted" onClick={close}>
                            {c.label}
                          </SmartLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
              <li className="flex flex-wrap gap-2 pt-3">
                {headerContact && (
                  <ButtonLink to={headerContact.url} variant="secondary" size="sm">
                    {headerContact.label}
                  </ButtonLink>
                )}
                {headerCta?.label && (
                  <ButtonLink to={headerCta.url || '/contact'} size="sm">
                    {headerCta.label}
                  </ButtonLink>
                )}
              </li>
            </ul>
          </nav>
        )}
      </header>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
