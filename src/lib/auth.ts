const AUTH_FLAG_KEY = "dc.web.auth.ok.v1";
const AUTH_USER = "dc";
const AUTH_PASS = "dc123456";

export function isAuthed(): boolean {
  return sessionStorage.getItem(AUTH_FLAG_KEY) === "1";
}

export function loginByPassword(username: string, password: string): boolean {
  const ok = username.trim() === AUTH_USER && password === AUTH_PASS;
  if (ok) {
    sessionStorage.setItem(AUTH_FLAG_KEY, "1");
  }
  return ok;
}

export function logout(): void {
  sessionStorage.removeItem(AUTH_FLAG_KEY);
}

