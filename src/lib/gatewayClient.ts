import { gatewayResponseSchema } from "./zodSchemas";
import { readStoredAuthSession } from "./authStorage";
import type { GatewayRequest, GatewayResponse } from "../types/gateway";

const gatewayUrl = import.meta.env.VITE_GATEWAY_URL || "/gw/";
const gatewayApiKey = "1";
const gatewayRequestTimeoutMs = 30000;

const gatewayServiceNames: Record<string, string> = {
  LoginSvr: import.meta.env.VITE_SERVICE_LOGINSVR || "LoginSvr",
  MDSvr: import.meta.env.VITE_SERVICE_MDSVR || "MDSvr",
  APSSvr: import.meta.env.VITE_SERVICE_APSSVR || "APSSvr",
  QuantSvr: import.meta.env.VITE_SERVICE_QUANTSVR || "QuantSvr",
  INDSvr: import.meta.env.VITE_SERVICE_INDSVR || "INDSvr",
  SIMSvr: import.meta.env.VITE_SERVICE_SIMSVR || "SIMSvr",
  BatchSvr: import.meta.env.VITE_SERVICE_BATCHSVR || "BatchSvr",
};

function resolveGatewayServiceName(serverName: string) {
  return gatewayServiceNames[serverName] || serverName;
}

type GatewayActivitySnapshot = {
  oldestStartedAt: number | null;
  pendingCount: number;
};

type GatewayActivityListener = (snapshot: GatewayActivitySnapshot) => void;

const gatewayActivityListeners = new Set<GatewayActivityListener>();
const gatewayPendingRequests = new Map<number, number>();
let gatewayRequestSeq = 0;

function approxJsonBytes(value: unknown) {
  try {
    return new TextEncoder().encode(JSON.stringify(value ?? null)).length;
  } catch {
    return -1;
  }
}

function currentGatewayActivity(): GatewayActivitySnapshot {
  let oldestStartedAt: number | null = null;
  gatewayPendingRequests.forEach((startedAt) => {
    if (oldestStartedAt === null || startedAt < oldestStartedAt) {
      oldestStartedAt = startedAt;
    }
  });
  return {
    oldestStartedAt,
    pendingCount: gatewayPendingRequests.size,
  };
}

function emitGatewayActivity() {
  const snapshot = currentGatewayActivity();
  gatewayActivityListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch (error) {
      console.warn("[gateway] activity listener error", error);
    }
  });
}

function beginGatewayActivity() {
  const requestId = ++gatewayRequestSeq;
  gatewayPendingRequests.set(requestId, Date.now());
  emitGatewayActivity();
  return () => {
    gatewayPendingRequests.delete(requestId);
    emitGatewayActivity();
  };
}

export function subscribeGatewayActivity(listener: GatewayActivityListener) {
  gatewayActivityListeners.add(listener);
  listener(currentGatewayActivity());
  return () => {
    gatewayActivityListeners.delete(listener);
  };
}

export async function postGateway<TReq, TResp>(
  req: GatewayRequest<TReq>,
): Promise<GatewayResponse<TResp>> {
  const finishActivity = beginGatewayActivity();
  const requestStartedAt = Date.now();
  const traceId = `gw_${requestStartedAt}_${Math.random().toString(36).slice(2, 8)}`;
  const pageTag = typeof window !== "undefined" ? (window.location.pathname || "-") : "-";
  const session = typeof window !== "undefined" ? readStoredAuthSession() : null;
  const targetServerName = resolveGatewayServiceName(req.serverName);
  const headers = new Headers();
  headers.set("Content-Type", "application/json");
  headers.set("apikey", gatewayApiKey);
  if (session?.sid) {
    headers.set("sessionId", session.sid);
  }

  if (typeof window !== "undefined") {
    (window as any).__DC_GATEWAY_LAST_HEADERS__ = Object.fromEntries(headers.entries());
  }

  console.info("[gateway] request", {
    traceId,
    pageTag,
    url: gatewayUrl,
    method: "POST",
    apikey: gatewayApiKey,
    serverName: targetServerName,
    apiMethod: req.method,
  });

  try {
    const controller = new AbortController();
    const timeoutHandle = window.setTimeout(() => {
      controller.abort();
    }, gatewayRequestTimeoutMs);
    try {
      const response = await fetch(gatewayUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...req, serverName: targetServerName }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gateway request failed: ${response.status}`);
      }

      const json = await response.json();
      const normalized = normalizeGatewayResponse(json);
      const durationMs = Date.now() - requestStartedAt;
      const responseBytesApprox = approxJsonBytes(json);
      const parsed = gatewayResponseSchema.safeParse(normalized);
      if (!parsed.success) {
        const msg = readGatewayMessage(json);
        console.warn("[gateway] response", {
          traceId,
          pageTag,
          serverName: req.serverName,
          apiMethod: req.method,
          durationMs,
          responseBytesApprox,
          ok: false,
          error: msg || "Gateway response format is invalid",
        });
        throw new Error(msg || "Gateway response format is invalid");
      }
      console.info("[gateway] response", {
        traceId,
        pageTag,
        serverName: req.serverName,
        apiMethod: req.method,
        durationMs,
        responseBytesApprox,
        ok: true,
        code: parsed.data?.code ?? 0,
      });
      return parsed.data as GatewayResponse<TResp>;
    } finally {
      window.clearTimeout(timeoutHandle);
    }
  } catch (error) {
    console.warn("[gateway] error", {
      traceId,
      pageTag,
      serverName: req.serverName,
      apiMethod: req.method,
      durationMs: Date.now() - requestStartedAt,
      error: error instanceof Error ? error.message : String(error),
    });
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("请求超时，后端查询较慢，请稍后重试");
    }
    throw error;
  } finally {
    finishActivity();
  }
}

function normalizeGatewayResponse(value: any) {
  if (!value || typeof value !== "object") {
    return value;
  }
  const row = value as Record<string, unknown>;
  if (
    Array.isArray((row as any).nodes)
    || Array.isArray((row as any).edges)
    || typeof row.serverTime === "number"
  ) {
    return {
      code: 0,
      msg: "",
      data: value,
    };
  }
  return {
    code: row.code ?? row.Code,
    msg: row.msg ?? row.Msg ?? "",
    data: row.data ?? row.Data,
  };
}

function readGatewayMessage(value: any): string {
  if (!value || typeof value !== "object") {
    return "";
  }
  const row = value as Record<string, unknown>;
  const msg = row.msg ?? row.Msg;
  return typeof msg === "string" ? msg : "";
}
