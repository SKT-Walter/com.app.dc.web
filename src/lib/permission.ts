import { postGateway } from "./gatewayClient";
import { AUTH_PERMISSION_KEY, clearStoredAuthSession, readStoredAuthSession } from "./authStorage";
import { WORKBENCH_NAV_ITEMS } from "./workbenchNav";

export interface PermissionRole {
  id: string;
  roleName: string;
}

export interface PermissionModule {
  id: string;
  moduleName: string;
  parentId?: string;
  terminal?: string;
  remark?: string;
  sortNo?: string;
}

export interface PermissionAction {
  id: string;
  actionName: string;
  moduleId?: string;
  terminal?: string;
  remark?: string;
}

export interface PermissionInfo {
  user_id: string;
  user_name: string;
  name: string;
  client_type: string;
  token: string;
  sid: string;
  create_time?: number;
  kol_flag?: string;
  roles: PermissionRole[];
  modules: PermissionModule[];
  actions: PermissionAction[];
  role_ids: string[];
  module_ids: string[];
  action_ids: string[];
}

interface PermissionGatewayPayload {
  code?: number;
  msg?: string;
  data?: PermissionInfo;
}

let permissionRequest: Promise<PermissionInfo> | null = null;

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return Array.from(
    new Set(
      value
        .map((item) => String(item ?? "").trim())
        .filter(Boolean),
    ),
  );
}

function normalizeRoles(value: unknown): PermissionRole[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => ({
      id: String((item as any)?.id ?? "").trim(),
      roleName: String((item as any)?.roleName ?? "").trim(),
    }))
    .filter((item) => item.id);
}

function normalizeModules(value: unknown): PermissionModule[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => ({
      id: String((item as any)?.id ?? "").trim(),
      moduleName: String((item as any)?.moduleName ?? "").trim(),
      parentId: String((item as any)?.parentId ?? "").trim(),
      terminal: String((item as any)?.terminal ?? "").trim(),
      remark: String((item as any)?.remark ?? "").trim(),
      sortNo: String((item as any)?.sortNo ?? "").trim(),
    }))
    .filter((item) => item.id);
}

function normalizeActions(value: unknown): PermissionAction[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => ({
      id: String((item as any)?.id ?? "").trim(),
      actionName: String((item as any)?.actionName ?? "").trim(),
      moduleId: String((item as any)?.moduleId ?? "").trim(),
      terminal: String((item as any)?.terminal ?? "").trim(),
      remark: String((item as any)?.remark ?? "").trim(),
    }))
    .filter((item) => item.id);
}

function normalizePermissionInfo(parsed: any): PermissionInfo | null {
  const session = readStoredAuthSession();
  const sid = String(parsed?.sid ?? parsed?.token ?? session?.sid ?? "").trim();
  const token = String(parsed?.token ?? session?.token ?? sid).trim();
  const userId = String(parsed?.user_id ?? session?.user_id ?? "").trim();
  if (!token || !sid || !userId) {
    return null;
  }
  const roles = normalizeRoles(parsed?.roles);
  const modules = normalizeModules(parsed?.modules);
  const actions = normalizeActions(parsed?.actions);
  const roleIds = normalizeStringList(parsed?.role_ids);
  const moduleIds = normalizeStringList(parsed?.module_ids);
  const actionIds = normalizeStringList(parsed?.action_ids);
  return {
    user_id: userId,
    user_name: String(parsed?.user_name ?? session?.user_name ?? userId),
    name: String(parsed?.name ?? session?.name ?? parsed?.user_name ?? userId),
    client_type: String(parsed?.client_type ?? session?.client_type ?? "Manager"),
    token,
    sid,
    create_time: typeof parsed?.create_time === "number" ? parsed.create_time : session?.create_time ?? 0,
    kol_flag: String(parsed?.kol_flag ?? session?.kol_flag ?? "0"),
    roles,
    modules,
    actions,
    role_ids: roleIds.length > 0 ? roleIds : roles.map((item) => item.id),
    module_ids: moduleIds.length > 0 ? moduleIds : modules.map((item) => item.id),
    action_ids: actionIds.length > 0 ? actionIds : actions.map((item) => item.id),
  };
}

function readStoredPermission(): PermissionInfo | null {
  const raw = sessionStorage.getItem(AUTH_PERMISSION_KEY);
  if (!raw) {
    return null;
  }
  try {
    return normalizePermissionInfo(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeStoredPermission(permission: PermissionInfo): void {
  sessionStorage.setItem(AUTH_PERMISSION_KEY, JSON.stringify(permission));
}

export function clearStoredPermission(): void {
  sessionStorage.removeItem(AUTH_PERMISSION_KEY);
}

export function getPermissionInfo(): PermissionInfo | null {
  const permission = readStoredPermission();
  const session = readStoredAuthSession();
  if (!permission || !session) {
    return null;
  }
  if (permission.sid !== session.sid || permission.user_id !== session.user_id) {
    clearStoredPermission();
    return null;
  }
  return permission;
}

export async function ensurePermissionInfo(force = false): Promise<PermissionInfo> {
  const session = readStoredAuthSession();
  if (!session?.sid) {
    throw new Error("登录状态已失效，请重新登录");
  }
  if (!force) {
    const cached = getPermissionInfo();
    if (cached) {
      return cached;
    }
    if (permissionRequest) {
      return permissionRequest;
    }
  }
  permissionRequest = postGateway<string, PermissionGatewayPayload>({
    serverName: "LoginSvr",
    method: "SYS.ATS.LOGIN",
    content: JSON.stringify({
      method: "permissionInfo",
      client_type: session.client_type || "Manager",
    }),
  })
    .then((gatewayResp) => {
      const payload = gatewayResp.data as PermissionGatewayPayload | PermissionInfo | undefined;
      const nested = (payload && "data" in payload ? payload.data : undefined) as PermissionInfo | undefined;
      const direct = (payload && "sid" in payload ? payload : undefined) as PermissionInfo | undefined;
      const code = (payload && "code" in payload ? payload.code : undefined) ?? gatewayResp.code;
      const msg = (payload && "msg" in payload ? payload.msg : undefined) ?? gatewayResp.msg;
      const permission = normalizePermissionInfo(nested ?? direct);
      if (code !== 0 || !permission) {
        throw new Error(msg || "权限信息加载失败");
      }
      writeStoredPermission(permission);
      return permission;
    })
    .catch((error) => {
      clearStoredPermission();
      throw error;
    })
    .finally(() => {
      permissionRequest = null;
    });
  return permissionRequest;
}

export function hasModulePermission(moduleId: string): boolean {
  const permission = getPermissionInfo();
  if (!permission) {
    return false;
  }
  return permission.module_ids.includes(moduleId);
}

export function hasActionPermission(actionId: string): boolean {
  const permission = getPermissionInfo();
  if (!permission) {
    return false;
  }
  return permission.action_ids.includes(actionId);
}

export function getAllowedWorkbenchNavItems() {
  return WORKBENCH_NAV_ITEMS.filter((item) => hasModulePermission(item.moduleId));
}

export function getFirstAllowedWorkbenchPath(): string | null {
  return getAllowedWorkbenchNavItems()[0]?.path ?? null;
}

export function logoutAndClearPermission(): void {
  clearStoredPermission();
  clearStoredAuthSession();
}
