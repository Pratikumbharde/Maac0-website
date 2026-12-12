import { Navigate, Route, Routes, useLocation } from 'react-router';
import { LoadingBlock } from '@/components/ui';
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
import ProjectsPage from './pages/Projects';
import SettingsPage from './pages/Settings';
import AuditPage from './pages/Audit';
import PagesAdmin from './builder/PagesAdmin';
import VisualEditor from './builder/VisualEditor';
import ThemeBuilder from './builder/ThemeBuilder';
import { MyProducts, PortalLayout, ProductForm } from './portal/Portal';
import { ReviewList, ReviewScreen } from './portal/Review';
import { PORTAL_HOME, isProductOwner } from './portal/shared';

const RESOURCES = [productsConfig, categoriesConfig, demosConfig, solutionsConfig, integrationsConfig, pricingConfig, testimonialsConfig, caseStudiesConfig, blogConfig];

function IndexRedirect() {
  const { can, user } = useAuth();
  if (isProductOwner(user)) return <Navigate to={PORTAL_HOME} replace />;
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
              {/* Product owner portal: simple layout without the admin sidebar */}
              <Route path="my-products" element={<PortalLayout />}>
                <Route index element={<MyProducts />} />
                <Route path=":id" element={<ProductForm />} />
              </Route>
              <Route
                path="builder/:ownerType/:id"
                element={
                  <RequireUser>
                    <VisualEditor />
                  </RequireUser>
                }
              />
              <Route
                path="theme"
                element={
                  <RequireUser>
                    <ThemeBuilder />
                  </RequireUser>
                }
              />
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
                <Route path="reviews" element={<ReviewList />} />
                <Route path="reviews/:id" element={<ReviewScreen />} />
                <Route path="projects" element={<ProjectsPage />} />
                <Route path="pages/*" element={<PagesAdmin />} />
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

/** Session check for full-screen routes that live outside the admin layout. */
function RequireUser({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock className="min-h-screen" label="Checking that you are signed in…" />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  if (isProductOwner(user)) return <Navigate to={PORTAL_HOME} replace />;
  return children;
}

function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-1 text-muted">This admin page does not exist. Use the menu on the left to find what you need.</p>
      <a href="/admin" className="btn btn-primary mt-4">
        Go to dashboard
      </a>
    </div>
  );
}
