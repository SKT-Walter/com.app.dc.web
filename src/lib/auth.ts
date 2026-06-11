import { postGateway } from "./gatewayClient";

const AUTH_FLAG_KEY = "dc.web.auth.ok.v3";
const AUTH_SESSION_KEY = "dc.web.auth.session.v3";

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

interface LoginGatewayPayload {
  code?: number;
  msg?: string;
  data?: AuthSession;
}

export function isAuthed(): boolean {
  return sessionStorage.getItem(AUTH_FLAG_KEY) === "1" && !!getAuthedSession()?.token;
}

export function getAuthedSession(): AuthSession | null {
  const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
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
  } catch {
    return null;
  }
}

export async function loginByPassword(username: string, password: string): Promise<AuthSession> {
  const userId = username.trim();
  const pwd = password;
  if (!userId || !pwd) {
    throw new Error("请输入用户名和密码");
  }

  const gatewayResp = await postGateway<string, LoginGatewayPayload>({
    serverName: "LoginSvr",
    method: "SYS.ATS.LOGIN",
    content: JSON.stringify({
      method: "login",
      isEncrypt: "N",
      user_id: userId,
      password: pwd,
      parameter: {
        client_type: "Manager",
        ip: typeof window !== "undefined" ? window.location.hostname || "127.0.0.1" : "127.0.0.1",
      },
    }),
  });

  const payload = gatewayResp.data as LoginGatewayPayload | AuthSession | undefined;
  const nestedPayload = (payload && "data" in payload ? payload.data : undefined) as AuthSession | undefined;
  const directSession = (payload && "token" in payload ? payload : undefined) as AuthSession | undefined;
  const code = (payload && "code" in payload ? payload.code : undefined) ?? gatewayResp.code;
  const msg = (payload && "msg" in payload ? payload.msg : undefined) ?? gatewayResp.msg;
  const rawSession = nestedPayload ?? directSession;
  if (code !== 0 || !rawSession?.token) {
    throw new Error(msg || "登录失败");
  }

  const session: AuthSession = {
    user_id: String(rawSession.user_id),
    user_name: String(rawSession.user_name ?? rawSession.user_id),
    name: String(rawSession.name ?? rawSession.user_name ?? rawSession.user_id),
    client_type: String(rawSession.client_type ?? "Manager"),
    token: String(rawSession.token),
    sid: String(rawSession.sid ?? rawSession.token),
    create_time: typeof rawSession.create_time === "number" ? rawSession.create_time : 0,
    kol_flag: rawSession.kol_flag ? String(rawSession.kol_flag) : "0",
  };

  sessionStorage.setItem(AUTH_FLAG_KEY, "1");
  sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  return session;
}

export function logout(): void {
  sessionStorage.removeItem(AUTH_FLAG_KEY);
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}
