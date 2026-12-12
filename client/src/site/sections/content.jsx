import { ButtonLink, Img, SmartLink, cx } from '@/components/ui';
import { useSite } from '../context';
import { Paragraphs } from '../components/Markdown';
import LeadForm from '../components/LeadForm';
import { Reveal, Section } from '../components/common';
import { EmptyNote, H, ImageSlot, mbImg, usePreview } from './shared';

/* Content & media sections of the website builder. Text is always rendered as React text (never HTML). */

export function ImageSection({ data: d }) {
  const preview = usePreview();
  const width = d.width || 'contained';
  const outer = { contained: 'mx-auto max-w-4xl', wide: '', full: '-mx-4 min-[741px]:-mx-7' }[width] || '';
  if (!d.image && !preview) return null;
  const img = d.image ? (
    <Img src={d.image} alt={d.alt || ''} sizes="100vw" className={cx('block h-auto w-full object-cover', width === 'full' ? '' : 'rounded-3xl border border-white shadow-[var(--shadow-float)]')} {...mbImg(['image'])} />
  ) : (
    <ImageSlot path={['image']} className="aspect-[16/7] rounded-3xl" />
  );
  return (
    <Section>
      {d.heading && <h2 className="sec-title mb-5 text-[clamp(26px,3vw,40px)] font-[500] tracking-[-0.04em]">{d.heading}</h2>}
      <figure className={cx('m-0', outer)}>
        <div className="sec-media">{d.link && d.image ? <SmartLink to={d.link} className="block">{img}</SmartLink> : img}</div>
        {d.caption && <figcaption className="mt-2.5 text-center text-[12px] text-muted">{d.caption}</figcaption>}
      </figure>
    </Section>
  );
}

