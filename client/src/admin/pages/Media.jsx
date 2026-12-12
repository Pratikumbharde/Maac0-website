import { useState } from 'react';
import { api, qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { Button, EmptyState, Img, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { Modal, PageHeader, Pagination } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useConfirm, useToast } from '../providers';
import { UploadZone } from '../MediaPicker';
import { formatBytes, timeAgo } from '../lib';

export default function MediaPage() {
  return (
    <Guard perm="media:read">
      <MediaLibrary />
    </Guard>
  );
}

function MediaLibrary() {
  const { can } = useAuth();
  const canWrite = can('media:write');
  const [q, setQ] = useState('');
  const [folder, setFolder] = useState('');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);
  const [uploadFolder, setUploadFolder] = useState('general');
  const [showUpload, setShowUpload] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const dq = useDebounced(q);
  const list = useApi(`/admin/media${qs({ q: dq, folder, kind, page, limit: 36 })}`);
  const folders = useApi('/admin/media/folders');
  const folderList = folders.data?.folders || [];

  const refresh = () => {
    list.reload();
    folders.reload();
  };

  return (
    <>
      <Seo title="Pictures & files" noindex />
      <PageHeader
        title="Pictures & files"
        description="All pictures and videos used on your website. Pictures you upload are made smaller and faster automatically."
        actions={
          canWrite && (
            <>
              <Button variant="secondary" onClick={() => setVideoOpen(true)}>
                + Add a video link
              </Button>
              <Button onClick={() => setShowUpload((s) => !s)}>{showUpload ? 'Close upload box' : '↑ Upload pictures'}</Button>
            </>
          )
        }
      />
      {showUpload && canWrite && (
        <div className="card mb-5 p-4">
          <label className="label mb-3 max-w-xs">
            <span>Put them in this folder</span>
            <input className="input" list="media-folders" value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} placeholder="general" />
          </label>
          <datalist id="media-folders">
            {folderList.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <UploadZone folder={uploadFolder.trim() || 'general'} onUploaded={refresh} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" type="search" placeholder="Search by name or description" aria-label="Search pictures and files" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className="input w-auto" aria-label="Folder" value={folder} onChange={(e) => { setFolder(e.target.value); setPage(1); }}>
          <option value="">All folders</option>
          {folderList.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <select className="input w-auto" aria-label="Type of file" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
          <option value="">Pictures & videos</option>
          <option value="image">Pictures</option>
          <option value="video">Videos</option>
        </select>
      </div>

      {list.error ? (
        <AdminError error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingBlock />
      ) : list.data.items.length === 0 ? (
        <EmptyState title={q || folder || kind ? 'Nothing matches your search' : 'No pictures or files yet'} action={canWrite && !showUpload && <Button size="sm" onClick={() => setShowUpload(true)}>Upload pictures</Button>}>
          Upload real product screenshots, logos and cover pictures.
        </EmptyState>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {list.data.items.map((m) => (
              <li key={m._id}>
                <button type="button" onClick={() => setSelected(m)} className="card card-link block w-full overflow-hidden p-0 text-left">
                  <div className="aspect-[4/3] bg-sage">
                    {m.kind === 'video' ? (
                      <div className="grid h-full place-items-center text-3xl text-on-mint" aria-hidden="true">
                        ▶
                      </div>
                    ) : (
                      <Img src={m.variants?.[0]?.url || m.url} alt={m.alt || ''} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="px-3 py-2">
                    <span className="block truncate text-xs font-semibold">{m.originalName || m.filename || m.url}</span>
                    <span className="flex justify-between text-[11px] text-muted">
                      <span>{m.folder}</span>
                      {!m.alt && m.kind === 'image' && <span className="text-[#b25e09]">no description</span>}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />
        </>
      )}
      {selected && (
        <MediaDetail
          media={selected}
          folders={folderList}
          canWrite={canWrite}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            refresh();
          }}
        />
      )}
      {videoOpen && (
        <AddVideo
          folders={folderList}
          onClose={() => setVideoOpen(false)}
          onAdded={() => {
            setVideoOpen(false);
            refresh();
          }}
        />
      )}
    </>
  );
}

function MediaDetail({ media, folders, canWrite, onClose, onChanged }) {
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const [alt, setAlt] = useState(media.alt || '');
  const [folder, setFolder] = useState(media.folder || 'general');
  const [saving, setSaving] = useState(false);
  const absolute = media.url.startsWith('/') ? window.location.origin + media.url : media.url;

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/admin/media/${media._id}`, { alt, folder: folder.trim() || 'general' });
      toast.success('Saved');
      onChanged();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    const ok = await confirm({ title: 'Delete this file?', message: 'Any page that still uses it will show a broken picture. You can’t undo this.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/media/${media._id}`);
      toast.success('File deleted');
      onChanged();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(media.url);
      toast.success('Address copied');
    } catch {
      toast.error('Could not copy. Select the address and copy it yourself.');
    }
  };

  return (
    <Modal
      title="Picture or file details"
      onClose={onClose}
      size="lg"
      footer={
        canWrite && (
          <>
            <button className="btn btn-ghost mr-auto text-[#b42318]" onClick={remove}>
              Delete
            </button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={saving} onClick={save}>
              Save
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
        <div className="overflow-hidden rounded-xl border border-line bg-sage">
          {media.kind === 'video' ? (
            <a href={media.url} target="_blank" rel="noopener noreferrer" className="grid aspect-video place-items-center text-sm underline">
              Open video ↗
            </a>
          ) : (
            <Img src={media.url} alt={media.alt} className="max-h-[420px] w-full object-contain" />
          )}
        </div>
        <div className="grid content-start gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">File</dt>
            <dd className="truncate">{media.originalName || media.filename || '—'}</dd>
            {media.width && (
              <>
                <dt className="text-muted">Size</dt>
                <dd>
                  {media.width}×{media.height} · {formatBytes(media.size)}
                </dd>
              </>
            )}
            {media.variants?.length > 0 && (
              <>
                <dt className="text-muted">Sizes made for phones and screens</dt>
                <dd>{media.variants.map((v) => `${v.width}w`).join(', ')}</dd>
              </>
            )}
            <dt className="text-muted">Uploaded</dt>
            <dd>{timeAgo(media.createdAt)}</dd>
          </dl>
          <label className="label">
            <span>Address of this file</span>
            <div className="flex gap-2">
              <input className="input" readOnly value={media.url} onFocus={(e) => e.target.select()} />
              <Button variant="secondary" size="sm" onClick={copy}>
                Copy
              </Button>
            </div>
            <a href={absolute} target="_blank" rel="noopener noreferrer" className="text-xs font-normal text-moss underline">
              Open the file ↗
            </a>
          </label>
          <label className="label">
            <span>Description of the picture</span>
            <textarea className="input" rows={3} value={alt} onChange={(e) => setAlt(e.target.value)} disabled={!canWrite} placeholder="Say what the picture shows" />
            <small className="font-normal text-muted">Read aloud to people who can’t see the picture, and used by Google.</small>
          </label>
          <label className="label">
            <span>Folder</span>
            <input className="input" list="media-folders-detail" value={folder} onChange={(e) => setFolder(e.target.value)} disabled={!canWrite} />
            <datalist id="media-folders-detail">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </label>
        </div>
      </div>
    </Modal>
  );
}

function AddVideo({ folders, onClose, onAdded }) {
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const [form, setForm] = useState({ url: '', alt: '', folder: 'videos' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!/^https?:\/\//.test(form.url)) return setError('Paste the full video address. It starts with https://');
    setSaving(true);
    setError('');
    try {
      await api.post('/admin/media/video', { ...form, folder: form.folder.trim() || 'videos' });
      toast.success('Video added');
      onAdded();
    } catch (err) {
      onAuthErr(err);
      setError(err.fieldErrors?.url || err.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title="Add a video link" onClose={onClose} size="sm">
      <form onSubmit={submit} className="grid gap-4">
        <label className="label">
          <span>Video address</span>
          <input className={cx('input')} type="url" required placeholder="https://www.youtube.com/watch?v=…" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} aria-invalid={!!error} />
          <small className="font-normal text-muted">Copy the address from YouTube, Vimeo or Loom, or a link to a video file.</small>
        </label>
        <label className="label">
          <span>Name or short description</span>
          <input className="input" value={form.alt} onChange={(e) => setForm({ ...form, alt: e.target.value })} />
        </label>
        <label className="label">
          <span>Folder</span>
          <input className="input" list="video-folders" value={form.folder} onChange={(e) => setForm({ ...form, folder: e.target.value })} />
          <datalist id="video-folders">
            {folders.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </label>
        {error && (
          <p role="alert" className="text-sm text-[#b42318]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Add video
          </Button>
        </div>
      </form>
    </Modal>
  );
}
