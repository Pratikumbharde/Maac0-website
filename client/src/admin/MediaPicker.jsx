import { useRef, useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { Button, EmptyState, Img, LoadingBlock, cx } from '@/components/ui';
import { Modal, Pagination, Tabs } from './ui';
import { AdminError } from './guards';
import { useAuth, useToast } from './providers';
import { uploadFiles, validateFiles, ACCEPTED_IMAGES } from './mediaUpload';

/** Drag & drop / click upload zone. Calls onUploaded(items). */
export function UploadZone({ folder = '', onUploaded, compact }) {
  const toast = useToast();
  const { can } = useAuth();
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(null);
  const [errors, setErrors] = useState([]);
  const disabled = !can('media:write');

  const handle = async (fileList) => {
    const { ok, errors: errs } = validateFiles([...fileList]);
    setErrors(errs);
    if (!ok.length) return;
    setProgress(0);
    try {
      const res = await uploadFiles(ok, { folder, onProgress: setProgress });
      toast.success(`${res.items?.length || ok.length} file(s) uploaded`);
      onUploaded?.(res.items || []);
    } catch (e) {
      setErrors((x) => [...x, e.message]);
      toast.error(e);
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!disabled && progress === null) handle(e.dataTransfer.files);
        }}
        className={cx(
          'flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-center transition-colors',
          compact ? 'p-5' : 'p-10',
          drag ? 'border-lime-strong bg-lime/20' : 'border-line bg-surface',
          disabled && 'opacity-50',
        )}
      >
        {progress !== null ? (
          <div className="w-full max-w-xs" role="status">
            <p className="mb-2 text-sm">Uploading… {progress}%</p>
            <div className="h-2 overflow-hidden rounded-full bg-sage">
              <div className="h-full bg-lime-strong transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            {progress === 100 && <p className="mt-2 text-xs text-muted">Making pictures smaller and faster…</p>}
          </div>
        ) : (
          <>
            <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-mint-soft text-lg text-on-mint">
              ↑
            </span>
            <p className="text-sm">
              <strong>Drag pictures here</strong> or{' '}
              <button type="button" className="font-semibold text-moss underline" disabled={disabled} onClick={() => inputRef.current?.click()}>
                browse
              </button>
            </p>
            <p className="text-xs text-muted">Most picture types work (JPG, PNG, WebP, GIF, AVIF, SVG). Up to 8 MB each, 20 at a time. Pictures are made smaller automatically.</p>
            {disabled && <p className="text-xs text-muted">Your account is not allowed to upload pictures.</p>}
          </>
        )}
        <input ref={inputRef} type="file" multiple accept={ACCEPTED_IMAGES.join(',')} className="sr-only" aria-label="Choose pictures to upload" onChange={(e) => handle(e.target.files)} disabled={disabled} />
      </div>
      {errors.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-[#b42318]" role="alert">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Modal to choose an image from the media library or upload a new one. */
export function MediaPicker({ onSelect, onClose, kind = 'image' }) {
  const [tab, setTab] = useState('library');
  const [q, setQ] = useState('');
  const [folder, setFolder] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const list = useApi(`/admin/media${qs({ q: dq, folder, kind, page, limit: 30 })}`);
  const folders = useApi('/admin/media/folders');

  return (
    <Modal title="Choose a picture" onClose={onClose} size="xl">
      <Tabs
        tabs={[
          { key: 'library', label: 'Pictures & files' },
          { key: 'upload', label: 'Upload a new one' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'upload' ? (
        <UploadZone
          folder={folder}
          onUploaded={(items) => {
            if (items.length === 1) onSelect(items[0].url, items[0]);
            else {
              setTab('library');
              list.reload();
            }
          }}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder="Search by name or description" aria-label="Search pictures" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            <select className="input max-w-[200px]" aria-label="Folder" value={folder} onChange={(e) => { setFolder(e.target.value); setPage(1); }}>
              <option value="">All folders</option>
              {(folders.data?.folders || []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          {list.error ? (
            <AdminError error={list.error} onRetry={list.reload} />
          ) : !list.data ? (
            <LoadingBlock />
          ) : list.data.items.length === 0 ? (
            <EmptyState title="No pictures found" action={<Button size="sm" onClick={() => setTab('upload')}>Upload pictures</Button>}>
              Upload pictures to use them on your website.
            </EmptyState>
          ) : (
            <>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {list.data.items.map((m) => (
                  <li key={m._id}>
                    <button
                      type="button"
                      onClick={() => onSelect(m.url, m)}
                      className="group block w-full overflow-hidden rounded-xl border border-line bg-surface text-left hover:border-lime-strong focus-visible:border-lime-strong"
                    >
                      <div className="aspect-[4/3] bg-sage">
                        {m.kind === 'video' ? (
                          <div className="grid h-full place-items-center text-2xl" aria-hidden="true">▶</div>
                        ) : (
                          <Img src={m.variants?.[0]?.url || m.url} alt={m.alt} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <span className="block truncate px-2 py-1.5 text-xs">{m.alt || m.originalName || m.filename}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />
            </>
          )}
        </>
      )}
    </Modal>
  );
}
