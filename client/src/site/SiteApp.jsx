import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router';
import { api } from '@/lib/api';
import { LoadingBlock } from '@/components/ui';
import { SiteProvider } from './context';
import Header from './layout/Header';
import Footer from './layout/Footer';
import './site.css';

const DynamicPage = lazy(() => import('./pages/DynamicPage'));
const Preview = lazy(() => import('./pages/Preview'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Category = lazy(() => import('./pages/Category'));
const DemoDetail = lazy(() => import('./pages/DemoDetail'));
const SolutionDetail = lazy(() => import('./pages/SolutionDetail'));
const IntegrationDetail = lazy(() => import('./pages/IntegrationDetail'));
const ResourceDetail = lazy(() => import('./pages/ResourceDetail'));
const CaseStudyDetail = lazy(() => import('./pages/CaseStudyDetail'));

function RouteEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname !== '/__preview') api.post('/public/track', { path: pathname }).catch(() => {});
  }, [pathname]);
  // In-page anchors (e.g. "#request-demo"); retry briefly while lazy content renders.
  useEffect(() => {
    if (!hash) return;
    let tries = 0;
    const t = setInterval(() => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el || ++tries > 20) {
        clearInterval(t);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
    return () => clearInterval(t);
  }, [hash, pathname]);
  return null;
}

export default function SiteApp() {
  return (
    <SiteProvider>
      <RouteEffects />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-lime focus:px-4 focus:py-2 focus:text-on-lime">
        Skip to content
      </a>
      <Header />
      <main id="main" className="min-h-[60vh]">
        <Suspense fallback={<LoadingBlock className="min-h-[60vh]" />}>
          <Routes>
            {/* Detail pages have their own layouts; every other address is a builder page. */}
            <Route path="products/:slug" element={<ProductDetail />} />
            <Route path="categories/:slug" element={<Category />} />
            <Route path="demo/:slug" element={<DemoDetail />} />
            <Route path="solutions/:slug" element={<SolutionDetail />} />
            <Route path="integrations/:slug" element={<IntegrationDetail />} />
            <Route path="resources/:slug" element={<ResourceDetail />} />
            <Route path="case-studies/:slug" element={<CaseStudyDetail />} />
            <Route path="__preview" element={<Preview />} />
            <Route index element={<DynamicPage />} />
            <Route path="*" element={<DynamicPage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </SiteProvider>
  );
}
