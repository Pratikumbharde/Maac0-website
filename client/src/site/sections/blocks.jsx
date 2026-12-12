import { Link } from 'react-router';
import { ButtonLink, Img, cx } from '@/components/ui';
import { useSite } from '../context';
import { LogoTile } from '../components/common';

/* Presentational blocks shared by sections and pages (kept free of the section registry to avoid import cycles). */

const KIND = { native: 'Native', partner: 'Partner', api: 'API-based', planned: 'Planned' };
export function IntegrationCard({ it }) {
  return (
    <Link to={`/integrations/${it.slug}`} className="card card-link flex h-full flex-col gap-2 p-5">
      <div className="flex items-start justify-between gap-2">
        <LogoTile src={it.logo} name={it.name} size={40} />
        <span className="rounded-full bg-sage px-2.5 py-0.5 text-[11px] font-semibold">{KIND[it.kind] || it.kind}</span>
      </div>
      <h3 className="mt-1 text-[17px] font-semibold">{it.name}</h3>
      {it.summary && <p className="line-clamp-3 text-[13px] text-muted">{it.summary}</p>}
      <span className="mt-auto pt-2 text-[12px] text-muted">
        {it.category ? `${it.category} · ` : ''}
        {it.availability === 'available' ? 'Available' : it.availability === 'beta' ? 'Beta' : 'Planned'}
      </span>
    </Link>
  );
}

export function PlanCard({ plan }) {
  const { t } = useSite();
  return (
    <div className={cx('card flex h-full flex-col p-6', plan.highlighted && 'border-2 !border-lime-strong')}>
      {plan.highlighted && <span className="mb-2 self-start rounded-full bg-lime px-2.5 py-0.5 text-[11px] font-semibold text-on-lime">Recommended</span>}
      <h3 className="text-[20px] font-semibold">{plan.name}</h3>
      <div className="my-4 text-[38px] font-[500] tracking-[-0.03em]">
        {plan.price || 'Contact sales'}
        {plan.period && <small className="ml-1 text-[13px] tracking-normal text-muted">{plan.period}</small>}
      </div>
      {plan.description && <p className="text-[14px] text-muted">{plan.description}</p>}
      {plan.features?.length > 0 && (
        <ul className="my-4 grid gap-1">
          {plan.features.map((f, i) => (
            <li key={i} className="flex gap-2 border-b border-line py-2 text-[14px]">
              <span className="text-moss" aria-hidden="true">
                ✓
              </span>
              {f}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-2">
        <ButtonLink to={plan.cta?.url || '/contact?type=sales'} variant={plan.highlighted ? 'primary' : 'secondary'}>
          {plan.cta?.label || t('talkToSales')}
        </ButtonLink>
      </div>
    </div>
  );
}

export function TestimonialsGrid({ items = [] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {items.map((t) => (
        <figure key={t._id || t.quote} className="card m-0 flex flex-col gap-4 p-6">
          <blockquote className="m-0 text-[16px] leading-relaxed">“{t.quote}”</blockquote>
          <figcaption className="mt-auto flex items-center gap-3">
            {t.avatar ? <Img src={t.avatar} alt="" className="h-10 w-10 rounded-full object-cover" /> : <LogoTile name={t.author} size={40} />}
            <span className="text-[13px]">
              <b className="block">{t.author}</b>
              <span className="text-muted">{[t.role, t.company].filter(Boolean).join(', ')}</span>
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function CtaBand({ eyebrow, heading, body, primary, secondary }) {
  return (
    <section className="cta-band light-band my-10 rounded-[28px] px-6 py-12 text-center md:px-12 md:py-16" style={{ background: 'linear-gradient(120deg,#d6e9dc,#e8f3ce)' }}>
      {eyebrow && <span className="overline mb-2 block">{eyebrow}</span>}
      <h2 className="mx-auto max-w-3xl text-[clamp(28px,3.6vw,50px)] font-[500] leading-[1.08] tracking-[-0.045em]">{heading}</h2>
      {body && <p className="mx-auto mt-3 max-w-2xl">{body}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        {primary?.label && <ButtonLink to={primary.url}>{primary.label}</ButtonLink>}
        {secondary?.label && (
          <ButtonLink to={secondary.url} variant="dark">
            {secondary.label}
          </ButtonLink>
        )}
      </div>
    </section>
  );
}
