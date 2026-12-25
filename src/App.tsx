import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Header } from "./components/Header";
import { InstallPwa } from "./components/InstallPwa";
import { useSessionBridge, SessionProvider } from "./lib/clerk-bridge";
import { PreferencesProvider } from "./lib/i18n";
import { ADMIN_EMAIL } from "./lib/auth-client";
import "./theme.css";

const Landing = lazy(() => import("./views/Landing").then((m) => ({ default: m.Landing })));
const Auth = lazy(() => import("./views/Auth").then((m) => ({ default: m.Auth })));
const Dashboard = lazy(() => import("./views/Dashboard").then((m) => ({ default: m.Dashboard })));

function PageSpinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-gold-500 border-t-transparent" />
    </div>
  );
}

export default function App() {
  return (
    <PreferencesProvider>
      <SessionProvider>
        <BrowserRouter>
          <AppFrame />
          <SpeedInsights />
          <Analytics />
        </BrowserRouter>
      </SessionProvider>
    </PreferencesProvider>
  );
}

function AppFrame() {
  const location = useLocation();
  const pageTone =
    location.pathname === "/dashboard"
      ? "page-dashboard"
      : location.pathname === "/auth"
        ? "page-auth"
        : "page-landing";

  return (
    <div className={`app-shell ${pageTone} flex min-h-screen flex-col`}>
      <div className="anime-skyline" aria-hidden="true" />
      <Header />
      <InstallPwa />
      <main className="relative z-10 flex-1">
        <Suspense fallback={<PageSpinner />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/dashboard" element={<DashboardGate />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

function DashboardGate() {
  return (
    <RequireAuth>
      <Dashboard />
    </RequireAuth>
  );
}

/**
 * Auth gate — Clerk session when Clerk keys are configured, otherwise the
 * self-hosted Better Auth session (HttpOnly cookie based). Shape comes from
 * useSessionBridge so this component is provider-agnostic.
 */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { session, isPending } = useSessionBridge();
  if (isPending) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-gold-500 border-t-transparent" />
      </div>
    );
  }
  if (!session || session.email.trim().toLowerCase() !== ADMIN_EMAIL) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}
