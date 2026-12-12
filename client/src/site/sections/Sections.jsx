import { Link } from 'react-router';
import { ButtonLink, Img, cx } from '@/components/ui';
import { useSite } from '../context';
import Markdown, { Paragraphs } from '../components/Markdown';
import Gallery from '../components/Gallery';
import VideoPlayer from '../components/VideoPlayer';
import Faq from '../components/Faq';
import { IpadFrame, PageHead, Reveal, Section, Arrow, Maturity } from '../components/common';
import { CtaBand, IntegrationCard, PlanCard, TestimonialsGrid } from './blocks';
import { EditorContext, EmptyNote, Frame, H, ImageSlot, mbImg, useCached, usePreview, useEditor } from './shared';
import { BannerSection, CardsSection, ImageSection, LeadFormSection, LogosSection, QuoteSection, SpacerSection, TableSection } from './content';
import {
  CaseStudyGridSection, CategoryGridSection, DemoGridSection, EcosystemSection, IntegrationGridSection, ProductGridSection,
  ProductMarqueeSection, ResourceGridSection, ShowcaseSection, SolutionGridSection, TestimonialGridSection,
} from './catalog';
import { ModuleSection } from './modules';

export { CtaBand, IntegrationCard, PlanCard, TestimonialsGrid, EditorContext };

/* ---------- hero (variants: standard | home | simple) ---------- */

function Ctas({ d, home }) {
  if (!d.primaryCta?.label && !d.secondaryCta?.label) return null;
  return (
    <>
      {d.primaryCta?.label && (
        <ButtonLink to={d.primaryCta.url}>
          <span>{d.primaryCta.label}</span>
          {home && <span aria-hidden="true"> ↗</span>}
        </ButtonLink>
      )}
      {d.secondaryCta?.label && (
        <ButtonLink to={d.secondaryCta.url} variant="secondary">
          {d.secondaryCta.label}
        </ButtonLink>
      )}
    </>
  );
}

/** Large home-page hero: headline + highlight line, screenshot in the device frame. */
function HomeHero({ data: d }) {
  const { fill } = useSite();
  // Without its own image the hero shows the first featured product's screenshot (as the home page always did).
  const home = useCached(d.image ? null : '/public/home');
  const fallback = !d.image ? (home.data?.featuredProducts || []).find((p) => p.coverImage) : null;
  const image = d.image || fallback?.coverImage;
  return (
    <section className="grid items-center gap-10 py-12 md:py-20 lg:grid-cols-[1fr_1.05fr]">
      <Reveal>
        {d.eyebrow && <span className="overline">{fill(d.eyebrow)}</span>}
        <h1 className="my-5 max-w-[730px] text-[clamp(42px,4.8vw,72px)] font-[550] leading-[1.02] tracking-[-0.06em]">
          <span>{fill(d.heading || 'Discover our software ecosystem.')}</span>
          {d.highlight && <em className="block not-italic text-moss">{fill(d.highlight)}</em>}
        </h1>
        {d.subheading && <p className="mb-6 max-w-[520px] text-[18px] text-muted">{fill(d.subheading)}</p>}
        <div className="flex flex-wrap gap-2.5">
          <Ctas d={d} home />
        </div>
      </Reveal>
      {image ? (
        <Reveal delay={0.12} className="sec-media lg:-rotate-1 lg:transition-transform lg:hover:rotate-0">
          <IpadFrame
            src={image}
            alt={d.imageAlt || (fallback ? `${fallback.name} interface` : '')}
            caption={!d.image && fallback ? `${fallback.name} · product interface` : undefined}
            eager
            imgProps={mbImg(['image'])}
          />
        </Reveal>
      ) : (
        <ImageSlot path={['image']} className="sec-media aspect-[4/3] rounded-[24px]" />
      )}
    </section>
  );
}

