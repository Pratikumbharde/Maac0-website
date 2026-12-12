import { useCallback, useEffect, useRef, useState } from 'react';
import { Img, cx } from '@/components/ui';

/** Screenshot gallery with device-aware thumbnails and a keyboard-navigable lightbox. */
export default function Gallery({ items = [] }) {
  const [open, setOpen] = useState(-1);
  const dlg = useRef(null);
  const valid = items.filter((it) => it?.image);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open >= 0 && !d.open) d.showModal();
    if (open < 0 && d.open) d.close();
  }, [open]);

  const go = useCallback((delta) => setOpen((i) => (i < 0 ? i : (i + delta + valid.length) % valid.length)), [valid.length]);

  useEffect(() => {
    if (open < 0) return;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, go]);

  if (!valid.length) return null;
  const desktop = valid.filter((i) => i.device !== 'mobile');
  const mobile = valid.filter((i) => i.device === 'mobile');
  const cur = valid[open];

  const thumb = (it) => {
    const idx = valid.indexOf(it);
    const isMobile = it.device === 'mobile';
    return (
      <figure key={idx} className="m-0">
        <button
          type="button"
          onClick={() => setOpen(idx)}
          className={cx('block w-full overflow-hidden rounded-2xl border border-white bg-sage shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5', isMobile && 'mx-auto max-w-[220px]')}
          aria-label={`View larger: ${it.alt || it.caption || `screenshot ${idx + 1}`}`}
        >
          <Img src={it.image} alt={it.alt || ''} className={cx('w-full object-cover object-top', isMobile ? 'aspect-[9/19]' : 'aspect-[16/10]')} sizes="(max-width: 768px) 100vw, 33vw" />
        </button>
        {it.caption && <figcaption className="mt-2 text-center text-[12px] text-muted">{it.caption}</figcaption>}
      </figure>
    );
  };

  return (
    <>
      {desktop.length > 0 && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{desktop.map(thumb)}</div>}
      {mobile.length > 0 && <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">{mobile.map(thumb)}</div>}
      <dialog
        ref={dlg}
        className="site-dialog m-auto w-[min(1200px,94vw)] max-w-none rounded-3xl border border-white bg-[#f7faf5] p-3 text-[#202522] md:p-5"
        onClose={() => setOpen(-1)}
        onClick={(e) => e.target === dlg.current && setOpen(-1)}
        aria-label="Screenshot viewer"
      >
        {cur && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-[13px] text-[#647069]">
                {open + 1} / {valid.length}
              </span>
              <div className="flex gap-2">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(-1)} aria-label="Previous screenshot">
                  ←
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(1)} aria-label="Next screenshot">
                  →
                </button>
                <button type="button" className="btn btn-dark btn-sm" onClick={() => setOpen(-1)} aria-label="Close viewer">
                  ✕
                </button>
              </div>
            </div>
            <img src={cur.image} alt={cur.alt || ''} className="mx-auto max-h-[78vh] w-auto rounded-xl object-contain" />
            {cur.caption && <p className="mt-3 text-center text-[14px] text-[#647069]">{cur.caption}</p>}
          </div>
        )}
      </dialog>
    </>
  );
}
