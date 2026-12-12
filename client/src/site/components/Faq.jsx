import { useState } from 'react';
import Markdown from './Markdown';

/** FAQ accordion with lime glow when open and an optional filter box. Emits nothing itself — pair with faqLd for schema. */
export default function Faq({ items = [], searchable }) {
  const [q, setQ] = useState('');
  if (!items.length) return null;
  const shown = q ? items.filter((it) => `${it.question} ${it.answer}`.toLowerCase().includes(q.toLowerCase())) : items;
  return (
    <div className="mx-auto max-w-[1000px] rounded-3xl border border-white/60 bg-white/25 p-4 md:p-6">
      {searchable && items.length > 4 && (
        <input className="input mb-3 max-w-sm rounded-full" placeholder="Search questions" aria-label="Search questions" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {shown.map((it, i) => (
        <details key={i} className="faq-item my-2.5 rounded-2xl border border-white bg-panel p-4 md:p-5">
          <summary className="flex cursor-pointer items-center justify-between gap-3 font-semibold">{it.question}</summary>
          <Markdown text={it.answer} className="mt-3" />
        </details>
      ))}
      {!shown.length && <p className="p-4 text-muted">No questions match “{q}”.</p>}
    </div>
  );
}

export const faqLd = (items = []) =>
  items.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((it) => ({ '@type': 'Question', name: it.question, acceptedAnswer: { '@type': 'Answer', text: it.answer } })),
      }
    : null;
