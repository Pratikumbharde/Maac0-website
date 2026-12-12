import { Link } from 'react-router';
import { ButtonLink, Img, cx } from '@/components/ui';
import { useSite } from '../context';
import Markdown, { Paragraphs } from '../components/Markdown';
import Gallery from '../components/Gallery';
import VideoPlayer from '../components/VideoPlayer';
import Faq from '../components/Faq';
import { IpadFrame, Reveal, Section, SectionHead, LogoTile, Arrow, Maturity } from '../components/common';

const H = ({ d, overline }) => <SectionHead overline={overline || d.eyebrow} title={d.heading} intro={d.intro} />;

export function HeroSection({ data: d, product }) {
  return (
    <section className="grid items-center gap-10 py-12 md:py-16 lg:grid-cols-[1fr_1.05fr]">
      <Reveal>
        {d.eyebrow && <span className="overline">{d.eyebrow}</span>}
        {product?.maturity && (
          <div className="mt-3">
            <Maturity maturity={product.maturity} />
          </div>
        )}
        <h1 className="my-4 text-[clamp(38px,4.6vw,68px)] font-[550] leading-[1.03] tracking-[-0.055em]">{d.heading || product?.name}</h1>
        {d.subheading && <p className="max-w-xl text-[18px] text-muted">{d.subheading}</p>}
        <div className="mt-6 flex flex-wrap gap-2.5">
          {d.primaryCta?.label && <ButtonLink to={d.primaryCta.url}>{d.primaryCta.label}</ButtonLink>}
          {d.secondaryCta?.label && (
            <ButtonLink to={d.secondaryCta.url} variant="secondary">
              {d.secondaryCta.label}
            </ButtonLink>
          )}
        </div>
      </Reveal>
      {d.image && (
        <Reveal delay={0.1}>
          <IpadFrame src={d.image} alt={d.imageAlt || `${product?.name || ''} screenshot`} eager />
        </Reveal>
      )}
    </section>
  );
}

function RichText({ data: d }) {
  return (
    <Section>
      <div className="mx-auto max-w-3xl">
        {d.heading && <h2 className="mb-4 text-[clamp(26px,3vw,40px)] font-[500] tracking-[-0.04em]">{d.heading}</h2>}
        <Markdown text={d.body} className="text-[16px]" />
      </div>
    </Section>
  );
}

