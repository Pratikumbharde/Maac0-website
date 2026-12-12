import { Fragment } from 'react';
import { SmartLink, cx } from '@/components/ui';

/** Only allow safe link targets. */
const safeHref = (u) => (/^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(u.trim()) ? u.trim() : null);

/** Inline: **bold**, *italic*, `code`, [text](url). Produces React nodes (no HTML injection). */
export function renderInline(text = '', keyPrefix = 'i') {
  const out = [];
  const re = /(\*\*([^*]+)\*\*)|(`([^`]+)`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*([^*]+)\*)/g;
  let last = 0;
  let m;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyPrefix}-${k++}`;
    if (m[1]) out.push(<strong key={key} className="font-semibold text-ink">{m[2]}</strong>);
    else if (m[3]) out.push(<code key={key}>{m[4]}</code>);
    else if (m[5]) {
      const href = safeHref(m[7]);
      out.push(href ? <SmartLink key={key} to={href}>{m[6]}</SmartLink> : m[6]);
    } else if (m[8]) out.push(<em key={key}>{m[9]}</em>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Tiny, safe markdown subset: #/##/### headings, -/* and 1. lists, > quotes, paragraphs. */
export default function Markdown({ text, className }) {
  if (!text) return null;
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ t: `h${Math.min(h[1].length + 1, 4)}`, c: h[2] });
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/).test(lines[i])) {
        items.push(lines[i].replace(ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/, ''));
        i++;
      }
      blocks.push({ t: ordered ? 'ol' : 'ul', items });
      continue;
    }
    if (/^>\s?/.test(line)) {
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push({ t: 'quote', c: q.join(' ') });
      continue;
    }
    const p = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s|>)/.test(lines[i])) p.push(lines[i++]);
    blocks.push({ t: 'p', c: p.join(' ') });
  }
  return (
    <div className={cx('prose-cms', className)}>
      {blocks.map((b, idx) => {
        const k = `b${idx}`;
        if (b.t === 'h2') return <h2 key={k}>{renderInline(b.c, k)}</h2>;
        if (b.t === 'h3') return <h3 key={k}>{renderInline(b.c, k)}</h3>;
        if (b.t === 'h4') return <h3 key={k}>{renderInline(b.c, k)}</h3>;
        if (b.t === 'ul' || b.t === 'ol') {
          const L = b.t;
          return (
            <L key={k}>
              {b.items.map((it, j) => (
                <li key={j}>{renderInline(it, `${k}-${j}`)}</li>
              ))}
            </L>
          );
        }
        if (b.t === 'quote') return <blockquote key={k}>{renderInline(b.c, k)}</blockquote>;
        return <p key={k}>{renderInline(b.c, k)}</p>;
      })}
    </div>
  );
}

/** Plain multi-paragraph text (newline separated) — for short descriptive fields. */
export function Paragraphs({ text, className }) {
  if (!text) return null;
  return (
    <>
      {String(text)
        .split(/\n{2,}|\r\n\r\n/)
        .filter((s) => s.trim())
        .map((s, i) => (
          <Fragment key={i}>
            <p className={className}>{renderInline(s.trim(), `p${i}`)}</p>
          </Fragment>
        ))}
    </>
  );
}
