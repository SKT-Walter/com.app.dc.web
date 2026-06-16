export const AUTH_FLAG_KEY = "dc.web.auth.ok.v3";
export const AUTH_SESSION_KEY = "dc.web.auth.session.v3";
export const AUTH_PERMISSION_KEY = "dc.web.auth.permission.v1";

export interface AuthSession {
  user_id: string;
  user_name: string;
  name: string;
  client_type: string;
  token: string;
  sid: string;
  create_time?: number;
  kol_flag?: string;
}

function normalizeAuthSession(parsed: Partial<AuthSession> | null | undefined): AuthSession | null {
  if (!parsed || typeof parsed !== "object" || !parsed.token || !parsed.user_id) {
    return null;
  }
  return {
    user_id: String(parsed.user_id),
    user_name: String(parsed.user_name ?? parsed.user_id),
    name: String(parsed.name ?? parsed.user_name ?? parsed.user_id),
    client_type: String(parsed.client_type ?? "Manager"),
    token: String(parsed.token),
    sid: String(parsed.sid ?? parsed.token),
    create_time: typeof parsed.create_time === "number" ? parsed.create_time : 0,
    kol_flag: parsed.kol_flag ? String(parsed.kol_flag) : "0",
  };
}

export function readStoredAuthSession(): AuthSession | null {
  const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
  if (!raw) {
    return null;
  }
  try {
    return normalizeAuthSession(JSON.parse(raw) as Partial<AuthSession>);
  } catch {
    return null;
  }
}

export function writeStoredAuthSession(session: AuthSession): void {
  sessionStorage.setItem(AUTH_FLAG_KEY, "1");
  sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

export function clearStoredAuthSession(): void {
  sessionStorage.removeItem(AUTH_FLAG_KEY);
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}