function TextImage({ data: d }) {
  const right = d.imagePosition !== 'left';
  return (
    <Section>
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <Reveal className={cx(!right && 'lg:order-2')}>
          {d.eyebrow && <span className="overline">{d.eyebrow}</span>}
          {d.heading && <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[500] leading-[1.1] tracking-[-0.045em]">{d.heading}</h2>}
          <Markdown text={d.body} />
          {d.bullets?.length > 0 && (
            <ul className="mt-2 grid gap-1">
              {d.bullets.map((b, i) => (
                <li key={i} className="flex gap-2.5 border-b border-line py-2.5 text-[14px]">
                  <span className="text-moss" aria-hidden="true">
                    ✓
                  </span>
                  {b}
                </li>
              ))}
            </ul>
          )}
          {d.cta?.label && (
            <div className="mt-5">
              <ButtonLink to={d.cta.url}>{d.cta.label}</ButtonLink>
            </div>
          )}
        </Reveal>
        {d.image && (
          <Reveal delay={0.08} className={cx(!right && 'lg:order-1')}>
            <Img src={d.image} alt={d.imageAlt || ''} className="w-full rounded-3xl border border-white shadow-[var(--shadow-float)]" />
          </Reveal>
        )}
      </div>
    </Section>
  );
}

function FeaturesGrid({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <H d={d} overline={d.eyebrow || 'Capabilities'} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {d.items.map((it, i) => (
          <Reveal key={i} delay={Math.min(i, 6) * 0.04} className="card p-6">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-mint-soft text-[20px] text-on-mint" aria-hidden="true">
              {it.icon || '◇'}
            </span>
            <h3 className="mb-1.5 mt-4 text-[19px] font-semibold">{it.title}</h3>
            <Paragraphs text={it.description} className="text-[14px] text-muted" />
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function GallerySection({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <H d={d} overline="Screenshots" />
      <Gallery items={d.items} />
    </Section>
  );
}

function VideoSection({ data: d }) {
  if (!d.videoUrl) return null;
  return (
    <Section>
      <H d={d} overline="Video demonstration" />
      <div className="mx-auto max-w-5xl">
        <VideoPlayer url={d.videoUrl} poster={d.poster} caption={d.caption} transcript={d.transcript} title={d.heading} />
      </div>
    </Section>
  );
}

function InteractiveDemo({ data: d }) {
  const demo = d.demoDoc;
  if (!demo) return null;
  const firstImg = demo.poster || demo.steps?.find((s) => s.image)?.image;
  return (
    <Section>
      <div className="deep-band grid items-center gap-8 overflow-hidden rounded-[28px] p-6 md:grid-cols-2 md:p-10">
        <div>
          <span className="overline">Interactive demo</span>
          <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[600] leading-[1.08] tracking-[-0.045em] text-white">{d.heading || demo.title}</h2>
          <p>{d.intro || demo.summary}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink to={`/demo/${demo.slug}`}>
              {demo.type === 'video' ? '▶ Watch the demo' : demo.type === 'sandbox' ? 'Open demo environment' : 'Start guided tour'}
            </ButtonLink>
          </div>
          <p className="mt-3 text-[12px]">Demonstration content · sample data only</p>
        </div>
        {firstImg && (
          <Link to={`/demo/${demo.slug}`} className="block overflow-hidden rounded-2xl border border-[#ffffff25]" aria-label={`Open ${demo.title}`}>
            <Img src={firstImg} alt="" className="aspect-[16/10] w-full object-cover object-top" />
          </Link>
        )}
      </div>
    </Section>
  );
}

function Stats({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      {d.heading && <H d={d} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {d.items.map((it, i) => (
          <div key={i} className="card p-6">
            <b className="block text-[40px] font-[500] tracking-[-0.04em]">{it.value}</b>
            <span className="text-[14px] text-muted">{it.label}</span>
            {it.source && <small className="mt-2 block text-[11px] text-muted">Source: {it.source}</small>}
          </div>
        ))}
      </div>
    </Section>
  );
}

function Benefits({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <H d={d} overline="Benefits" />
      <div className="grid gap-4 md:grid-cols-2">
        {d.items.map((it, i) => (
          <Reveal key={i} delay={Math.min(i, 6) * 0.04} className="card flex gap-4 p-6">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime text-on-lime" aria-hidden="true">
              ✓
            </span>
            <div>
              <h3 className="mb-1 text-[18px] font-semibold">{it.title}</h3>
              <Paragraphs text={it.description} className="text-[14px] text-muted" />
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function Workflow({ data: d }) {
  if (!d.steps?.length) return null;
  return (
    <Section>
      <H d={d} overline="How it works" />
      <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {d.steps.map((s, i) => (
          <Reveal as="li" key={i} delay={Math.min(i, 6) * 0.05} className="card relative p-6">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#202522] text-[15px] font-semibold text-white" aria-hidden="true">
              {i + 1}
            </span>
            <h3 className="mb-1 mt-4 text-[17px] font-semibold">
              <span className="sr-only">Step {i + 1}: </span>
              {s.title}
            </h3>
            <Paragraphs text={s.description} className="text-[14px] text-muted" />
          </Reveal>
        ))}
      </ol>
    </Section>
  );
}

function Specs({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <H d={d} overline="Specifications" />
      <dl className="card divide-y divide-line">
        {d.items.map((it, i) => (
          <div key={i} className="grid gap-1 px-6 py-4 md:grid-cols-[260px_1fr] md:gap-6">
            <dt className="font-semibold">{it.label}</dt>
            <dd className="m-0 text-muted">{it.value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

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

function IntegrationsSection({ data: d, product }) {
  const list = product?.integrations?.filter((x) => x && x.slug) || [];
  if (!list.length) return null;
  return (
    <Section>
      <SectionHead overline="Integrations" title={d.heading || 'Works with your tools'} intro={d.intro} action={<ButtonLink to="/integrations" variant="secondary" size="sm">All integrations →</ButtonLink>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((it) => (
          <IntegrationCard key={it.slug} it={it} />
        ))}
      </div>
    </Section>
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

function PricingSection({ data: d, plans = [], product }) {
  return (
    <Section id="pricing">
      <SectionHead overline="Pricing" title={d.heading || 'Plans and pricing'} intro={d.intro} />
      {plans.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((p) => (
            <PlanCard key={p._id || p.name} plan={p} />
          ))}
        </div>
      ) : (
        <div className="card flex flex-col items-start gap-3 p-6">
          <p className="text-muted">Pricing{product ? ` for ${product.name}` : ''} is shared on request, based on your team size and requirements.</p>
          <ButtonLink to={`/contact?type=sales${product ? `&product=${product.slug}` : ''}`}>Contact sales</ButtonLink>
        </div>
      )}
    </Section>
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

function TestimonialsSection({ data: d, testimonials = [] }) {
  if (!testimonials.length) return null;
  return (
    <Section>
      <SectionHead overline="Customer voices" title={d.heading || 'What customers say'} />
      <TestimonialsGrid items={testimonials} />
    </Section>
  );
}

function FaqSection({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <SectionHead overline="Answers" title={d.heading || 'Frequently asked questions'} className="mx-auto max-w-[1000px]" />
      <Faq items={d.items} searchable />
    </Section>
  );
}

export function CtaBand({ heading, body, primary, secondary }) {
  return (
    <section className="light-band my-10 rounded-[28px] px-6 py-12 text-center md:px-12 md:py-16" style={{ background: 'linear-gradient(120deg,#d6e9dc,#e8f3ce)' }}>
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

function CtaSection({ data: d }) {
  if (!d.heading) return null;
  return <CtaBand heading={d.heading} body={d.body} primary={d.primaryCta} secondary={d.secondaryCta} />;
}

export const SECTION_COMPONENTS = {
  hero: HeroSection,
  richText: RichText,
  textImage: TextImage,
  featuresGrid: FeaturesGrid,
  gallery: GallerySection,
  video: VideoSection,
  interactiveDemo: InteractiveDemo,
  stats: Stats,
  benefits: Benefits,
  workflow: Workflow,
  specs: Specs,
  integrations: IntegrationsSection,
  pricing: PricingSection,
  testimonials: TestimonialsSection,
  faq: FaqSection,
  cta: CtaSection,
};

/** Renders CMS sections in order. `ctx` = { product, plans, testimonials } passed to each section. */
export default function SectionRenderer({ sections = [], ctx = {} }) {
  return (
    <>
      {sections
        .filter((s) => s && s.enabled !== false)
        .map((s) => {
          const C = SECTION_COMPONENTS[s.type];
          if (!C) return null;
          return <C key={s._id || `${s.type}-${s.order}`} data={s.data || {}} {...ctx} />;
        })}
    </>
  );
}

export { Arrow };
