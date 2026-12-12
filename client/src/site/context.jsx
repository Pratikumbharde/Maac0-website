import { createContext, useContext, useMemo } from 'react';
import { useApi } from '@/lib/hooks';

const SiteContext = createContext(null);

/** Structural fallback navigation (routes only, no product content) used until the CMS navigation is configured. */
const FALLBACK_HEADER = [
  { label: 'Products', url: '/products', mega: 'products', children: [] },
  { label: 'Solutions', url: '/solutions', mega: 'solutions', children: [] },
  { label: 'Demos', url: '/demos', mega: 'none', children: [] },
  { label: 'Integrations', url: '/integrations', mega: 'none', children: [] },
  { label: 'Pricing', url: '/pricing', mega: 'none', children: [] },
  { label: 'Resources', url: '/resources', mega: 'none', children: [] },
];

export function SiteProvider({ children }) {
  const { data, error, loading, reload } = useApi('/public/bootstrap');
  const value = useMemo(() => {
    const settings = data?.settings || {};
    const navigation = data?.navigation || {};
    return {
      loading,
      error,
      reload,
      settings,
      siteName: settings.siteName || 'MAA0',
      header: navigation.header?.length ? navigation.header : FALLBACK_HEADER,
      headerCta: navigation.headerCta?.label ? navigation.headerCta : { label: 'Book a demo', url: '/contact?type=demo' },
      footer: navigation.footer || [],
      categories: data?.categories || [],
      megaProducts: data?.megaProducts || [],
      solutions: data?.solutions || [],
    };
  }, [data, error, loading, reload]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);
