import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router';
import { LoadingBlock } from '@/components/ui';
import './index.css';

// Public site and admin CMS are separate bundles.
const SiteApp = lazy(() => import('./site/SiteApp.jsx'));
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));
const AccountApp = lazy(() => import('./admin/account/AccountApp.jsx'));

// Restore saved theme before first paint.
try {
  if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark');
} catch {
  /* storage unavailable */
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<LoadingBlock className="min-h-screen" />}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/account/*" element={<AccountApp />} />
          <Route path="/*" element={<SiteApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
