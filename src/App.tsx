import React, { Suspense, lazy } from "react";
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from "react-router-dom";
import { isAuthed, logout } from "./lib/auth";
import { ensurePermissionInfo, getFirstAllowedWorkbenchPath, getPermissionInfo, hasModulePermission } from "./lib/permission";
import { resolveWorkbenchNav } from "./lib/workbenchNav";
import { loadWorkbenchRouteModule } from "./lib/workbenchRouteModules";
import { LoginPage } from "./pages/LoginPage";

const AppLayout = lazy(() => loadWorkbenchRouteModule("layout"));
const WorkbenchGeneratePage = lazy(() => loadWorkbenchRouteModule("generate"));
const WorkbenchBacktestPage = lazy(() => loadWorkbenchRouteModule("backtest"));
const WorkbenchLivePage = lazy(() => loadWorkbenchRouteModule("live"));
const WorkbenchReviewPage = lazy(() => loadWorkbenchRouteModule("review"));
const WorkbenchSystemPage = lazy(() => loadWorkbenchRouteModule("system"));
const WorkbenchSettingsPage = lazy(() => loadWorkbenchRouteModule("settings"));
const WorkbenchWorkflowPage = lazy(() => loadWorkbenchRouteModule("workflow"));

const basename = import.meta.env.VITE_APP_BASE || "/web";

function AuthGate() {
  const location = useLocation();
  const pathname = location.pathname || "/";
  const [state, setState] = React.useState<"loading" | "ready" | "error">(() => (getPermissionInfo() ? "ready" : "loading"));
  const [error, setError] = React.useState("");

  if (!isAuthed()) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  React.useEffect(() => {
    if (getPermissionInfo()) {
      setState("ready");
      setError("");
      return;
    }
    let cancelled = false;
    setState("loading");
    setError("");
    ensurePermissionInfo()
      .then(() => {
        if (!cancelled) {
          setState("ready");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "权限信息加载失败");
          setState("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "loading") {
    return <RouteFallback text="权限加载中..." />;
  }

  if (state === "error") {
    return (
      <div className="route-loading-mask visible">
        <div className="route-loading-card">
          <div className="route-loading-text">{error || "权限信息加载失败"}</div>
          <div className="actions center">
            <button
              type="button"
              className="btn light"
              onClick={() => {
                logout();
                window.location.href = `${import.meta.env.VITE_APP_BASE || "/web"}/login`;
              }}
            >
              重新登录
            </button>
          </div>
        </div>
      </div>
    );
  }

  const nav = resolveWorkbenchNav(pathname);
  const firstAllowedPath = getFirstAllowedWorkbenchPath();
  if (!firstAllowedPath) {
    return <PermissionError text="当前用户未配置可用菜单权限，请联系管理员" />;
  }
  if (nav && !hasModulePermission(nav.moduleId)) {
    return <Navigate to={firstAllowedPath} replace />;
  }

  return <Outlet />;
}

function RouteFallback({ text = "页面加载中..." }: { text?: string }) {
  return (
    <div className="route-loading-mask visible">
      <div className="route-loading-card">
        <div className="route-loading-spinner" />
        <div className="route-loading-text">{text}</div>
      </div>
    </div>
  );
}

function PermissionError({ text }: { text: string }) {
  return (
    <div className="route-loading-mask visible">
      <div className="route-loading-card">
        <div className="route-loading-text">{text}</div>
        <div className="actions center">
          <button
            type="button"
            className="btn light"
            onClick={() => {
              logout();
              window.location.href = `${import.meta.env.VITE_APP_BASE || "/web"}/login`;
            }}
          >
            重新登录
          </button>
        </div>
      </div>
    </div>
  );
}

function HomeRedirect() {
  const firstAllowedPath = getFirstAllowedWorkbenchPath();
  if (!firstAllowedPath) {
    return <PermissionError text="当前用户未配置可用菜单权限，请联系管理员" />;
  }
  return <Navigate to={firstAllowedPath} replace />;
}

function ModuleRedirect({ preferredPath }: { preferredPath: string }) {
  const firstAllowedPath = getFirstAllowedWorkbenchPath();
  const nav = resolveWorkbenchNav(preferredPath);
  if (!nav || !firstAllowedPath) {
    return <PermissionError text="当前用户未配置可用菜单权限，请联系管理员" />;
  }
  return <Navigate to={hasModulePermission(nav.moduleId) ? preferredPath : firstAllowedPath} replace />;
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
            { index: true, element: <HomeRedirect /> },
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
              path: "settings",
              element: (
                <Suspense fallback={<RouteFallback />}>
                  <WorkbenchSettingsPage />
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
            { path: "dashboard", element: <ModuleRedirect preferredPath="/system" /> },
            { path: "selection", element: <ModuleRedirect preferredPath="/live" /> },
            { path: "strategy-generate", element: <ModuleRedirect preferredPath="/generate" /> },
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
