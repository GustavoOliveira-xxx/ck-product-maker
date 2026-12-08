import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppProvider, useApp } from "./lib/app-state";
import { AppShell } from "./layout/AppShell";
import { AuthPage } from "./pages/AuthPage";
import { Dashboard } from "./pages/Dashboard";
import { PageSkeleton } from "./components/ui";

const Projects = lazy(() => import("./pages/Projects").then((m) => ({ default: m.Projects })));
const NewProject = lazy(() => import("./pages/NewProject").then((m) => ({ default: m.NewProject })));
const IdentityLibrary = lazy(() => import("./pages/IdentityLibrary").then((m) => ({ default: m.IdentityLibrary })));
const DeliveryCenter = lazy(() => import("./pages/DeliveryCenter").then((m) => ({ default: m.DeliveryCenter })));
const SettingsPage = lazy(() => import("./pages/Settings").then((m) => ({ default: m.SettingsPage })));
const ProjectWorkspace = lazy(() => import("./project/ProjectWorkspace").then((m) => ({ default: m.ProjectWorkspace })));

function Protected({ children }: { children: ReactNode }) {
  const { user, ready } = useApp();
  const loc = useLocation();
  if (!ready) return <div className="flex min-h-dvh items-center justify-center"><img src="/brand/ck-logo.svg" alt="Carregando" className="size-16 animate-pulse" /></div>;
  if (!user) return <Navigate to="/entrar" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10 md:px-8"><PageSkeleton /></div>}>{children}</Suspense>;
}

function Login() {
  const { user, ready } = useApp();
  if (ready && user) return <Navigate to="/" replace />;
  return <AuthPage />;
}

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/entrar" element={<Login />} />
          <Route element={<Protected><AppShell /></Protected>}>
            <Route index element={<Dashboard />} />
            <Route path="projetos" element={<Lazy><Projects /></Lazy>} />
            <Route path="novo" element={<Lazy><NewProject /></Lazy>} />
            <Route path="identidades" element={<Lazy><IdentityLibrary /></Lazy>} />
            <Route path="entrega" element={<Lazy><DeliveryCenter /></Lazy>} />
            <Route path="configuracoes" element={<Lazy><SettingsPage /></Lazy>} />
            <Route path="projetos/:id/*" element={<Lazy><ProjectWorkspace /></Lazy>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
