import { Suspense, lazy } from "react";
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from "react-router-dom";
import { LoginPage } from "./pages/LoginPage";
import { isAuthed } from "./lib/auth";
import { loadWorkbenchRouteModule } from "./lib/workbenchRouteModules";

const AppLayout = lazy(() => loadWorkbenchRouteModule("layout"));
const WorkbenchGeneratePage = lazy(() => loadWorkbenchRouteModule("generate"));
const WorkbenchBacktestPage = lazy(() => loadWorkbenchRouteModule("backtest"));
const WorkbenchLivePage = lazy(() => loadWorkbenchRouteModule("live"));
const WorkbenchReviewPage = lazy(() => loadWorkbenchRouteModule("review"));
const WorkbenchSystemPage = lazy(() => loadWorkbenchRouteModule("system"));
const WorkbenchWorkflowPage = lazy(() => loadWorkbenchRouteModule("workflow"));

const basename = import.meta.env.VITE_APP_BASE || "/web";

function AuthGate() {
  const location = useLocation();
  if (!isAuthed()) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

function RouteFallback() {
  return (
    <div className="route-loading-mask visible">
      <div className="route-loading-card">
        <div className="route-loading-spinner" />
        <div className="route-loading-text">页面加载中...</div>
      </div>
    </div>
  );
}

const router = createBrowserRouter(
  [
    { path: "/login", element: <LoginPage /> },
    {
      element: <AuthGate />,
      children: [
        {
          path: "/",
          element: (
            <Suspense fallback={<RouteFallback />}>
              <AppLayout />
            </Suspense>
          ),
          children: [
            { index: true, element: <Navigate to="live" replace /> },
            {
              path: "generate",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchGeneratePage />
                </Suspense>
              ),
            },
            {
              path: "backtest",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchBacktestPage />
                </Suspense>
              ),
            },
            {
              path: "live",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchLivePage />
                </Suspense>
              ),
            },
            {
              path: "review",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchReviewPage />
                </Suspense>
              ),
            },
            {
              path: "system",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchSystemPage />
                </Suspense>
              ),
            },
            {
              path: "workflow",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchWorkflowPage />
                </Suspense>
              ),
            },
            { path: "dashboard", element: <Navigate to="/system" replace /> },
            { path: "selection", element: <Navigate to="/live" replace /> },
            { path: "strategy-generate", element: <Navigate to="/generate" replace /> },
          ],
        },
      ],
    },
  ],
  { basename },
);

export default function App() {
  return <RouterProvider router={router} />;
}
