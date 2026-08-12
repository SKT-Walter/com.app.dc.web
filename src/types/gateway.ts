export type ServerName =
  | "INDSvr"
  | "SIMSvr"
  | "QuantSvr"
  | "BatchSvr"
  | "LoginSvr"
  | "MDSvr"
  | "APSSvr"
  | "gateway";

export interface GatewayRequest<TContent = unknown> {
  serverName: ServerName;
  method: string;
  content: TContent;
}

export interface GatewayResponse<TData = unknown> {
  code: number;
  msg: string;
  data: TData;
}

export interface IngressProtocolSnapshot {
  activeConnections?: number;
  peakConnections?: number;
}

export interface IngressHttpSnapshot extends IngressProtocolSnapshot {
  activeRequests?: number;
}

export interface IngressSnapshot {
  tcp?: IngressProtocolSnapshot;
  websocket?: IngressProtocolSnapshot;
  http?: IngressHttpSnapshot;
}
