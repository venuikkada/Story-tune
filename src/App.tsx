import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { Layout } from "./components/Layout";
import { Spinner } from "./components/ui";
import { AuthProvider, useAuth } from "./lib/auth";
import { I18nProvider } from "./lib/i18n";
import { Home } from "./pages/Home";

// Pages are loaded only when opened – keeps the first load small on cheap phones.
const Login = lazy(() => import("./pages/auth/Login"));
const Signup = lazy(() => import("./pages/auth/Signup"));
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
const Wizard = lazy(() => import("./pages/wizard/Wizard"));
const Account = lazy(() => import("./pages/Account"));
const OrderPage = lazy(() => import("./pages/OrderPage"));
const SongPage = lazy(() => import("./pages/SongPage"));
const SharePage = lazy(() => import("./pages/SharePage"));
const LyricsCard = lazy(() => import("./pages/LyricsCard"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders"));
const AdminOrder = lazy(() => import("./pages/admin/AdminOrder"));

function RequireUser({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isAdmin, loading, profile } = useAuth();
  if (loading || (user && profile?.id !== user.id)) return <Spinner />;
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="container narrow page center">
      <h1>Page not found</h1>
      <p className="muted">This link may be old or mistyped.</p>
      <a className="btn btn-primary" href="/">
        Go to home
      </a>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="login" element={<Login />} />
                <Route path="signup" element={<Signup />} />
                <Route path="forgot-password" element={<ForgotPassword />} />
                <Route path="reset-password" element={<ResetPassword />} />
                <Route path="create" element={<Wizard />} />
                <Route path="create/:orderId" element={<RequireUser><Wizard /></RequireUser>} />
                <Route path="account" element={<RequireUser><Account /></RequireUser>} />
                <Route path="order/:id" element={<RequireUser><OrderPage /></RequireUser>} />
                <Route path="song/:id" element={<RequireUser><SongPage /></RequireUser>} />
                <Route path="s/:token" element={<SharePage />} />
                <Route path="card/:token" element={<LyricsCard />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="terms" element={<Terms />} />
                <Route path="admin" element={<RequireAdmin><AdminDashboard /></RequireAdmin>} />
                <Route path="admin/orders" element={<RequireAdmin><AdminOrders /></RequireAdmin>} />
                <Route path="admin/orders/:id" element={<RequireAdmin><AdminOrder /></RequireAdmin>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
