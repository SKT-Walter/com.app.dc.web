import { NavLink, Outlet, useLocation } from "react-router-dom";
import { logout } from "../lib/auth";

const navItems = [
  { path: "/generate", label: "策略生成", title: "输入策略逻辑，发起生成、编译和回测链路。" },
  { path: "/backtest", label: "回测验证", title: "查看回测任务、报告结果和发布记录。" },
  { path: "/live", label: "实盘运行", title: "查看当前选择、运行策略，以及上线下线动作。" },
  { path: "/review", label: "复盘报告", title: "查看日末复盘、昨日系统报告和当前运行报告。" },
  { path: "/system", label: "系统状态", title: "查看系统概览、模块健康度和错误日志。" },
];

function resolveMeta(pathname: string) {
  const hit = navItems.find((item) => pathname.startsWith(item.path));
  return hit ?? navItems[0];
}

export function AppLayout() {
  const location = useLocation();
  const meta = resolveMeta(location.pathname);

  const handleLogout = () => {
    logout();
    window.location.href = `${import.meta.env.VITE_APP_BASE || "/web"}/login`;
  };

  return (
    <div className="app-shell">
      <aside className="desktop-sidebar">
        <div className="side-brand">
          量化策略工作台
          <small>DC Strategy Workbench</small>
        </div>
        <nav className="side-nav">
          {navItems.map((item) => (
            <NavLink key={item.path} to={item.path} className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}>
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
              <NavLink key={item.path} to={item.path} className={({ isActive }) => `mobile-nav-link${isActive ? " active" : ""}`}>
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
              <span className="tag blue">GW 固定 POST</span>
              <span className="tag green">后端统一 WorkbenchService</span>
              <span className="tag purple">前端按 v20 页面实现</span>
            </div>
          </div>
          <div className="user-actions">
            <span className="user-name">admin</span>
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
