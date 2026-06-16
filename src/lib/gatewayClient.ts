import { gatewayResponseSchema } from "./zodSchemas";
import { readStoredAuthSession } from "./authStorage";
import type { GatewayRequest, GatewayResponse } from "../types/gateway";

const gatewayUrl = import.meta.env.VITE_GATEWAY_URL || "http://14.0.47.20:3002";
const gatewayApiKey = "1";

export async function postGateway<TReq, TResp>(
  req: GatewayRequest<TReq>,
): Promise<GatewayResponse<TResp>> {
  const session = typeof window !== "undefined" ? readStoredAuthSession() : null;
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
    url: gatewayUrl,
    method: "POST",
    apikey: gatewayApiKey,
    serverName: req.serverName,
    apiMethod: req.method,
  });

  const response = await fetch(gatewayUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(req),
  });

  if (!response.ok) {
    throw new Error(`Gateway request failed: ${response.status}`);
  }

  const json = await response.json();
  const normalized = normalizeGatewayResponse(json);
  const parsed = gatewayResponseSchema.safeParse(normalized);
  if (!parsed.success) {
    const msg = readGatewayMessage(json);
    throw new Error(msg || "Gateway response format is invalid");
  }
  return parsed.data as GatewayResponse<TResp>;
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
