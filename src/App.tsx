import { Suspense, lazy } from "react";
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from "react-router-dom";
import { LoginPage } from "./pages/LoginPage";
import { isAuthed } from "./lib/auth";

const AppLayout = lazy(() => import("./layout/AppLayout").then((module) => ({ default: module.AppLayout })));
const WorkbenchGeneratePage = lazy(() =>
  import("./pages/workbench/GeneratePage").then((module) => ({ default: module.WorkbenchGeneratePage })),
);
const WorkbenchBacktestPage = lazy(() =>
  import("./pages/workbench/BacktestPage").then((module) => ({ default: module.WorkbenchBacktestPage })),
);
const WorkbenchLivePage = lazy(() =>
  import("./pages/workbench/LivePage").then((module) => ({ default: module.WorkbenchLivePage })),
);
const WorkbenchReviewPage = lazy(() =>
  import("./pages/workbench/ReviewPage").then((module) => ({ default: module.WorkbenchReviewPage })),
);
const WorkbenchSystemPage = lazy(() =>
  import("./pages/workbench/SystemPage").then((module) => ({ default: module.WorkbenchSystemPage })),
);
const WorkbenchWorkflowPage = lazy(() =>
  import("./pages/workbench/WorkflowPage").then((module) => ({ default: module.WorkbenchWorkflowPage })),
);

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
