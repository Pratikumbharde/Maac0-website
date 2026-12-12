import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider, ConfirmProvider, OptionsProvider, ToastProvider, useAuth } from './providers';
import AdminLayout, { firstAllowed } from './Layout';
import LoginPage from './LoginPage';
import ResourceManager from './ResourceManager';
import { Guard } from './guards';
import {
  blogConfig,
  caseStudiesConfig,
  categoriesConfig,
  demosConfig,
  integrationsConfig,
  pagesConfig,
  pricingConfig,
  productsConfig,
  solutionsConfig,
  testimonialsConfig,
} from './configs';
import Dashboard from './pages/Dashboard';
import ProductSections from './pages/ProductSections';
import MediaPage from './pages/Media';
import LeadsPage from './pages/Leads';
import SeoPage from './pages/SeoPage';
import NavigationPage from './pages/Navigation';
import UsersPage from './pages/Users';
import SettingsPage from './pages/Settings';
import AuditPage from './pages/Audit';

const RESOURCES = [productsConfig, categoriesConfig, demosConfig, solutionsConfig, integrationsConfig, pricingConfig, testimonialsConfig, caseStudiesConfig, blogConfig, pagesConfig];

function IndexRedirect() {
  const { can } = useAuth();
  return <Navigate to={`/admin/${firstAllowed(can)}`} replace />;
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <ToastProvider>
        <ConfirmProvider>
          <OptionsProvider>
            <Routes>
              <Route path="login" element={<LoginPage />} />
              <Route element={<AdminLayout />}>
                <Route index element={<IndexRedirect />} />
                <Route
                  path="dashboard"
                  element={
                    <Guard perm="dashboard:read">
                      <Dashboard />
                    </Guard>
                  }
                />
                {RESOURCES.map((cfg) => (
                  <Route key={cfg.key} path={`${cfg.key}/*`} element={<ResourceManager config={cfg} />} />
                ))}
                <Route
                  path="product-sections"
                  element={
                    <Guard perm="sections:read">
                      <ProductSections />
                    </Guard>
                  }
                />
                <Route path="media" element={<MediaPage />} />
                <Route path="leads" element={<LeadsPage />} />
                <Route path="seo" element={<SeoPage />} />
                <Route path="navigation" element={<NavigationPage />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="audit" element={<AuditPage />} />
                <Route path="features" element={<Navigate to="/admin/products" replace />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </OptionsProvider>
        </ConfirmProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-1 text-muted">This admin page does not exist.</p>
      <a href="/admin" className="btn btn-primary mt-4">
        Go to dashboard
      </a>
    </div>
  );
}
