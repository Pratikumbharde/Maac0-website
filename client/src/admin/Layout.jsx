import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router';
import { api } from '@/lib/api';
import { Button, LoadingBlock, cx } from '@/components/ui';
import { FormFields } from './fields';
import { Modal } from './ui';
import { useAuth, useToast } from './providers';
import { PORTAL_HOME, isProductOwner, useReviewCount } from './portal/shared';

export const NAV = [
  {
    group: 'Website',
    items: [
      { to: 'pages', label: 'Pages', icon: '▢', perm: 'pages:read' },
      { to: 'navigation', label: 'Menus', icon: '☷', perm: 'navigation:read' },
      { to: 'media', label: 'Pictures & files', icon: '▣', perm: 'media:read' },
      { to: 'theme', label: 'Colours & fonts', icon: '◐', perm: 'settings:read' },
      { to: 'settings', label: 'Settings', icon: '⚙', perm: 'settings:read' },
    ],
  },
  { group: 'Overview', items: [{ to: 'dashboard', label: 'Dashboard', icon: '⌂', perm: 'dashboard:read' }] },
  {
    group: 'Products',
    items: [
      { to: 'products', label: 'Products', icon: '▦', perm: 'products:read' },
      { to: 'reviews', label: 'Waiting for review', icon: '✓', perm: 'products:read', badge: 'reviews' },
      // Developers connect their own Claude to fill in a product (needs access to team members: it invites people).
      { to: 'projects', label: 'Projects', icon: '◈', perm: 'users:read' },
      { to: 'categories', label: 'Categories', icon: '◇', perm: 'categories:read' },
      { to: 'product-sections', label: 'Page sections', icon: '☰', perm: 'sections:read' },
      { to: 'demos', label: 'Demos', icon: '▶', perm: 'demos:read' },
      { to: 'pricing', label: 'Pricing', icon: '₹', perm: 'pricing:read' },
      { to: 'integrations', label: 'Integrations', icon: '⇄', perm: 'integrations:read' },
    ],
  },
  {
    group: 'Content',
    items: [
      { to: 'solutions', label: 'Solutions', icon: '◎', perm: 'solutions:read' },
      { to: 'testimonials', label: 'Testimonials', icon: '❝', perm: 'testimonials:read' },
      { to: 'case-studies', label: 'Case studies', icon: '▤', perm: 'caseStudies:read' },
      { to: 'blog', label: 'Resources & blog', icon: '✎', perm: 'blog:read' },
    ],
  },
  {
    group: 'Customers & Google',
    items: [
      { to: 'leads', label: 'Enquiries', icon: '♙', perm: 'leads:read' },
      { to: 'seo', label: 'Google & sharing', icon: '⌕', perm: 'seo:read' },
    ],
  },
  {
    group: 'Team',
    items: [
      { to: 'users', label: 'Team members', icon: '⚇', perm: 'users:read' },
      { to: 'audit', label: 'Activity history', icon: '⧗', perm: 'audit:read' },
    ],
  },
];

