export const MATURITY = {
  live: { label: 'Live', className: 'bg-[#e5f4c0] text-[#263b20]' },
  beta: { label: 'Beta', className: 'bg-[#dbe9f7] text-[#1f3b57]' },
  coming_soon: { label: 'Coming soon', className: 'bg-[#f3ecd6] text-[#5a4716]' },
  internal: { label: 'Internal', className: 'bg-[#ececec] text-[#3a3a3a]' },
};

export const ENQUIRY_TYPES = {
  sales: 'Sales enquiry',
  demo: 'Demo request',
  support: 'Support',
  general: 'General question',
  partnership: 'Partnership',
};

export const RESOURCE_TYPES = {
  blog: 'Blog',
  guide: 'Guide',
  tutorial: 'Tutorial',
  announcement: 'Announcement',
  documentation: 'Documentation',
};

export const formatDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d ? new Date(d).toLocaleDateString(undefined, opts) : '';

export const formatDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

/** Convert YouTube/Vimeo watch URLs to embeddable URLs; returns null for direct files. */
export function toEmbedUrl(url = '') {
  try {
    const u = new URL(url);
    if (/youtube\.com$/.test(u.hostname.replace('www.', '')) && u.searchParams.get('v'))
      return `https://www.youtube-nocookie.com/embed/${u.searchParams.get('v')}`;
    if (u.hostname === 'youtu.be') return `https://www.youtube-nocookie.com/embed${u.pathname}`;
    if (u.hostname.includes('youtube.com') && u.pathname.startsWith('/embed/')) return url;
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      return u.hostname.startsWith('player.') ? url : `https://player.vimeo.com/video/${id}`;
    }
    if (u.hostname.includes('loom.com')) return url.replace('/share/', '/embed/');
  } catch {
    /* not a URL */
  }
  return null;
}

export const isInternal = (url = '') => url.startsWith('/') && !url.startsWith('//');
