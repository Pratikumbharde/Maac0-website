import { useState } from 'react';
import { Img, cx } from '@/components/ui';
import { FormFields } from './fields';
import { IconButton } from './ui';

const STEP_FIELDS = [
  { name: 'title', label: 'Step title', type: 'text', full: true },
  { name: 'description', label: 'What the visitor should notice', type: 'textarea', rows: 2 },
  { name: 'image', label: 'Desktop screenshot', type: 'image' },
  { name: 'mobileImage', label: 'Mobile screenshot (optional)', type: 'image' },
];

/** Guided walkthrough steps editor with click-to-place hotspot. */
export default function DemoSteps({ value, onChange, disabled }) {
  const steps = Array.isArray(value) ? value : [];
  const [open, setOpen] = useState(0);
  const set = (i, s) => onChange(steps.map((x, j) => (j === i ? s : x)));
  const move = (i, d) => {
    const next = [...steps];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
    setOpen(i + d);
  };

  return (
    <div className="grid gap-2">
      <p className="text-xs text-muted">Use made-up sample data only. Never use screenshots that show real customer details.</p>
      <ol className="grid gap-2">
        {steps.map((s, i) => (
          <li key={i} className="rounded-xl border border-line bg-surface">
            <div className="flex items-center gap-1 px-3 py-2">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime text-xs text-on-lime">{i + 1}</span>
                <span className="truncate">{s.title || 'Untitled step'}</span>
                {s.hotspot && <span className="text-xs text-muted">· highlighted area set</span>}
              </button>
              <IconButton label="Move up" disabled={disabled || i === 0} onClick={() => move(i, -1)}>↑</IconButton>
              <IconButton label="Move down" disabled={disabled || i === steps.length - 1} onClick={() => move(i, 1)}>↓</IconButton>
              <IconButton label="Remove step" disabled={disabled} onClick={() => onChange(steps.filter((_, j) => j !== i))}>×</IconButton>
            </div>
            {open === i && (
              <div className="grid gap-4 border-t border-line p-3">
                <FormFields fields={STEP_FIELDS} value={s} onChange={(nv) => set(i, nv)} disabled={disabled} />
                {s.image && (
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">Highlighted area: click on the screenshot to point out one spot</span>
                      {s.hotspot && (
                        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={() => set(i, { ...s, hotspot: undefined })}>
                          Clear hotspot
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label="Choose the highlighted spot"
                      className="relative block w-full max-w-2xl cursor-crosshair overflow-hidden rounded-xl border border-line"
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10;
                        const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
                        set(i, { ...s, hotspot: { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) } });
                      }}
                    >
                      <Img src={s.image} alt={s.title || 'Step screenshot'} className="block w-full" />
                      {s.hotspot && (
                        <span
                          className={cx('pointer-events-none absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-lime bg-lime/30 shadow-[0_0_0_6px_rgba(215,249,105,0.35)]')}
                          style={{ left: `${s.hotspot.x}%`, top: `${s.hotspot.y}%` }}
                        />
                      )}
                    </button>
                    {s.hotspot && (
                      <p className="mt-1 text-xs text-muted">
                        Position: {s.hotspot.x}% × {s.hotspot.y}%
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
      <div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || steps.length >= 50}
          onClick={() => {
            onChange([...steps, { title: '', description: '', image: '', mobileImage: '' }]);
            setOpen(steps.length);
          }}
        >
          + Add step
        </button>
      </div>
    </div>
  );
}