/** Page header (directory pages): eyebrow + heading + subheading, no image. */
function SimpleHero({ data: d }) {
  const { fill } = useSite();
  return (
    <PageHead overline={fill(d.eyebrow)} title={fill(d.heading)} actions={d.primaryCta?.label || d.secondaryCta?.label ? <Ctas d={d} /> : null}>
      {d.subheading ? fill(d.subheading) : null}
    </PageHead>
  );
}

export function HeroSection({ data: d, product }) {
  const preview = usePreview();
  if (d.variant === 'home') return <HomeHero data={d} />;
  if (d.variant === 'simple') return <SimpleHero data={d} />;
  const showSlot = preview && !d.image;
  return (
    <section className={cx('grid items-center gap-10 py-12 md:py-16', (d.image || showSlot) && 'lg:grid-cols-[1fr_1.05fr]')}>
      <Reveal>
        {d.eyebrow && <span className="overline">{d.eyebrow}</span>}
        {product?.maturity && (
          <div className="mt-3">
            <Maturity maturity={product.maturity} />
          </div>
        )}
        <h1 className="my-4 text-[clamp(38px,4.6vw,68px)] font-[550] leading-[1.03] tracking-[-0.055em]">
          <span>{d.heading || product?.name}</span>
          {d.highlight && <em className="block not-italic text-moss">{d.highlight}</em>}
        </h1>
        {d.subheading && <p className="max-w-xl text-[18px] text-muted">{d.subheading}</p>}
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Ctas d={d} />
        </div>
      </Reveal>
      {d.image ? (
        <Reveal delay={0.1} className="sec-media">
          <IpadFrame src={d.image} alt={d.imageAlt || `${product?.name || ''} screenshot`} eager imgProps={mbImg(['image'])} />
        </Reveal>
      ) : (
        showSlot && <ImageSlot path={['image']} className="sec-media aspect-[4/3] rounded-[24px]" />
      )}
    </section>
  );
}

/* ---------- content sections ---------- */

function RichText({ data: d }) {
  const preview = usePreview();
  if (!d.body && !d.heading) return preview ? <Section><EmptyNote>Add text in “Edit details”.</EmptyNote></Section> : null;
  return (
    <Section>
      <div className="mx-auto max-w-3xl">
        {d.eyebrow && <span className="overline">{d.eyebrow}</span>}
        {d.heading && <h2 className="mb-4 text-[clamp(26px,3vw,40px)] font-[500] tracking-[-0.04em]">{d.heading}</h2>}
        {d.intro && <p className="mb-4 text-[17px] text-muted">{d.intro}</p>}
        <Markdown text={d.body} className="text-[16px]" />
      </div>
    </Section>
  );
}

