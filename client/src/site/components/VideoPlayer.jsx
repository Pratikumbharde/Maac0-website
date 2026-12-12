import { toEmbedUrl } from '@/lib/format';
import Markdown from './Markdown';

/** YouTube/Vimeo/Loom embed, or a native <video> for direct files. Transcript in <details>. */
export default function VideoPlayer({ url, poster, title = 'Product video', caption, transcript }) {
  if (!url) return null;
  const embed = toEmbedUrl(url);
  return (
    <figure className="m-0">
      <div className="overflow-hidden rounded-3xl border border-white bg-black shadow-[var(--shadow-float)]">
        {embed ? (
          <iframe
            src={embed}
            title={title}
            className="aspect-video w-full"
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <video className="aspect-video w-full" controls preload="metadata" poster={poster || undefined}>
            <source src={url} />
            Your browser does not support embedded video. <a href={url}>Download the video</a>.
          </video>
        )}
      </div>
      {caption && <figcaption className="mt-2.5 text-center text-[12px] text-muted">{caption}</figcaption>}
      {transcript && (
        <details className="mt-3 rounded-2xl border border-line bg-panel p-4">
          <summary className="cursor-pointer text-[14px] font-semibold">Read transcript</summary>
          <Markdown text={transcript} className="mt-3 text-[14px]" />
        </details>
      )}
    </figure>
  );
}
