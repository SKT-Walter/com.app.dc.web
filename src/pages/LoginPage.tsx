import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { isAuthed, loginByPassword } from "../lib/auth";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isAuthed()) {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/generate";
    return <Navigate to={from} replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await loginByPassword(username, password);
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/generate";
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="login">
      <div className="login-box">
        <div className="login-head">
          <div className="login-logo">Q</div>
          <h1>量化策略工作台</h1>
        </div>
        <form className="login-form" onSubmit={onSubmit}>
          <div className="field">
            <label>账号</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          </div>
          <div className="field">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          {error ? <div className="alert error">{error}</div> : null}
          <div className="actions center">
            <button type="submit" className="btn primary" disabled={submitting}>
              {submitting ? "登录中..." : "登录"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