function TextImage({ data: d }) {
  const preview = usePreview();
  const right = d.imagePosition !== 'left';
  const hasImage = d.image || preview;
  return (
    <Section>
      <div className={cx('grid items-center gap-10', hasImage && 'lg:grid-cols-2')}>
        <Reveal className={cx(!right && 'lg:order-2')}>
          {d.eyebrow && <span className="overline">{d.eyebrow}</span>}
          {d.heading && <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[500] leading-[1.1] tracking-[-0.045em]">{d.heading}</h2>}
          {d.intro && <p className="mb-3 text-[17px] text-muted">{d.intro}</p>}
          <Markdown text={d.body} />
          {d.bullets?.length > 0 && (
            <ul className="mt-2 grid gap-1">
              {d.bullets.map((b, i) => (
                <li key={i} className="flex gap-2.5 border-b border-line py-2.5 text-[14px]">
                  <span className="text-moss" aria-hidden="true">
                    ✓
                  </span>
                  <span>{b}</span>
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
        {d.image ? (
          <Reveal delay={0.08} className={cx('sec-media', !right && 'lg:order-1')}>
            <Img src={d.image} alt={d.imageAlt || ''} className="w-full rounded-3xl border border-white shadow-[var(--shadow-float)]" {...mbImg(['image'])} />
          </Reveal>
        ) : (
          preview && <ImageSlot path={['image']} className={cx('sec-media aspect-[4/3] rounded-3xl', !right && 'lg:order-1')} />
        )}
      </div>
    </Section>
  );
}

function FeaturesGrid({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <H d={d} overline="Capabilities" />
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

/** Preview-only placeholder for a section whose list/required content is still empty (nothing on the live site). */
function EmptyInPreview({ d, overline, children }) {
  const preview = usePreview();
  if (!preview) return null;
  return (
    <Section>
      <H d={d} overline={overline} />
      {children}
    </Section>
  );
}

function GallerySection({ data: d }) {
  if (!d.items?.length)
    return (
      <EmptyInPreview d={d} overline="Screenshots">
        <ImageSlot path={['items', 0, 'image']} label="Click to add the first picture" />
      </EmptyInPreview>
    );
  return (
    <Section>
      <H d={d} overline="Screenshots" />
      <Gallery items={d.items} />
    </Section>
  );
}

function VideoSection({ data: d }) {
  if (!d.videoUrl) return <EmptyInPreview d={d} overline="Video demonstration"><EmptyNote>Add the video link in “Edit details”.</EmptyNote></EmptyInPreview>;
  return (
    <Section>
      <H d={d} overline="Video demonstration" />
      <div className="mx-auto max-w-5xl">
        <div className="sec-media">
          <VideoPlayer url={d.videoUrl} poster={d.poster} caption={d.caption} transcript={d.transcript} title={d.heading} />
        </div>
      </div>
    </Section>
  );
}

function InteractiveDemo({ data: d }) {
  // The server attaches `demoDoc` to published sections; editor drafts only carry the demo id.
  const list = useCached(!d.demoDoc && d.demo ? '/public/demos' : null);
  const demo = d.demoDoc || (list.data?.items || []).find((x) => String(x._id) === String(d.demo));
  if (!demo) return <EmptyInPreview d={d}><EmptyNote>{d.demo && !list.data ? 'Loading the demo…' : 'Choose a demo in “Edit details”.'}</EmptyNote></EmptyInPreview>;
  const firstImg = demo.poster || demo.steps?.find((s) => s.image)?.image;
  return (
    <Section>
      <div className="deep-band grid items-center gap-8 overflow-hidden rounded-[28px] p-6 md:grid-cols-2 md:p-10">
        <div>
          <span className="overline">{d.eyebrow || 'Interactive demo'}</span>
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
          <Link to={`/demo/${demo.slug}`} className="sec-media block overflow-hidden rounded-2xl border border-[#ffffff25]" aria-label={`Open ${demo.title}`}>
            <Img src={firstImg} alt="" className="aspect-[16/10] w-full object-cover object-top" />
          </Link>
        )}
      </div>
    </Section>
  );
}

function Stats({ data: d }) {
  if (!d.items?.length) return <EmptyInPreview d={d}><EmptyNote>No figures yet — add them in “Edit details”.</EmptyNote></EmptyInPreview>;
  return (
    <Section>
      <H d={d} />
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

/** Four (or eight) short items use the compact four-column look of the home page; others a two-column list. */
function Benefits({ data: d }) {
  if (!d.items?.length) return null;
  const four = d.items.length % 4 === 0;
  return (
    <Section>
      <H d={d} overline="Benefits" />
      {four ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {d.items.map((it, i) => (
            <Reveal key={i} delay={i * 0.04} className="card p-6">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-lime text-on-lime" aria-hidden="true">
                ✓
              </span>
              <h3 className="mb-1 mt-4 text-[18px] font-semibold">{it.title}</h3>
              <Paragraphs text={it.description} className="text-[14px] text-muted" />
            </Reveal>
          ))}
        </div>
      ) : (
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
      )}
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
            <span className="grid h-10 w-10 place-items-center rounded-full bg-btn-dark-bg text-[15px] font-semibold text-btn-dark-text" aria-hidden="true">
              {i + 1}
            </span>
            <h3 className="mb-1 mt-4 text-[17px] font-semibold">
              <span className="sr-only">Step {i + 1}: </span>
              <span>{s.title}</span>
            </h3>
            <Paragraphs text={s.description} className="text-[14px] text-muted" />
          </Reveal>
        ))}
      </ol>
    </Section>
  );
}

function Specs({ data: d }) {
  if (!d.items?.length) return <EmptyInPreview d={d} overline="Specifications"><EmptyNote>No rows yet — add them in “Edit details”.</EmptyNote></EmptyInPreview>;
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

function IntegrationsSection({ data: d, product }) {
  const preview = usePreview();
  const list = product?.integrations?.filter((x) => x && x.slug) || [];
  if (!list.length) return preview ? <Section><H d={d} overline="Integrations" title="Works with your tools" /><EmptyNote>Lists the integrations linked to this product — none are linked (or published) yet.</EmptyNote></Section> : null;
  return (
    <Section>
      <H d={d} overline="Integrations" title="Works with your tools" action={<ButtonLink to="/integrations" variant="secondary" size="sm">All integrations →</ButtonLink>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((it) => (
          <IntegrationCard key={it.slug} it={it} />
        ))}
      </div>
    </Section>
  );
}

function PricingSection({ data: d, plans = [], product }) {
  return (
    <Section id={d.style?.anchor ? undefined : 'pricing'}>
      <H d={d} overline="Pricing" title="Plans and pricing" />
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

function TestimonialsSection({ data: d, testimonials = [] }) {
  const preview = usePreview();
  if (!testimonials.length) return preview ? <Section><H d={d} overline="Customer voices" title="What customers say" /><EmptyNote>Shows approved testimonials linked to this product — there are none yet.</EmptyNote></Section> : null;
  return (
    <Section>
      <H d={d} overline="Customer voices" title="What customers say" />
      <TestimonialsGrid items={testimonials} />
    </Section>
  );
}

function FaqSection({ data: d }) {
  if (!d.items?.length) return null;
  return (
    <Section>
      <H d={d} overline="Answers" title="Frequently asked questions" className="mx-auto max-w-[1000px]" />
      <Faq items={d.items} searchable />
    </Section>
  );
}

function CtaSection({ data: d }) {
  const preview = usePreview();
  if (!d.heading) return preview ? <Section><EmptyNote>Add a heading in “Edit details” — a call to action without one is hidden.</EmptyNote></Section> : null;
  return <CtaBand eyebrow={d.eyebrow} heading={d.heading} body={d.body} primary={d.primaryCta} secondary={d.secondaryCta} />;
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
  image: ImageSection,
  banner: BannerSection,
  cards: CardsSection,
  table: TableSection,
  quote: QuoteSection,
  logos: LogosSection,
  leadForm: LeadFormSection,
  spacer: SpacerSection,
  productGrid: ProductGridSection,
  productMarquee: ProductMarqueeSection,
  categoryGrid: CategoryGridSection,
  solutionGrid: SolutionGridSection,
  demoGrid: DemoGridSection,
  integrationGrid: IntegrationGridSection,
  caseStudyGrid: CaseStudyGridSection,
  resourceGrid: ResourceGridSection,
  testimonialGrid: TestimonialGridSection,
  ecosystem: EcosystemSection,
  showcase: ShowcaseSection,
  module: ModuleSection,
};

/* ---------- renderer ---------- */

/** Plain names for the editor toolbar (same wording as the admin "Add section" gallery). */
const TYPE_NAMES = {
  hero: 'Top banner', richText: 'Text', textImage: 'Text with picture', image: 'Picture', banner: 'Picture banner', gallery: 'Picture gallery', cards: 'Cards', logos: 'Logo row', video: 'Video',
  featuresGrid: 'Feature cards', benefits: 'Benefits', workflow: 'Steps', stats: 'Numbers', table: 'Table', specs: 'Details list', quote: 'Quote', faq: 'Questions & answers', cta: 'Call to action banner',
  leadForm: 'Contact form', spacer: 'Space or line', productGrid: 'Product list', productMarquee: 'Moving logo strip', categoryGrid: 'Category list', solutionGrid: 'Industry list', demoGrid: 'Demo list',
  integrationGrid: 'Integration list', testimonialGrid: 'Customer quotes', caseStudyGrid: 'Customer stories', resourceGrid: 'Latest articles', ecosystem: 'Overview band', showcase: 'Product spotlight',
  interactiveDemo: 'Demo tour', integrations: "This product's integrations", pricing: "This product's prices", testimonials: "This product's customer quotes", module: 'Ready-made list or form',
};
const typeName = (t = '') => TYPE_NAMES[t] || String(t).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (c) => c.toUpperCase());

function EditorBar({ i, n, hidden, label }) {
  return (
    <div className="mb-bar">
      <span>
        Section {i + 1}
        {label ? ` · ${label}` : ''}
      </span>
      {n > 1 && (
        <button type="button" data-act="drag" className="mb-drag" title="Hold and drag to move this section to another place on the page" aria-label={`Drag section ${i + 1} to move it`}>
          <span aria-hidden="true">⠿</span> Drag
        </button>
      )}
      <button type="button" data-act="up" disabled={i === 0}>
        Move up
      </button>
      <button type="button" data-act="down" disabled={i === n - 1}>
        Move down
      </button>
      <button type="button" data-act="dup">
        Duplicate
      </button>
      <button type="button" data-act="hide">
        {hidden ? 'Show' : 'Hide'}
      </button>
      <button type="button" data-act="del" className="mb-del">
        Remove
      </button>
      <button type="button" data-act="details" className="mb-pri">
        Edit details
      </button>
    </div>
  );
}

/**
 * Renders sections in order. `ctx` = { product, plans, testimonials } passed to each section.
 * `from`/`to` render a slice of `sections` while keeping each section's index (for the editor preview).
 * Inside the editor preview (EditorContext) hidden sections are shown dimmed and every section gets a toolbar.
 */
export default function SectionRenderer({ sections = [], ctx = {}, from = 0, to }) {
  const ed = useEditor();
  const end = to ?? sections.length;
  const slice = sections.slice(from, end).map((s, k) => [s, from + k]);

  if (!ed) {
    return (
      <>
        {slice
          .filter(([s]) => s && s.enabled !== false)
          .map(([s, i]) => {
            const C = SECTION_COMPONENTS[s.type];
            if (!C) return null;
            const data = s.data || {};
            return (
              <Frame key={s._id || `${s.type}-${i}`} type={s.type} data={data}>
                <C data={data} {...ctx} />
              </Frame>
            );
          })}
      </>
    );
  }

  const n = sections.length;
  return (
    <>
      {slice.map(([s, i]) => {
        if (!s) return null;
        const C = SECTION_COMPONENTS[s.type];
        const data = s.data || {};
        const hidden = s.enabled === false;
        return (
          <div
            key={`${s._id || s.key || s._key || i}:${ed.remount?.[i] || 0}`}
            data-mb={i}
            className={cx('mb-blk', hidden && 'mb-hidden', ed.sel === i && 'mb-sel')}
          >
            <EditorBar i={i} n={n} hidden={hidden} label={s.name || typeName(s.type)} />
            {hidden && <span className="mb-badge">Hidden</span>}
            {C ? (
              <Frame type={s.type} data={data} className="mb-body">
                <C data={data} {...ctx} />
              </Frame>
            ) : (
              <EmptyNote>Unknown section type “{String(s.type)}”.</EmptyNote>
            )}
            <button type="button" className="mb-add" data-act="add" data-at={i + 1}>
              + Add section here
            </button>
          </div>
        );
      })}
      {end === n &&
        (n === 0 ? (
          <div className="mb-emptypage">
            <p>This page has no sections yet.</p>
            <button type="button" data-act="add" data-at={0}>
              + Add section
            </button>
          </div>
        ) : (
          <div className="mb-end">
            <button type="button" data-act="add" data-at={n}>
              + Add section
            </button>
          </div>
        ))}
    </>
  );
}

export { Arrow };
