import Seo from '@/components/Seo';
import { useSite } from '../context';

/**
 * Seo with CMS fallbacks: entity seo fields → given title/description → site defaults.
 */
export default function PageSeo({ seo = {}, title, description, image, jsonLd, type, noindex }) {
  const { settings, siteName } = useSite();
  const d = settings.seo || {};
  return (
    <Seo
      siteName={siteName}
      title={seo.title || title || d.defaultTitle}
      description={seo.description || description || d.defaultDescription}
      image={seo.ogImage || image || d.ogImage}
      canonical={seo.canonical ? (seo.canonical.startsWith('/') ? window.location.origin + seo.canonical : seo.canonical) : undefined}
      noindex={noindex || seo.noindex}
      jsonLd={jsonLd}
      type={type}
    />
  );
}

export const breadcrumbLd = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: it.label,
    ...(it.to && { item: window.location.origin + it.to }),
  })),
});
