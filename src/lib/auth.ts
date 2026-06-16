import { postGateway } from "./gatewayClient";
import { clearStoredAuthSession, readStoredAuthSession, writeStoredAuthSession, type AuthSession } from "./authStorage";
import { clearStoredPermission, ensurePermissionInfo } from "./permission";

interface LoginGatewayPayload {
  code?: number;
  msg?: string;
  data?: AuthSession;
}

export function isAuthed(): boolean {
  return !!getAuthedSession()?.token;
}

export function getAuthedSession(): AuthSession | null {
  return readStoredAuthSession();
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

  writeStoredAuthSession(session);
  try {
    await ensurePermissionInfo(true);
  } catch (error) {
    clearStoredPermission();
    clearStoredAuthSession();
    throw error;
  }
  return session;
}

export function logout(): void {
  clearStoredPermission();
  clearStoredAuthSession();
}
