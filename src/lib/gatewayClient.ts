import { gatewayResponseSchema } from "./zodSchemas";
import type { GatewayRequest, GatewayResponse } from "../types/gateway";

// 默认走服务器网关（用户指定端口 3002），可通过 VITE_GATEWAY_URL 覆盖。
const gatewayUrl = import.meta.env.VITE_GATEWAY_URL || "http://14.0.47.20:3002";

export async function postGateway<TReq, TResp>(
  req: GatewayRequest<TReq>,
): Promise<GatewayResponse<TResp>> {
  const headers = { "Content-Type": "application/json", apikey: "1" };
  // Keep a runtime copy for manual inspection in browser console.
  if (typeof window !== "undefined") {
    (window as any).__DC_GATEWAY_LAST_HEADERS__ = headers;
  }

  console.info("[gateway] request", {
    url: gatewayUrl,
    method: "POST",
    apikey: headers.apikey,
    serverName: req.serverName,
    apiMethod: req.method,
  });
  console.warn("[gateway] header apikey=1");
  const response = await fetch(gatewayUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(req),
  });
  if (!response.ok) {
    throw new Error(`网关请求失败: ${response.status}`);
  }
  const json = await response.json();
  const parsed = gatewayResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("网关返回格式不合法");
  }
  return parsed.data as GatewayResponse<TResp>;
}
