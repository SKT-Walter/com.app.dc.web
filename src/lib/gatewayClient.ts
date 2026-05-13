import { gatewayResponseSchema } from "./zodSchemas";
import type { GatewayRequest, GatewayResponse } from "../types/gateway";

const gatewayUrl = import.meta.env.VITE_GATEWAY_URL || "http://14.0.47.20:3002";
const gatewayApiKey = "1";

export async function postGateway<TReq, TResp>(
  req: GatewayRequest<TReq>,
): Promise<GatewayResponse<TResp>> {
  const headers = { "Content-Type": "application/json", apikey: gatewayApiKey };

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

  const response = await fetch(gatewayUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(req),
  });

  if (!response.ok) {
    throw new Error(`Gateway request failed: ${response.status}`);
  }

  const json = await response.json();
  const parsed = gatewayResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Gateway response format is invalid");
  }
  return parsed.data as GatewayResponse<TResp>;
}
