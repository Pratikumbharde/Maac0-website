import { Link } from 'react-router';
import { MATURITY, isInternal } from '@/lib/format';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

/** Button-styled link. Internal paths use the router; external open in a new tab. */
export function ButtonLink({ to, variant = 'primary', size, className, children, ...rest }) {
  const cls = cx('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className);
  if (!to) return null;
  if (isInternal(to) || to.startsWith('#')) {
    return (
      <Link to={to} className={cls} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={to} className={cls} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  );
}

export function Button({ variant = 'primary', size, className, type = 'button', loading, children, ...rest }) {
  return (
    <button type={type} className={cx('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className)} disabled={loading || rest.disabled} {...rest}>
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

/** Smart anchor: router Link for internal URLs, new-tab anchor for external ones. */
export function SmartLink({ to, children, ...rest }) {
  if (!to) return <span {...rest}>{children}</span>;
  if (isInternal(to)) return <Link to={to} {...rest}>{children}</Link>;
  return (
    <a href={to} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  );
}

/** `label` optionally overrides the default wording (e.g. CMS-edited labels on the public site). */
export function MaturityBadge({ maturity, label, className, style }) {
  const m = MATURITY[maturity];
  if (!m) return null;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold', m.className, className)} style={style}>
      <span aria-hidden="true">●</span>
      <span>{label || m.label}</span>
    </span>
  );
}

export function Badge({ children, className }) {
  return <span className={cx('inline-flex items-center rounded-full bg-sage px-2.5 py-0.5 text-[11px] font-semibold text-ink', className)}>{children}</span>;
}

export function Spinner({ small, label = 'Loading' }) {
  return (
    <span role="status" aria-label={label} className={cx('inline-block animate-spin rounded-full border-2 border-current border-r-transparent', small ? 'h-3.5 w-3.5' : 'h-6 w-6')} />
  );
}

export function LoadingBlock({ label = 'Loading…', className }) {
  return (
    <div className={cx('flex min-h-[200px] items-center justify-center gap-3 text-muted', className)}>
      <Spinner /> <span>{label}</span>
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cx('animate-pulse rounded-xl bg-[#00000010]', className)} aria-hidden="true" />;
}

export function ErrorState({ error, onRetry, className }) {
  return (
    <div role="alert" className={cx('card flex flex-col items-start gap-3 p-6', className)}>
      <h3 className="text-lg font-semibold">Something went wrong</h3>
      <p className="text-muted">{error?.status === 404 ? 'We could not find what you were looking for.' : error?.message || 'Please try again.'}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', children, action, className }) {
  return (
    <div className={cx('card flex flex-col items-center gap-2 p-10 text-center', className)}>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-mint-soft text-xl text-on-mint" aria-hidden="true">
        ◇
      </span>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="max-w-md text-muted">{children}</p>}
      {action}
    </div>
  );
}

/**
 * Responsive, lazy image. When given a media URL produced by the server (`/uploads/x.webp`),
 * it also advertises the generated -480/-960/-1600 variants via srcset.
 */
export function Img({ src, alt = '', sizes = '(max-width: 768px) 100vw, 50vw', eager, className, ...rest }) {
  if (!src) return null;
  // Only originals get a srcset; a URL that is already a variant (x-480.webp) is used as-is.
  const m = /-\d{3,4}\.webp$/.test(src) ? null : /^((?:\/uploads\/|https:\/\/[^/]+\.blob\.vercel-storage\.com\/uploads\/).+)\.webp$/.exec(src);
  const srcSet = m ? [480, 960, 1600].map((w) => `${m[1]}-${w}.webp ${w}w`).join(', ') + `, ${src} 2400w` : undefined;
  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
      onError={srcSet ? (e) => { e.currentTarget.removeAttribute('srcset'); } : undefined}
      {...rest}
    />
  );
}

export function Field({ label, error, hint, children, className }) {
  return (
    <label className={cx('label', className)}>
      <span>{label}</span>
      {children}
      {hint && !error && <small className="font-normal text-muted">{hint}</small>}
      {error && (
        <small className="font-normal text-danger" role="alert">
          {error}
        </small>
      )}
    </label>
  );
}
