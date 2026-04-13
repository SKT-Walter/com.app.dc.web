import { NavLink, Outlet } from "react-router-dom";
import { useI18n, type Locale } from "../lib/i18n";
import { logout } from "../lib/auth";

const menuDefs = [
  ["/dashboard", "app.menu.dashboard"],
  ["/selection", "app.menu.selection"],
  ["/backtest", "app.menu.backtest"],
  ["/review", "app.menu.review"],
  ["/strategy-generate", "app.menu.strategyGenerate"],
] as const;

export function AppLayout() {
  const { t, locale, setLocale } = useI18n();
  const logoutText = locale === "en-US" ? "Logout" : "退出登录";

  return (
    <div className="app-shell top-nav-layout">
      <header className="top-nav">
        <div className="top-nav-left">
          <span className="brand-mark" aria-hidden="true">DC</span>
          <span className="brand-text">
            <strong>Strategy</strong>
            <small>Decision Engine</small>
          </span>
        </div>
        <nav className="top-nav-menu">
          {menuDefs.map(([path, key]) => (
            <NavLink key={path} to={path} className="top-nav-link">
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <div className="top-nav-right">
          <span className="badge">{t("app.badge.gateway")}</span>
          <span className="badge muted">{t("app.badge.servers")}</span>
          <button
            type="button"
            className="top-nav-logout"
            onClick={() => {
              logout();
              window.location.href = `${import.meta.env.VITE_APP_BASE || "/web"}/login`;
            }}
          >
            {logoutText}
          </button>
          <select
            className="lang-select"
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
          >
            <option value="zh-CN">{t("app.lang.zh")}</option>
            <option value="en-US">{t("app.lang.en")}</option>
          </select>
        </div>
      </header>

      <main className="main-content full-width">
        <Outlet />
      </main>
    </div>
  );
}
