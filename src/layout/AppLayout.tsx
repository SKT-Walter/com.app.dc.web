import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { getAuthedSession, logout } from "../lib/auth";
import { fetchSubscribedSymbols } from "../lib/workbenchApi";
import { preloadWorkbenchCoreRoutes, preloadWorkbenchRouteByPath } from "../lib/workbenchRouteModules";

const navItems = [
  { path: "/generate", label: "策略生成", title: "输入策略想法，查看生成结果、编译状态、回测任务与处理进度。" },
  { path: "/backtest", label: "回测验证", title: "查看当天回测任务、发布记录，并通过弹窗查看回测报告。" },
  { path: "/live", label: "实盘运行", title: "查看当前实盘选择、已上线与已下线策略，以及今日运行情况。" },
  { path: "/review", label: "复盘报告", title: "查看最近复盘结果，以及昨日和当前的系统运行报告。" },
  { path: "/system", label: "系统状态", title: "查看系统概况、模块运行状态和当天错误日志。" },
  { path: "/workflow", label: "策略进化工作流", title: "集中查看策略生成改进、Near-pass 修复、自动发布与实盘升级的完整闭环。" },
];

function resolveMeta(pathname: string) {
  return navItems.find((item) => pathname.startsWith(item.path)) ?? navItems[0];
}

export function AppLayout() {
  const location = useLocation();
  const meta = useMemo(() => resolveMeta(location.pathname), [location.pathname]);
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
              void preloadWorkbenchCoreRoutes();
            }
          }, { timeout: 1800 })
        : window.setTimeout(() => {
            if (!cancelled) {
              void preloadWorkbenchCoreRoutes();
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
  }, []);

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

  const showSymbols = !location.pathname.startsWith("/review") && !location.pathname.startsWith("/system");

  return (
    <div className="app-shell">
      <aside className="desktop-sidebar">
        <div className="side-brand">
          量化策略工作台
        </div>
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
            <h1>{meta.label}</h1>
            <p>{meta.title}</p>
            <div className="quick">
              {showSymbols && symbols.length > 0 ? <span className="tag purple">当前已订阅品种：{symbols.join(" / ")}</span> : null}
            </div>
          </div>
          <div className="user-actions">
            <span className="user-name">{session?.user_name || session?.user_id || "admin"}</span>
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
