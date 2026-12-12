import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState, Img, LoadingBlock, cx } from '@/components/ui';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown from '../components/Markdown';
import VideoPlayer from '../components/VideoPlayer';
import LeadForm from '../components/LeadForm';
import { DemoCard, DEMO_TYPE } from '../components/cards';
import { Breadcrumbs, PageHead, Section, SectionHead } from '../components/common';
import NotFound from './NotFound';

function DemoBanner() {
  return (
    <div role="note" className="mb-4 flex items-center gap-2 rounded-2xl border border-[#b5e532] bg-[#f3fbd9] px-4 py-2.5 text-[13px] text-[#263b20]">
      <span aria-hidden="true">◎</span>
      <span>
        <b>Demonstration environment</b> · sample data only. No real customer or production data is shown.
      </span>
    </div>
  );
}

function Walkthrough({ steps }) {
  const [i, setI] = useState(0);
  const [device, setDevice] = useState('desktop');
  const n = steps.length;
  const go = useCallback((d) => setI((x) => Math.min(n - 1, Math.max(0, x + d))), [n]);
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const s = steps[i];
  const hasMobile = steps.some((x) => x.mobileImage);
  const img = device === 'mobile' && s.mobileImage ? s.mobileImage : s.image;
  const isMobile = device === 'mobile' && !!s.mobileImage;

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <ol className="card h-fit p-3" aria-label="Walkthrough steps">
        {steps.map((st, idx) => (
          <li key={idx}>
            <button
              type="button"
              onClick={() => setI(idx)}
              aria-current={idx === i ? 'step' : undefined}
              className={cx('flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-[14px]', idx === i ? 'bg-btn-dark-bg text-btn-dark-text' : 'hover:bg-sage')}
            >
              <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold', idx === i ? 'bg-lime text-on-lime' : idx < i ? 'bg-mint text-on-mint' : 'bg-sage')}>
                {idx < i ? '✓' : idx + 1}
              </span>
              <span>{st.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-sage" role="progressbar" aria-valuemin={1} aria-valuemax={n} aria-valuenow={i + 1} aria-label="Walkthrough progress">
            <div className="h-full rounded-full bg-lime-strong transition-[width]" style={{ width: `${((i + 1) / n) * 100}%` }} />
          </div>
          <span className="text-[13px] text-muted">
            Step {i + 1} of {n}
          </span>
          {hasMobile && (
            <div className="flex gap-1 rounded-full bg-sage p-1" role="group" aria-label="Device preview">
              {['desktop', 'mobile'].map((d) => (
                <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={cx('rounded-full px-3 py-1 text-[12px] capitalize', device === d && 'bg-btn-dark-bg text-btn-dark-text')}>
                  {d}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={cx('relative mx-auto', isMobile ? 'phone-frame max-w-[320px]' : 'ipad-frame')}>
          <div className="relative">
            {img ? (
              <Img src={img} alt={`${s.title} — step ${i + 1}`} eager sizes="(max-width: 1024px) 100vw, 70vw" />
            ) : (
              <div className="grid aspect-[4/3] place-items-center bg-sage text-muted">No screenshot for this step</div>
            )}
            {img && s.hotspot && <span className="hotspot" style={{ left: `${s.hotspot.x}%`, top: `${s.hotspot.y}%` }} aria-hidden="true" />}
          </div>
        </div>
        <div className="card mt-4 p-5" aria-live="polite">
          <h2 className="mb-1 text-[20px] font-semibold">{s.title}</h2>
          <Markdown text={s.description} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(-1)} disabled={i === 0}>
              ← Previous
            </button>
            {i < n - 1 ? (
              <button type="button" className="btn btn-dark btn-sm" onClick={() => go(1)}>
                Next step →
              </button>
            ) : (
              <ButtonLink to="#request-demo" size="sm">
                Finish · request a live demo
              </ButtonLink>
            )}
            <span className="ml-auto hidden self-center text-[12px] text-muted md:inline">Tip: use ← → keys</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DemoDetail() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useApi(`/public/demos/${encodeURIComponent(slug)}`, { keepPrevious: false });
  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" label="Loading demo…" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const { demo: d, product: p, related = [] } = data;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Demos', to: '/demos' },
    { label: d.title, to: `/demo/${d.slug}` },
  ];
  const videoLd = d.type === 'video' && d.videoUrl
    ? { '@context': 'https://schema.org', '@type': 'VideoObject', name: d.title, description: d.summary || d.title, thumbnailUrl: d.poster ? window.location.origin + d.poster : undefined, contentUrl: d.videoUrl, uploadDate: d.publishedAt || d.createdAt }
    : null;

  return (
    <div className="wrap">
      <PageSeo seo={d.seo} title={d.title} description={d.summary} image={d.poster} jsonLd={[breadcrumbLd(crumbs), videoLd]} />
      <Breadcrumbs items={crumbs} />
      <PageHead
        overline={`${DEMO_TYPE[d.type] || 'Demo'}${p?.name ? ` · ${p.name}` : ''}${d.duration ? ` · ${d.duration}` : ''}`}
        title={d.title}
        actions={
          <>
            {p?.slug && (
              <ButtonLink to={`/products/${p.slug}`} variant="secondary">
                About {p.name}
              </ButtonLink>
            )}
            <ButtonLink to="#request-demo">Request a live demo</ButtonLink>
          </>
        }
      >
        {d.summary}
      </PageHead>

      <DemoBanner />

      {d.type === 'video' && (d.videoUrl ? <VideoPlayer url={d.videoUrl} poster={d.poster} title={d.title} transcript={d.transcript} /> : <p className="card p-6 text-muted">This video is being prepared.</p>)}

      {d.type === 'walkthrough' && (d.steps?.length ? <Walkthrough steps={d.steps} /> : <p className="card p-6 text-muted">This walkthrough has no steps yet.</p>)}

      {d.type === 'sandbox' &&
        (d.sandboxUrl ? (
          <div>
            <div className="mb-3 flex flex-wrap justify-end gap-2">
              <ButtonLink to={d.sandboxUrl} variant="secondary" size="sm">
                Open in new tab ↗
              </ButtonLink>
            </div>
            <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[var(--shadow-float)]">
              <iframe
                src={d.sandboxUrl}
                title={`${d.title} — demo environment`}
                className="h-[75vh] min-h-[520px] w-full"
                sandbox="allow-scripts allow-same-origin allow-forms"
                referrerPolicy="no-referrer"
                loading="lazy"
              />
            </div>
          </div>
        ) : (
          <p className="card p-6 text-muted">The demo environment is not available right now. Request a live demo below.</p>
        ))}

      {d.type !== 'video' && d.videoUrl && (
        <Section>
          <SectionHead overline="Video" title="Watch the overview" />
          <VideoPlayer url={d.videoUrl} poster={d.poster} title={d.title} transcript={d.transcript} />
        </Section>
      )}

      {related.length > 0 && (
        <Section>
          <SectionHead overline="More demos" title="Keep exploring" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.slice(0, 3).map((r) => (
              <DemoCard key={r.slug} demo={r} />
            ))}
          </div>
        </Section>
      )}

      <Section id="request-demo" className="scroll-mt-24">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <span className="overline">Live demo</span>
            <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[500] leading-[1.1] tracking-[-0.045em]">See it with your own use case.</h2>
            <p className="text-muted">A specialist will tailor the demo to your workflows and answer your questions.</p>
          </div>
          <LeadForm defaultType="demo" productId={p?._id} productSlug={!p?._id ? p?.slug : undefined} compact />
        </div>
      </Section>
    </div>
  );
}
