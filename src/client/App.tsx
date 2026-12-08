import { lazy, Suspense, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./lib/app-state";
import { AppShell } from "./layout/AppShell";
import { Dashboard } from "./pages/Dashboard";
import { PageSkeleton } from "./components/ui";
import { publicUrl } from "./lib/api";

const Projects = lazy(() => import("./pages/Projects").then((m) => ({ default: m.Projects })));
const NewProject = lazy(() => import("./pages/NewProject").then((m) => ({ default: m.NewProject })));
const IdentityLibrary = lazy(() => import("./pages/IdentityLibrary").then((m) => ({ default: m.IdentityLibrary })));
const DeliveryCenter = lazy(() => import("./pages/DeliveryCenter").then((m) => ({ default: m.DeliveryCenter })));
const SettingsPage = lazy(() => import("./pages/Settings").then((m) => ({ default: m.SettingsPage })));
const ProjectWorkspace = lazy(() => import("./project/ProjectWorkspace").then((m) => ({ default: m.ProjectWorkspace })));

function Ready({ children }: { children: ReactNode }) {
  const { ready, fatal } = useApp();
  if (fatal) return <div className="flex min-h-dvh items-center justify-center p-6"><div className="glass max-w-md p-6 text-sm"><img src={publicUrl("brand/ck-logo.svg")} alt="" className="mb-4 size-10" /><h1 className="mb-2 font-display text-lg">Armazenamento indisponível</h1><p className="text-fg-2">{fatal}</p></div></div>;
  if (!ready) return <div className="flex min-h-dvh items-center justify-center"><img src={publicUrl("brand/ck-logo.svg")} alt="Carregando" className="size-16 animate-pulse" /></div>;
  return <>{children}</>;
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10 md:px-8"><PageSkeleton /></div>}>{children}</Suspense>;
}

export function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Routes>
          <Route element={<Ready><AppShell /></Ready>}>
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
      </HashRouter>
    </AppProvider>
  );
}
