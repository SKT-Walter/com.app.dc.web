import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { WorkbenchModal } from "../components/WorkbenchModal";
import { isAuthed, loginByPassword } from "../lib/auth";
import { getFirstAllowedWorkbenchPath } from "../lib/permission";

function resolveAuthedTarget(pathname?: string) {
  const target = pathname || getFirstAllowedWorkbenchPath() || "/";
  return target === "/login" ? "/" : target;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isAuthed()) {
    const from = resolveAuthedTarget((location.state as { from?: { pathname?: string } } | null)?.from?.pathname);
    return <Navigate to={from} replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await loginByPassword(username, password);
      const from = resolveAuthedTarget((location.state as { from?: { pathname?: string } } | null)?.from?.pathname);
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
            <input value={username} onChange={(event) => setUsername(event.target.value)} disabled={submitting} />
          </div>
          <div className="field">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
            />
          </div>
          <div className="actions center">
            <button type="submit" className="btn primary" disabled={submitting}>
              {submitting ? "登录中..." : "登录"}
            </button>
          </div>
        </form>
      </div>
      <WorkbenchModal open={Boolean(error)} title="错误提示" width="medium" onClose={() => setError("")}>
        <div className="reason" style={{ marginTop: 0 }}>{error}</div>
      </WorkbenchModal>
    </section>
  );
}
