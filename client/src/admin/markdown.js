/**
 * Tiny, safe Markdown renderer for admin previews.
 * Supports: # headings, paragraphs, **bold**, *italic*, `code`, [links](url), - / 1. lists, > quotes.
 * All input is HTML-escaped first; only http(s), mailto and relative links are allowed.
 */
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
      const raw = url.replace(/&amp;/g, '&');
      if (!/^(https?:\/\/|\/|#|mailto:)/i.test(raw)) return text;
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    });
}

export function renderMarkdown(src = '') {
  const lines = String(src).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = null; // { tag, items }
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  for (const line of lines) {
    const t = line.trim();
    let m;
    if (!t) {
      flushPara();
      flushList();
    } else if ((m = /^(#{1,4})\s+(.*)$/.exec(t))) {
      flushPara();
      flushList();
      const lvl = Math.min(4, m[1].length + 1);
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
    } else if ((m = /^[-*]\s+(.*)$/.exec(t))) {
      flushPara();
      if (list?.tag !== 'ul') flushList();
      list = list || { tag: 'ul', items: [] };
      list.items.push(m[1]);
    } else if ((m = /^\d+[.)]\s+(.*)$/.exec(t))) {
      flushPara();
      if (list?.tag !== 'ol') flushList();
      list = list || { tag: 'ol', items: [] };
      list.items.push(m[1]);
    } else if ((m = /^>\s?(.*)$/.exec(t))) {
      flushPara();
      flushList();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else {
      flushList();
      para.push(t);
    }
  }
  flushPara();
  flushList();
  return out.join('\n');
}
