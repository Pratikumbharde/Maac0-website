import { Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Img, MaturityBadge, cx } from '@/components/ui';
import { useSite } from '../context';
import { DEFAULT_THEME, contrast } from '../theme';

/** Fade-up on scroll; disabled for reduced-motion users. */
export function Reveal({ children, className, delay = 0, as = 'div' }) {
  const reduce = useReducedMotion();
  const M = motion[as] || motion.div;
  if (reduce) {
    const T = as;
    return <T className={className}>{children}</T>;
  }
  return (
    <M
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.45, ease: 'easeOut', delay }}
    >
      {children}
    </M>
  );
}

export function PageHead({ overline, title, children, actions, className }) {
  return (
    <header className={cx('pb-6 pt-12 md:pt-14', className)}>
      {overline && <span className="overline">{overline}</span>}
      <h1 className="my-2 text-[clamp(34px,4.4vw,58px)] font-[520] leading-[1.06] tracking-[-0.045em]">{title}</h1>
      {children && <div className="max-w-3xl text-[17px] text-muted">{children}</div>}
      {actions && <div className="mt-5 flex flex-wrap gap-2.5">{actions}</div>}
    </header>
  );
}

export function SectionHead({ overline, title, intro, action, className }) {
  return (
    <div className={cx('mb-6 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end', className)}>
      <div className="max-w-3xl">
        {overline && <span className="overline">{overline}</span>}
        {title && <h2 className="my-2 text-[clamp(28px,3.4vw,48px)] font-[500] leading-[1.1] tracking-[-0.045em]">{title}</h2>}
        {intro && <p className="text-muted">{intro}</p>}
      </div>
      {action}
    </div>
  );
}

export function Section({ children, className, id, ...rest }) {
  return (
    <section id={id} className={cx('py-10 md:py-14', className)} {...rest}>
      {children}
    </section>
  );
}

export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="pt-6 text-[13px] text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">/</span>}
            {it.to && i < items.length - 1 ? (
              <Link to={it.to} className="hover:text-ink hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current={i === items.length - 1 ? 'page' : undefined} className="text-ink">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Logo image or a mint initial tile. */
export function LogoTile({ src, name = '', size = 45, className }) {
  if (src) return <Img src={src} alt="" className={cx('shrink-0 rounded-xl bg-white object-contain p-1', className)} style={{ width: size, height: size }} />;
  return (
    <span
      aria-hidden="true"
      className={cx('grid shrink-0 place-items-center rounded-full bg-mint-soft font-semibold text-on-mint', className)}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.replace(/^MAAC?0\s+/i, '').charAt(0).toUpperCase() || '◇'}
    </span>
  );
}

/** Product screenshot inside an iPad frame (from the V3 design). */
export function IpadFrame({ src, alt, caption, eager, className, imgProps }) {
  if (!src) return null;
  return (
    <figure className={cx('m-0 w-full min-w-0', className)}>
      <div className="ipad-frame">
        <Img src={src} alt={alt || ''} eager={eager} sizes="(max-width: 900px) 100vw, 50vw" {...imgProps} />
      </div>
      {caption && <figcaption className="mt-2.5 text-center text-[11px] text-muted">{caption}</figcaption>}
    </figure>
  );
}

export function Pagination({ page, pages, onPage }) {
  if (!pages || pages <= 1) return null;
  const nums = [];
  for (let p = Math.max(1, page - 2); p <= Math.min(pages, page + 2); p++) nums.push(p);
  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
      <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ← Previous
      </button>
      {nums.map((n) => (
        <button
          key={n}
          className={cx('btn btn-sm', n === page ? 'btn-dark' : 'btn-ghost')}
          aria-current={n === page ? 'page' : undefined}
          onClick={() => onPage(n)}
        >
          {n}
        </button>
      ))}
      <button className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next →
      </button>
    </nav>
  );
}

export function CardGridSkeleton({ count = 6, className = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' }) {
  return (
    <div className={className} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card space-y-3 p-6">
          <div className="h-11 w-11 animate-pulse rounded-full bg-[#00000010]" />
          <div className="h-5 w-2/3 animate-pulse rounded bg-[#00000010]" />
          <div className="h-4 w-full animate-pulse rounded bg-[#00000010]" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-[#00000010]" />
        </div>
      ))}
    </div>
  );
}

export function Pill({ active, children, ...rest }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cx(
        'rounded-full border px-4 py-2 text-[13px] transition-colors',
        active ? 'border-btn-dark-bg bg-btn-dark-bg text-btn-dark-text' : 'border-white bg-panel text-ink hover:bg-sage',
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

const MATURITY_LABEL = { live: 'maturityLive', beta: 'maturityBeta', coming_soon: 'maturityComingSoon' };

/** MaturityBadge using the CMS-editable labels. */
const MATURITY_TOKEN = { live: 'badgeLiveBg', beta: 'badgeBetaBg', coming_soon: 'badgeSoonBg' };

/** Badge colour from the theme builder — only when changed from the default, so the original palette stays. */
function badgeStyle(theme, dark, maturity) {
  const token = MATURITY_TOKEN[maturity];
  const mode = dark ? 'dark' : 'light';
  const bg = token && theme?.[mode]?.[token];
  if (!bg || bg === DEFAULT_THEME[mode][token]) return undefined;
  const color = (contrast(bg, '#17251c') || 0) >= (contrast(bg, '#ffffff') || 0) ? '#17251c' : '#ffffff';
  return { background: bg, color };
}

export function Maturity({ maturity, className }) {
  const { t, theme, dark } = useSite();
  const key = MATURITY_LABEL[maturity];
  return <MaturityBadge maturity={maturity} label={key ? t(key) : undefined} className={className} style={badgeStyle(theme, dark, maturity)} />;
}

export const Arrow = () => (
  <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lime text-on-lime">
    ↗
  </span>
);
