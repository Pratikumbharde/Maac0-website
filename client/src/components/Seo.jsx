/**
 * Per-page metadata using React 19's native <title>/<meta>/<link> hoisting.
 * In production Express also injects the same tags into the HTML for crawlers (server/src/seo).
 */
export default function Seo({ title, description, image, canonical, noindex, jsonLd, siteName = 'MAAC0', type = 'website' }) {
  const fullTitle = title ? `${title} | ${siteName}` : siteName;
  const url = canonical || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined);
  const img = image && typeof window !== 'undefined' && image.startsWith('/') ? window.location.origin + image : image;
  const ld = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean) : [];
  return (
    <>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      {noindex && <meta name="robots" content="noindex,nofollow" />}
      {url && <link rel="canonical" href={url} />}
      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      {description && <meta property="og:description" content={description} />}
      {url && <meta property="og:url" content={url} />}
      {img && <meta property="og:image" content={img} />}
      <meta name="twitter:card" content={img ? 'summary_large_image' : 'summary'} />
      {ld.map((obj, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(obj).replace(/</g, '\\u003c') }} />
      ))}
    </>
  );
}
