import { useSearchParams } from 'react-router';
import { ENQUIRY_TYPES } from '@/lib/format';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import LeadForm from '../components/LeadForm';
import { PageHead, Pill } from '../components/common';

const INTRO = {
  sales: 'Talk to our sales team about products, plans and bundles.',
  demo: 'Book a live, tailored walkthrough with a product specialist.',
  support: 'Existing customer? Describe the issue and we’ll get back to you.',
  general: 'Questions about our company or products — we’re happy to help.',
  partnership: 'Interested in partnering or building an integration? Let’s talk.',
};

export default function Contact() {
  const { settings, pageHeaders } = useSite();
  const head = pageHeaders.contact;
  const [params, setParams] = useSearchParams();
  const type = ENQUIRY_TYPES[params.get('type')] ? params.get('type') : 'sales';
  const productSlug = params.get('product') || undefined;
  const c = settings.contact || {};
  const setType = (t) => {
    const n = new URLSearchParams(params);
    n.set('type', t);
    setParams(n, { replace: true });
  };

  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Contact sales, request a demo, get support or ask a question." />
      <PageHead overline={head.overline} title={head.title}>
        {head.intro}
        <span className="mt-1 block text-[15px]">{INTRO[type]}</span>
      </PageHead>
      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Enquiry type">
        {Object.entries(ENQUIRY_TYPES).map(([k, v]) => (
          <Pill key={k} role="tab" aria-selected={type === k} active={type === k} onClick={() => setType(k)}>
            {v}
          </Pill>
        ))}
      </div>
      <div className="grid gap-8 pb-10 lg:grid-cols-[1.5fr_1fr]">
        <LeadForm key={type} defaultType={type} productSlug={productSlug} />
        <aside className="space-y-4">
          {(c.salesEmail || c.supportEmail || c.email || c.phone || c.address) && (
            <div className="card space-y-3 p-6">
              <h2 className="text-[18px] font-semibold">Other ways to reach us</h2>
              {c.salesEmail && (
                <p>
                  <span className="block text-[12px] text-muted">Sales</span>
                  <a href={`mailto:${c.salesEmail}`} className="text-moss underline">
                    {c.salesEmail}
                  </a>
                </p>
              )}
              {c.supportEmail && (
                <p>
                  <span className="block text-[12px] text-muted">Support</span>
                  <a href={`mailto:${c.supportEmail}`} className="text-moss underline">
                    {c.supportEmail}
                  </a>
                </p>
              )}
              {c.email && !c.salesEmail && (
                <p>
                  <span className="block text-[12px] text-muted">Email</span>
                  <a href={`mailto:${c.email}`} className="text-moss underline">
                    {c.email}
                  </a>
                </p>
              )}
              {c.phone && (
                <p>
                  <span className="block text-[12px] text-muted">Phone</span>
                  <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="text-moss underline">
                    {c.phone}
                  </a>
                </p>
              )}
              {c.address && (
                <p>
                  <span className="block text-[12px] text-muted">Address</span>
                  <span className="whitespace-pre-line">{c.address}</span>
                </p>
              )}
            </div>
          )}
          <div className="card p-6">
            <h2 className="mb-1 text-[18px] font-semibold">What happens next?</h2>
            <ol className="mt-3 space-y-2 text-[14px] text-muted">
              <li>1. Your enquiry reaches the right team straight away.</li>
              <li>2. We reply by email, usually within one business day.</li>
              <li>3. If useful, we schedule a call or a tailored demo.</li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
