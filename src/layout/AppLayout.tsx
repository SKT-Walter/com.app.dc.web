import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigation } from "react-router-dom";
import { getAuthedSession, logout } from "../lib/auth";
import { getAllowedWorkbenchNavItems } from "../lib/permission";
import { fetchSubscribedSymbols } from "../lib/workbenchApi";
import { preloadWorkbenchCoreRoutes, preloadWorkbenchRouteByPath } from "../lib/workbenchRouteModules";

export function AppLayout() {
  const location = useLocation();
  const navigation = useNavigation();
  const navItems = getAllowedWorkbenchNavItems();
  const meta = useMemo(
    () => navItems.find((item) => location.pathname.startsWith(item.path)) ?? navItems[0],
    [location.pathname, navItems],
  );
  const session = useMemo(() => getAuthedSession(), []);
  const [symbols, setSymbols] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchSubscribedSymbols(undefined, 200)
      .then((items) => {
        if (!cancelled) {
          setSymbols(items);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const idleHandle =
      typeof window !== "undefined" && typeof idleWindow.requestIdleCallback === "function"
        ? idleWindow.requestIdleCallback(() => {
            if (!cancelled) {
              void preloadWorkbenchCoreRoutes(navItems.map((item) => item.routeKey));
            }
          }, { timeout: 1800 })
        : window.setTimeout(() => {
            if (!cancelled) {
              void preloadWorkbenchCoreRoutes(navItems.map((item) => item.routeKey));
            }
          }, 500);
    return () => {
      cancelled = true;
      if (typeof idleHandle === "number") {
        if (typeof idleWindow.cancelIdleCallback === "function" && typeof idleWindow.requestIdleCallback === "function") {
          idleWindow.cancelIdleCallback(idleHandle);
        } else {
          window.clearTimeout(idleHandle);
        }
      }
    };
  }, [navItems]);

  const handleLogout = () => {
    logout();
    window.location.href = `${import.meta.env.VITE_APP_BASE || "/web"}/login`;
  };

  const handlePreloadRoute = (path: string) => {
    if (location.pathname.startsWith(path)) {
      return;
    }
    void preloadWorkbenchRouteByPath(path);
  };

  const showSymbols = !location.pathname.startsWith("/review")
    && !location.pathname.startsWith("/system")
    && !location.pathname.startsWith("/settings");
  const routeLoading = navigation.state !== "idle";

  return (
    <div className="app-shell">
      {routeLoading ? (
        <div className="app-status-banner">
          <div className="app-status-banner-inner">
            <div className="route-loading-spinner app-status-spinner" />
            <div className="app-status-copy">
              <strong>页面切换中...</strong>
              <span>正在准备页面内容，请稍候。</span>
            </div>
          </div>
        </div>
      ) : null}
      <aside className="desktop-sidebar">
        <div className="side-brand">量化策略工作台</div>
        <nav className="side-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              onMouseEnter={() => handlePreloadRoute(item.path)}
              onFocus={() => handlePreloadRoute(item.path)}
              onTouchStart={() => handlePreloadRoute(item.path)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <header className="mobile-header">
        <div className="mobile-header-inner">
          <div className="mobile-top">
            <div className="mobile-brand">量化策略工作台</div>
            <button type="button" className="btn light" onClick={handleLogout}>
              退出
            </button>
          </div>
          <nav className="mobile-nav">
            {navItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => `mobile-nav-link${isActive ? " active" : ""}`}
                onMouseEnter={() => handlePreloadRoute(item.path)}
                onFocus={() => handlePreloadRoute(item.path)}
                onTouchStart={() => handlePreloadRoute(item.path)}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="main">
        <div className="page-top">
          <div>
            <h1>{meta?.label ?? ""}</h1>
            <p>{meta?.title ?? ""}</p>
            <div className="quick">
              {showSymbols && symbols.length > 0 ? <span className="tag purple">当前已订阅品种：{symbols.join(" / ")}</span> : null}
            </div>
          </div>
          <div className="user-actions">
            <span className="user-name">{session?.name || session?.user_name || session?.user_id || "admin"}</span>
            <button type="button" className="btn light" onClick={handleLogout}>
              退出
            </button>
          </div>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
