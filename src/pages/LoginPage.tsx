import { useMemo, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { isAuthed, loginByPassword } from "../lib/auth";

export function LoginPage() {
  const { locale } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [focusField, setFocusField] = useState<"username" | "password" | "">("");

  const text = useMemo(() => {
    if (locale === "en-US") {
      return {
        title: "Access Console",
        subtitle: "Sign in to open DC Strategy Engine",
        username: "Username",
        password: "Password",
        submit: "Sign In",
        processing: "Signing In...",
        error: "Invalid username or password",
        show: "Show",
        hide: "Hide",
        caps: "CapsLock is on",
      };
    }
    return {
      title: "访问控制台",
      subtitle: "登录后进入 DC 策略引擎",
      username: "账号",
      password: "密码",
      submit: "登录",
      processing: "登录中...",
      error: "账号或密码错误",
      show: "显示",
      hide: "隐藏",
      caps: "大写锁定已开启",
    };
  }, [locale]);

  if (isAuthed()) {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/dashboard";
    return <Navigate to={from} replace />;
  }

  const mascotState = focusField === "password" || submitting ? "avoid" : focusField === "username" ? "peek" : "idle";

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setError("");

    await new Promise((resolve) => setTimeout(resolve, 380));
    const ok = loginByPassword(username, password);
    if (!ok) {
      setError(text.error);
      setShake(true);
      setTimeout(() => setShake(false), 420);
      setSubmitting(false);
      return;
    }
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/dashboard";
    navigate(from, { replace: true });
  };

  return (
    <div className="login-shell">
      <div className="login-bg-grid" />
      <div className="login-bg-scan" />
      <section className={`login-card ${shake ? "shake" : ""}`}>
        <div className="login-layout">
          <aside className={`login-mascot ${mascotState}`} aria-hidden="true">
            <svg viewBox="0 0 220 260" className="mascot-svg">
              <g className="stick-root">
                <ellipse cx="106" cy="228" rx="64" ry="14" className="mascot-shadow" />
                <circle cx="106" cy="78" r="26" className="stick-head" />
                <line x1="106" y1="104" x2="106" y2="172" className="stick-body" />
                <line x1="106" y1="124" x2="74" y2="146" className="stick-arm-l" />
                <line x1="106" y1="124" x2="138" y2="146" className="stick-arm-r" />
                <line x1="106" y1="172" x2="84" y2="214" className="stick-leg-l" />
                <line x1="106" y1="172" x2="128" y2="214" className="stick-leg-r" />
                <line x1="95" y1="74" x2="101" y2="74" className="stick-eye-open stick-eye-open-l" />
                <line x1="111" y1="74" x2="117" y2="74" className="stick-eye-open stick-eye-open-r" />
                <line x1="94" y1="76" x2="102" y2="76" className="stick-eye-closed stick-eye-closed-l" />
                <line x1="110" y1="76" x2="118" y2="76" className="stick-eye-closed stick-eye-closed-r" />
                <path d="M96 90 Q106 96 116 90" className="stick-mouth" />
              </g>
            </svg>
          </aside>

          <div className="login-main">
            <header className="login-header">
              <h1>{text.title}</h1>
              <p>{text.subtitle}</p>
            </header>

            <form onSubmit={onSubmit} className="login-form">
              <label>
                {text.username}
                <input
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  onFocus={() => setFocusField("username")}
                  onBlur={() => setFocusField("")}
                />
              </label>

              <label>
                {text.password}
                <div className="pwd-wrap">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    onFocus={() => setFocusField("password")}
                    onBlur={() => setFocusField("")}
                    onKeyUp={(e) => setCapsOn(Boolean(e.getModifierState && e.getModifierState("CapsLock")))}
                  />
                  <button
                    type="button"
                    className="pwd-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                  >
                    {showPassword ? text.hide : text.show}
                  </button>
                </div>
              </label>

              {capsOn ? <p className="login-warn">{text.caps}</p> : null}
              {error ? <p className="error">{error}</p> : null}

              <button type="submit" className="btn-primary login-btn" disabled={submitting}>
                <span className="btn-inline">
                  {submitting ? <span className="btn-spinner" aria-hidden="true" /> : null}
                  {submitting ? text.processing : text.submit}
                </span>
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