/* ---------- Sidebar order: each person can move groups and links up/down (saved in this browser) ---------- */
const orderKey = (user) => `admin-menu-order:${user?._id || user?.id || user?.email || 'me'}`;
function loadOrder(user) {
  try {
    const v = JSON.parse(localStorage.getItem(orderKey(user)) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}
/** NAV in the saved order. Groups or links added in a later version are kept, in their original place. */
function sortNav(order) {
  const rank = (list, key) => {
    const i = (list || []).indexOf(key);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const byOriginal = (arr, getKey, list) => arr.map((x, i) => ({ x, i, r: rank(list, getKey(x)) })).sort((a, b) => (a.r === b.r ? a.i - b.i : a.r - b.r)).map((o) => o.x);
  return byOriginal(NAV, (g) => g.group, order?.groups).map((g) => ({ ...g, items: byOriginal(g.items, (i) => i.to, order?.items?.[g.group]) }));
}
/** Swap `key` with the next visible neighbour in `dir` (-1 up, +1 down). */
function moveKey(all, visible, key, dir) {
  const v = visible.indexOf(key);
  const other = visible[v + dir];
  if (v === -1 || other === undefined) return all;
  const next = [...all];
  const a = next.indexOf(key);
  const b = next.indexOf(other);
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

function MoveArrows({ label, canUp, canDown, onMove, className }) {
  const btn = 'grid h-5 w-5 place-items-center rounded-full text-[10px] leading-none text-muted hover:bg-white hover:text-ink disabled:opacity-25 disabled:hover:bg-transparent dark:hover:bg-surface';
  return (
    <span className={cx('flex shrink-0 items-center gap-0.5 transition-opacity', className)}>
      <button type="button" className={btn} disabled={!canUp} onClick={() => onMove(-1)} aria-label={`Move ${label} up`} title="Move up">
        ▲
      </button>
      <button type="button" className={btn} disabled={!canDown} onClick={() => onMove(1)} aria-label={`Move ${label} down`} title="Move down">
        ▼
      </button>
    </span>
  );
}

/** First route the user is allowed to see (used for /admin index). */
export function firstAllowed(can) {
  if (can('dashboard:read')) return 'dashboard';
  for (const g of NAV) for (const i of g.items) if (can(i.perm)) return i.to;
  return 'dashboard';
}

function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  } catch {
    /* storage unavailable */
  }
}

export function Logo({ className }) {
  return <img src="/logo.svg" alt="MAAC0" className={cx('h-auto w-[92px] dark:invert', className)} />;
}

export default function AdminLayout() {
  const { user, loading, can, logout, role } = useAuth();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const menuRef = useRef(null);
  const reviewCount = useReviewCount();

  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => !menuRef.current?.contains(e.target) && setMenu(false);
    const esc = (e) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [menu]);

  // Sidebar order for this person (null = standard order).
  const [order, setOrder] = useState(null);
  useEffect(() => setOrder(user ? loadOrder(user) : null), [user]);
  const saveOrder = (next) => {
    setOrder(next);
    try {
      if (next) localStorage.setItem(orderKey(user), JSON.stringify(next));
      else localStorage.removeItem(orderKey(user));
    } catch {
      /* storage unavailable: the order still applies until the page is reloaded */
    }
  };
  const nav = sortNav(order);
  const groupsShown = nav.filter((g) => g.items.some((i) => can(i.perm)));
  const moveGroup = (group, dir) => {
    const all = nav.map((g) => g.group);
    saveOrder({ ...order, groups: moveKey(all, groupsShown.map((g) => g.group), group, dir) });
  };
  const moveItem = (group, visible, to, dir) => {
    const all = nav.find((g) => g.group === group).items.map((i) => i.to);
    saveOrder({ ...order, items: { ...order?.items, [group]: moveKey(all, visible, to, dir) } });
  };
  const resetOrder = () => saveOrder(null);
  // Arrows show when pointing at a row or using the keyboard; always on touch screens.
  const arrowsCls = (hover) => cx('opacity-0 focus-within:opacity-100 [@media(hover:none)]:opacity-100', hover);

  if (loading) return <LoadingBlock className="min-h-screen" label="Checking that you are signed in…" />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  // People from a product team only use their product portal.
  if (isProductOwner(user)) return <Navigate to={PORTAL_HOME} replace />;

  const sidebar = (
    <nav aria-label="Admin" className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <div className="mb-3 flex items-center justify-between rounded-2xl border border-white bg-white/80 px-3 py-3 dark:border-line dark:bg-surface">
        <Link to="/admin/dashboard" aria-label="Admin home page">
          <Logo />
          <span className="mt-0.5 block text-[10px] text-muted">Website admin</span>
        </Link>
        <button className="grid h-9 w-9 place-items-center rounded-full hover:bg-sage lg:hidden" aria-label="Close menu" onClick={() => setDrawer(false)}>
          ×
        </button>
      </div>
      {nav.map((g) => {
        const items = g.items.filter((i) => can(i.perm));
        if (!items.length) return null;
        const visibleGroups = groupsShown.map((x) => x.group);
        const vg = visibleGroups.indexOf(g.group);
        return (
          <div key={g.group} className="mb-2">
            <div className="group/h flex items-center justify-between pr-1">
              <p className="overline px-3 pt-2 pb-1">{g.group}</p>
              <MoveArrows label={`the ${g.group} group`} canUp={vg > 0} canDown={vg < visibleGroups.length - 1} onMove={(d) => moveGroup(g.group, d)} className={arrowsCls('group-hover/h:opacity-100')} />
            </div>
            <ul className="grid gap-0.5">
              {items.map((i, ii) => (
                <li key={i.to} className="group/i relative">
                  <NavLink
                    to={`/admin/${i.to}`}
                    className={({ isActive }) =>
                      cx('flex items-center gap-3 rounded-full py-2 pr-14 pl-3 text-sm transition-colors', isActive ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage')
                    }
                  >
                    <span aria-hidden="true" className="w-5 text-center opacity-80">
                      {i.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{i.label}</span>
                    {i.badge === 'reviews' && reviewCount > 0 && (
                      <span className="rounded-full bg-[#dbe9f7] px-2 text-[11px] font-bold text-[#1f3b57]" aria-label={`${reviewCount} waiting`}>
                        {reviewCount}
                      </span>
                    )}
                  </NavLink>
                  <MoveArrows label={i.label} canUp={ii > 0} canDown={ii < items.length - 1} onMove={(d) => moveItem(g.group, items.map((x) => x.to), i.to, d)} className={cx('absolute top-1/2 right-2 -translate-y-1/2', arrowsCls('group-hover/i:opacity-100'))} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {order && (
        <button type="button" onClick={resetOrder} className="mx-3 mt-1 self-start text-xs text-muted underline hover:text-ink">
          Reset menu order
        </button>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-lime focus:px-4 focus:py-2">
        Skip to main content
      </a>
      <aside className="sticky top-0 hidden h-screen border-r border-white/70 bg-white/40 backdrop-blur lg:block dark:border-line dark:bg-[#16231c]/80">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-[80] bg-[#20252266] lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <aside className="h-full w-[280px] max-w-[85vw] bg-[#f1f4ef] shadow-2xl dark:bg-[#16231c]">{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-white/70 bg-white/80 px-4 py-2.5 backdrop-blur sm:px-6 dark:border-line dark:bg-[#1b2821]/90">
          <button className="btn btn-secondary btn-sm lg:hidden" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
            ☰
          </button>
          <span className="lg:hidden">
            <Logo className="w-[70px]" />
          </span>
          <div className="ml-auto flex items-center gap-2">
            <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
              Open website ↗
            </a>
            <button className="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface" aria-label="Switch between light and dark admin" onClick={toggleTheme}>
              ☾
            </button>
            <div className="relative" ref={menuRef}>
              <button className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-sm" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                <span className="grid h-7 w-7 place-items-center rounded-full bg-lime text-xs font-bold text-on-lime">
                  {user.name
                    ?.split(' ')
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{user.name}</span>
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-xl">
                  <div className="border-b border-line px-3 pt-1 pb-2">
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                    <p className="mt-1 text-xs">
                      Access level: <strong>{user.role?.name || role || '—'}</strong>
                    </p>
                  </div>
                  <button
                    role="menuitem"
                    className="mt-1 w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-sage"
                    onClick={() => {
                      setMenu(false);
                      setPwOpen(true);
                    }}
                  >
                    Change password
                  </button>
                  <button role="menuitem" className="w-full rounded-xl px-3 py-2 text-left text-sm text-[#b42318] hover:bg-sage" onClick={logout}>
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main id="admin-main" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
      </div>
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  );
}

const PW_FIELDS = [
  { name: 'currentPassword', label: 'Current password', type: 'password', full: true, autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', type: 'password', full: true, hint: 'At least 10 characters.' },
  { name: 'confirm', label: 'Type the new password again', type: 'password', full: true },
];

export function ChangePassword({ onClose }) {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword.length < 10) return setErrors({ newPassword: 'Use at least 10 characters' });
    if (form.newPassword !== form.confirm) return setErrors({ confirm: 'The two passwords are not the same' });
    setSaving(true);
    setErrors({});
    try {
      await api.post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success('Your password has been changed');
      onClose();
    } catch (err) {
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { currentPassword: err.message });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title="Change password" onClose={onClose} size="sm">
      <form onSubmit={submit} className="grid gap-4">
        <FormFields fields={PW_FIELDS} value={form} onChange={setForm} errors={errors} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save new password
          </Button>
        </div>
      </form>
    </Modal>
  );
}
