import { Link } from 'react-router';
import { Img } from '@/components/ui';
import { formatDate, RESOURCE_TYPES } from '@/lib/format';

export const DEMO_TYPE = { video: '▶ Video', walkthrough: '◎ Guided walkthrough', sandbox: '⌘ Interactive sandbox' };
export function DemoCard({ demo: d }) {
  const img = d.poster || d.steps?.find((s) => s.image)?.image || d.product?.coverImage;
  return (
    <Link to={`/demo/${d.slug}`} className="card card-link flex h-full flex-col overflow-hidden">
      {img ? (
        <Img src={img} alt="" className="aspect-[16/9] w-full border-b border-line object-cover object-top" sizes="(max-width: 640px) 100vw, 33vw" />
      ) : (
        <div className="grid aspect-[16/9] place-items-center border-b border-line bg-mint-soft text-4xl text-on-mint" aria-hidden="true">
          ▶
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1.5 p-5">
        <span className="text-[12px] font-semibold text-moss">{DEMO_TYPE[d.type] || d.type}</span>
        <h3 className="text-[18px] font-semibold">{d.title}</h3>
        {d.product?.name && <span className="text-[12px] text-muted">{d.product.name}{d.duration ? ` · ${d.duration}` : ''}</span>}
        {d.summary && <p className="line-clamp-3 text-[14px] text-muted">{d.summary}</p>}
      </div>
    </Link>
  );
}

export function CaseStudyCard({ cs }) {
  return (
    <Link to={`/case-studies/${cs.slug}`} className="card card-link flex h-full flex-col overflow-hidden">
      {cs.coverImage && <Img src={cs.coverImage} alt="" className="aspect-[16/9] w-full object-cover" />}
      <div className="flex flex-1 flex-col gap-1.5 p-5">
        {cs.customer && <span className="overline">{cs.customer}</span>}
        <h3 className="text-[18px] font-semibold">{cs.title}</h3>
        {cs.summary && <p className="line-clamp-3 text-[14px] text-muted">{cs.summary}</p>}
        <span className="mt-auto pt-3 text-[13px] font-semibold text-moss">Read the story →</span>
      </div>
    </Link>
  );
}

export function ResourceCard({ post: r }) {
  return (
    <Link to={`/resources/${r.slug}`} className="card card-link flex h-full flex-col overflow-hidden">
      {r.coverImage && <Img src={r.coverImage} alt="" className="aspect-[16/9] w-full object-cover" />}
      <div className="flex flex-1 flex-col gap-1.5 p-5">
        <span className="text-[12px] font-semibold text-moss">
          {RESOURCE_TYPES[r.type] || r.type}
          {r.publishedAt && <span className="font-normal text-muted"> · {formatDate(r.publishedAt)}</span>}
        </span>
        <h3 className="text-[18px] font-semibold">{r.title}</h3>
        {r.excerpt && <p className="line-clamp-3 text-[14px] text-muted">{r.excerpt}</p>}
      </div>
    </Link>
  );
}