export function BannerSection({ data: d }) {
  const preview = usePreview();
  const overlay = d.overlay || 'dark';
  const height = { medium: 'min-h-[340px] md:min-h-[400px]', tall: 'min-h-[440px] md:min-h-[560px]', full: 'min-h-[78vh]' }[d.height || 'medium'];
  if (!d.heading && !d.body && !d.image && !preview) return null;
  const light = overlay === 'light';
  const plain = !d.image;
  return (
    <Section>
      <div className={cx('relative grid overflow-hidden rounded-[28px]', height, plain ? 'deep-band' : light ? 'light-band' : 'text-white')}>
        {d.image ? (
          <Img src={d.image} alt={d.imageAlt || ''} sizes="100vw" className="absolute inset-0 h-full w-full object-cover" {...mbImg(['image'])} />
        ) : (
          preview && <ImageSlot path={['image']} className="absolute right-3 top-3 z-[2] !min-h-0 px-4 py-2" label="Click to add a background image" />
        )}
        {d.image && overlay !== 'none' && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: light ? 'linear-gradient(90deg,#ffffffe6,#ffffff99 55%,#ffffff33)' : 'linear-gradient(90deg,#0b1712e6,#0b171299 55%,#0b171233)' }} />
        )}
        <div className="relative z-[1] flex max-w-2xl flex-col justify-center gap-3 self-center p-7 md:p-12">
          {d.eyebrow && <span className={cx('overline', !light && !plain && '!text-[#c8f575]')}>{d.eyebrow}</span>}
          {d.heading && <h2 className={cx('text-[clamp(30px,4vw,56px)] font-[550] leading-[1.05] tracking-[-0.045em]', !light && 'text-white')}>{d.heading}</h2>}
          {d.body && <p className={cx('text-[17px]', light ? 'text-[#405448]' : 'text-[#d9e7de]')}>{d.body}</p>}
          {(d.primaryCta?.label || d.secondaryCta?.label) && (
            <div className="mt-3 flex flex-wrap gap-2.5">
              {d.primaryCta?.label && <ButtonLink to={d.primaryCta.url}>{d.primaryCta.label}</ButtonLink>}
              {d.secondaryCta?.label && (
                <ButtonLink to={d.secondaryCta.url} variant="secondary" className={light ? '' : '!border-[#ffffff40] !bg-transparent !text-white'}>
                  {d.secondaryCta.label}
                </ButtonLink>
              )}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

const COLS = { 1: 'grid gap-4', 2: 'grid gap-4 sm:grid-cols-2', 3: 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3', 4: 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4' };

export function CardsSection({ data: d }) {
  const preview = usePreview();
  const items = d.items || [];
  if (!items.length) return preview ? <Section><H d={d} /><EmptyNote>No cards yet — add cards in “Edit details”.</EmptyNote></Section> : null;
  const cols = COLS[Math.min(4, Math.max(1, Number(d.columns) || 3))];
  return (
    <Section>
      <H d={d} />
      <div className={cols}>
        {items.map((it, i) => (
          <Reveal key={i} delay={Math.min(i, 6) * 0.04} className="card flex h-full flex-col overflow-hidden">
            {it.image ? (
              <Img src={it.image} alt={it.imageAlt || ''} className="aspect-[16/9] w-full border-b border-line object-cover" sizes="(max-width: 640px) 100vw, 33vw" {...mbImg(['items', i, 'image'])} />
            ) : (
              preview && !it.icon && <ImageSlot path={['items', i, 'image']} className="aspect-[16/9] rounded-none border-0 border-b" />
            )}
            <div className="flex flex-1 flex-col gap-1.5 p-6">
              {it.icon && (
                <span className="mb-2 grid h-11 w-11 place-items-center rounded-full bg-mint-soft text-[20px] text-on-mint" aria-hidden="true">
                  {it.icon}
                </span>
              )}
              <h3 className="text-[19px] font-semibold">{it.title}</h3>
              <Paragraphs text={it.description} className="text-[14px] text-muted" />
              {it.link?.url && (
                <SmartLink to={it.link.url} className="mt-auto inline-flex items-center gap-1 pt-3 text-[13px] font-semibold text-link hover:underline">
                  <span>{it.link.label || 'Learn more'}</span>
                  <span aria-hidden="true">→</span>
                </SmartLink>
              )}
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

export function TableSection({ data: d }) {
  const preview = usePreview();
  const cols = d.columns || [];
  const rows = (d.rows || []).filter((r) => Array.isArray(r));
  if (!rows.length && !cols.length) return preview ? <Section><H d={d} /><EmptyNote>This table is empty — add columns and rows in “Edit details”.</EmptyNote></Section> : null;
  const n = Math.max(cols.length, ...rows.map((r) => r.length));
  return (
    <Section>
      <H d={d} />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
          {cols.length > 0 && (
            <thead>
              <tr className="border-b border-line bg-sage">
                {Array.from({ length: n }, (_, c) => (
                  <th key={c} scope="col" className="px-5 py-3 font-semibold">
                    {cols[c] || ''}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className="border-b border-line last:border-0">
                {Array.from({ length: n }, (_, c) => (c === 0 ? (
                  <th key={c} scope="row" className="px-5 py-3 font-semibold">{r[c] || ''}</th>
                ) : (
                  <td key={c} className="px-5 py-3 text-muted">{r[c] || ''}</td>
                )))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export function QuoteSection({ data: d }) {
  const preview = usePreview();
  if (!d.quote) return preview ? <Section><EmptyNote>Add the quote text in “Edit details”.</EmptyNote></Section> : null;
  return (
    <Section>
      <figure className="mx-auto m-0 max-w-4xl text-center">
        <span aria-hidden="true" className="block text-[64px] leading-none text-moss">“</span>
        <blockquote className="m-0 text-[clamp(22px,2.6vw,34px)] font-[450] leading-[1.3] tracking-[-0.02em]">
          <p>{d.quote}</p>
        </blockquote>
        {(d.author || d.role || d.image || preview) && (
          <figcaption className="mt-6 flex items-center justify-center gap-3 text-left">
            {d.image ? (
              <Img src={d.image} alt="" className="h-12 w-12 rounded-full object-cover" {...mbImg(['image'])} />
            ) : (
              <ImageSlot path={['image']} className="!h-12 !min-h-0 !w-12 rounded-full !p-0 text-[0px]" label="Add photo" />
            )}
            <span className="text-[14px]">
              {d.author && <b className="block">{d.author}</b>}
              {d.role && <span className="text-muted">{d.role}</span>}
            </span>
          </figcaption>
        )}
      </figure>
    </Section>
  );
}

export function LogosSection({ data: d }) {
  const preview = usePreview();
  const items = (d.items || []).filter((it) => it.image || preview);
  if (!items.length) return preview ? <Section><H d={d} /><EmptyNote>No logos yet — add logos in “Edit details”.</EmptyNote></Section> : null;
  return (
    <Section>
      <H d={d} />
      <ul className="grid grid-cols-2 items-center gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((it, i) => {
          const img = it.image ? (
            <Img src={it.image} alt={it.alt || ''} className="mx-auto h-12 w-auto max-w-full object-contain opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0 dark:brightness-0 dark:invert" sizes="200px" {...mbImg(['items', i, 'image'])} />
          ) : (
            <ImageSlot path={['items', i, 'image']} className="!min-h-[64px] text-[11px]" label="Add logo" />
          );
          return (
            <li key={i} className="card grid min-h-[92px] place-items-center p-4">
              {it.url && it.image ? <SmartLink to={it.url} aria-label={it.alt || 'Logo'}>{img}</SmartLink> : img}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function LeadFormSection({ data: d }) {
  const { fill } = useSite();
  return (
    <Section>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <span className="overline">{fill(d.eyebrow || 'Get in touch')}</span>
          <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[500] leading-[1.1] tracking-[-0.045em]">{fill(d.heading || 'Tell us what you need')}</h2>
          {d.intro && <p className="text-muted">{fill(d.intro)}</p>}
        </div>
        <LeadForm defaultType={d.enquiryType || 'general'} productId={d.product || undefined} compact />
      </div>
    </Section>
  );
}

export function SpacerSection({ data: d }) {
  const h = { small: 'h-6', medium: 'h-12', large: 'h-24' }[d.size || 'medium'];
  return (
    <div className={cx('flex items-center', h)} aria-hidden="true">
      {d.divider && <hr className="w-full border-0 border-t border-line" />}
    </div>
  );
}
