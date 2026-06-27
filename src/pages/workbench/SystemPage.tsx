import { Suspense, lazy, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import type { ServiceTopologyGraphHandle } from "../../components/ServiceTopologyGraph";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useDocumentVisible } from "../../lib/useDocumentVisible";
import { useResizableColumns } from "../../lib/useResizableColumns";
import type { IngressSnapshot } from "../../types/gateway";
import {
  fetchSubscribedSymbols,
  fetchServerMonitorSnapshot,
  fetchSystemErrorDetail,
  fetchSystemErrorList,
  fetchSystemOverview,
  fetchSystemProcessMonitorHistory,
  fetchSystemProcessMonitorSnapshot,
  fetchSystemServerMonitorHistory,
  fetchSystemServerMonitorSnapshot,
} from "../../lib/workbenchApi";

const LineTrendChart = lazy(() =>
  import("../../components/LineTrendChart").then((module) => ({ default: module.LineTrendChart })),
);
const ServiceTopologyGraph = lazy(() =>
  import("../../components/ServiceTopologyGraph").then((module) => ({ default: module.ServiceTopologyGraph })),
);

type ErrorRow = {
  index?: number;
  latestIndex?: number;
  logDate?: string;
  latestLogDate?: string;
  time?: string;
  latestTime?: string;
  firstTime?: string;
  count?: number;
  level?: string;
  service?: string;
  module?: string;
  summary?: string;
  detail?: string;
  rawLine?: string;
  file?: string;
  tags?: string[];
};

type MonitorTab = "error" | "server" | "process" | "network";

type NetworkNode = {
  serviceName: string;
  role?: string;
  status: "CONNECTED" | "PARTIAL" | "DISCONNECTED";
  localAddress: string;
  inbound: number;
  outbound: number;
  inboundServices: string[];
  outboundServices: string[];
};

type NetworkEdge = {
  source: string;
  target: string;
  channelType: string;
  topic: string;
  status: "CONNECTED" | "CONNECTING" | "DISCONNECTED";
  lastActiveTime: string;
  errorCount: number;
};

type ZkStatusRow = {
  serviceName: string;
  role: string;
  zkConnected: boolean;
  nodePath: string;
  activeNode: string;
  reason: string;
  updateTime: string;
};

type NetworkNodePosition = {
  x: number;
  y: number;
};

type NetworkTooltipState = {
  x: number;
  y: number;
  title: string;
  lines: string[];
};

type ServerMonitorSnapshot = {
  nodes?: any[];
  edges?: any[];
  ingress?: IngressSnapshot;
  serverTime?: number;
};

const TOPOLOGY_STORAGE_KEY = "dc-workbench-network-topology";

const today = new Date().toISOString().slice(0, 10);
const tenDaysAgo = (() => {
  const value = new Date();
  value.setDate(value.getDate() - 9);
  return value.toISOString().slice(0, 10);
})();
const pageSize = 20;
const errorDays = 2;
const SYSTEM_OVERVIEW_POLL_INTERVAL_MS = 15000;
const SYSTEM_ERROR_POLL_INTERVAL_MS = 15000;
const SYSTEM_SNAPSHOT_POLL_INTERVAL_MS = 15000;
const SYSTEM_HISTORY_POLL_INTERVAL_MS = 120000;

const networkPreviewNodes: NetworkNode[] = [
  { serviceName: "GW", status: "CONNECTED", localAddress: "14.0.47.20:3002", inbound: 7, outbound: 12, inboundServices: ["BatchSvr"], outboundServices: ["QuantSvr", "INDSvr", "SIMSvr"] },
  { serviceName: "QuantSvr", status: "CONNECTED", localAddress: "14.0.47.20:30041", inbound: 3, outbound: 5, inboundServices: ["GW"], outboundServices: ["APSSvr", "MDSvr"] },
  { serviceName: "INDSvr", status: "CONNECTED", localAddress: "14.0.47.20:30044", inbound: 2, outbound: 4, inboundServices: ["GW"], outboundServices: ["MDSvr", "SIMSvr"] },
  { serviceName: "SIMSvr", status: "CONNECTED", localAddress: "14.0.47.20:30045", inbound: 2, outbound: 3, inboundServices: ["GW", "INDSvr"], outboundServices: [] },
  { serviceName: "BatchSvr", status: "PARTIAL", localAddress: "14.0.47.20:30046", inbound: 1, outbound: 2, inboundServices: [], outboundServices: ["GW"] },
  { serviceName: "APSSvr", status: "CONNECTED", localAddress: "14.0.47.20:30043", inbound: 4, outbound: 1, inboundServices: ["QuantSvr"], outboundServices: [] },
  { serviceName: "MDSvr", status: "CONNECTED", localAddress: "14.0.47.20:30033", inbound: 4, outbound: 1, inboundServices: ["QuantSvr", "INDSvr"], outboundServices: [] },
];

const networkPreviewEdges: NetworkEdge[] = [
  { source: "GW", target: "QuantSvr", channelType: "request", topic: "dc.quant.*", status: "CONNECTED", lastActiveTime: "2026-05-27 16:42:15", errorCount: 0 },
  { source: "GW", target: "INDSvr", channelType: "request", topic: "dc.ind.*", status: "CONNECTED", lastActiveTime: "2026-05-27 16:42:13", errorCount: 0 },
  { source: "GW", target: "SIMSvr", channelType: "request", topic: "dc.sim.*", status: "CONNECTED", lastActiveTime: "2026-05-27 16:42:12", errorCount: 0 },
  { source: "GW", target: "BatchSvr", channelType: "request", topic: "dc.batch.*", status: "CONNECTED", lastActiveTime: "2026-05-27 16:41:58", errorCount: 0 },
  { source: "QuantSvr", target: "APSSvr", channelType: "subscribe", topic: "order/position/userData", status: "CONNECTED", lastActiveTime: "2026-05-27 16:42:16", errorCount: 0 },
  { source: "QuantSvr", target: "MDSvr", channelType: "subscribe", topic: "kline/trade", status: "CONNECTED", lastActiveTime: "2026-05-27 16:42:14", errorCount: 0 },
  { source: "INDSvr", target: "MDSvr", channelType: "subscribe", topic: "kline", status: "CONNECTED", lastActiveTime: "2026-05-27 16:42:10", errorCount: 0 },
  { source: "INDSvr", target: "SIMSvr", channelType: "request", topic: "backtest.create", status: "CONNECTED", lastActiveTime: "2026-05-27 16:40:44", errorCount: 0 },
  { source: "BatchSvr", target: "GW", channelType: "request", topic: "review/report", status: "CONNECTING", lastActiveTime: "2026-05-27 16:39:08", errorCount: 2 },
];

const networkPreviewZkRows: ZkStatusRow[] = [
  { serviceName: "GW", role: "ACTIVE", zkConnected: true, nodePath: "/dc/gw/000000014", activeNode: "14.0.47.20:3002", reason: "healthy", updateTime: "2026-05-27 16:42:20" },
  { serviceName: "QuantSvr", role: "ACTIVE", zkConnected: true, nodePath: "/dc/quant/000000122", activeNode: "14.0.47.20:30041", reason: "healthy", updateTime: "2026-05-27 16:42:19" },
  { serviceName: "INDSvr", role: "ACTIVE", zkConnected: true, nodePath: "/dc/ind/000000091", activeNode: "14.0.47.20:30044", reason: "healthy", updateTime: "2026-05-27 16:42:18" },
  { serviceName: "SIMSvr", role: "ACTIVE", zkConnected: true, nodePath: "/dc/sim/000000077", activeNode: "14.0.47.20:30045", reason: "healthy", updateTime: "2026-05-27 16:42:18" },
  { serviceName: "BatchSvr", role: "STANDBY", zkConnected: true, nodePath: "/dc/batch/000000033", activeNode: "14.0.47.20:30046", reason: "standby", updateTime: "2026-05-27 16:42:17" },
];

function MonitorLazyFallback({ height = 260 }: { height?: number }) {
  return (
    <div className="report-loading" style={{ minHeight: `${height}px` }}>
      正在加载图表...
    </div>
  );
}

function formatDateTime(value: unknown) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num <= 0) {
    return "-";
  }
  const date = new Date(num);
  const yyyy = date.getFullYear();
  const mm = `${date.getMonth() + 1}`.padStart(2, "0");
  const dd = `${date.getDate()}`.padStart(2, "0");
  const hh = `${date.getHours()}`.padStart(2, "0");
  const mi = `${date.getMinutes()}`.padStart(2, "0");
  const ss = `${date.getSeconds()}`.padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

function formatCompactNumber(value: unknown) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return "0";
  }
  if (Number.isInteger(num)) {
    return String(num);
  }
  return num.toFixed(6).replace(/\.?0+$/, "");
}

function formatPercent(value: unknown) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return "0%";
  }
  return `${num.toFixed(2).replace(/\.?0+$/, "")}%`;
}

function formatBytes(value: unknown) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num <= 0) {
    return "-";
  }
  if (num >= 1024 * 1024 * 1024) {
    return `${(num / (1024 * 1024 * 1024)).toFixed(2).replace(/\.?0+$/, "")} GB`;
  }
  if (num >= 1024 * 1024) {
    return `${(num / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, "")} MB`;
  }
  if (num >= 1024) {
    return `${(num / 1024).toFixed(2).replace(/\.?0+$/, "")} KB`;
  }
  return `${num} B`;
}

function formatUptime(seconds: unknown) {
  const total = Math.max(0, Math.floor(Number(seconds ?? 0)));
  if (!Number.isFinite(total) || total <= 0) {
    return "-";
  }
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) {
    return `${days}天${hours}小时`;
  }
  if (hours > 0) {
    return `${hours}小时${minutes}分钟`;
  }
  return `${Math.max(1, minutes)}分钟`;
}

function formatModuleName(name: string) {
  const map: Record<string, string> = {
    strategy_generation: "策略生成",
    generation: "策略生成",
    backtest: "回测验证",
    live: "实盘运行",
    runtime: "实盘运行",
    llm: "大模型调用",
    report: "报告生成",
    mdsvr: "行情数据",
    apssvr: "交易接入",
    system: "系统服务",
  };
  return map[name] ?? name;
}

function normalizeStatus(status: string) {
  const text = String(status || "");
  if (!text) return { text: "-", cls: "orange" };
  if (text.includes("正常") || text.includes("已启用") || text.includes("READY")) return { text: text.replace("READY", "正常"), cls: "green" };
  if (text.includes("运行中")) return { text, cls: "blue" };
  if (text.includes("关注") || text.includes("待检查") || text.includes("待接入") || text.includes("MISSING")) return { text: text.replace("MISSING", "缺失"), cls: "orange" };
  return { text: text.replace("ERROR", "异常"), cls: "red" };
}

function normalizeNetworkStatus(status: string) {
  const upper = String(status || "").toUpperCase();
  if (upper === "CONNECTED") return { text: "正常", cls: "green" };
  if (upper === "CONNECTING" || upper === "PARTIAL") return { text: upper === "PARTIAL" ? "部分异常" : "连接中", cls: "orange" };
  return { text: "断开", cls: "red" };
}

function sanitizeModuleTimeText(value: string) {
  return value.includes("1970-01-01") ? "" : value;
}

function topologyStroke(status: string) {
  const upper = String(status || "").toUpperCase();
  if (upper === "CONNECTED") return "#16a34a";
  if (upper === "CONNECTING" || upper === "PARTIAL") return "#f59e0b";
  return "#ef4444";
}

function clampNetworkNodePosition(position: NetworkNodePosition): NetworkNodePosition {
  return {
    x: Math.max(92, Math.min(868, position.x)),
    y: Math.max(48, Math.min(352, position.y)),
  };
}

function buildNetworkTopologyPositions(nodes: NetworkNode[]): Record<string, NetworkNodePosition> {
  const positions: Record<string, NetworkNodePosition> = {};
  const gatewayNode = nodes.find((node) => String(node.serviceName).toUpperCase() === "GW");
  const otherNodes = nodes.filter((node) => node !== gatewayNode);
  if (gatewayNode) {
    positions[gatewayNode.serviceName] = { x: 480, y: 64 };
  }
  if (otherNodes.length === 0) {
    return positions;
  }
  const columns = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(otherNodes.length))));
  const horizontalStart = columns === 1 ? 480 : 180;
  const horizontalGap = columns === 1 ? 0 : (780 - horizontalStart) / Math.max(1, columns - 1);
  const verticalBase = gatewayNode ? 188 : 112;
  const rowGap = 128;
  otherNodes.forEach((node, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    positions[node.serviceName] = clampNetworkNodePosition({
      x: horizontalStart + horizontalGap * col,
      y: verticalBase + rowGap * row,
    });
  });
  return positions;
}

function buildTopologyEdgeGeometry(
  source: NetworkNodePosition,
  target: NetworkNodePosition,
  hasReverse: boolean,
  directionKey: string,
) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  const unitX = dx / length;
  const unitY = dy / length;
  const perpX = -unitY;
  const perpY = unitX;
  const reverseKey = `${directionKey.split("->")[1]}->${directionKey.split("->")[0]}`;
  const offset = hasReverse ? (directionKey < reverseKey ? -20 : 20) : 0;
  const nodeRadius = 78;
  const startX = source.x + unitX * nodeRadius + perpX * offset;
  const startY = source.y + unitY * nodeRadius + perpY * offset;
  const endX = target.x - unitX * nodeRadius + perpX * offset;
  const endY = target.y - unitY * nodeRadius + perpY * offset;
  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;
  const controlX = midX + perpX * (hasReverse ? offset * 0.8 : 0);
  const controlY = midY + perpY * (hasReverse ? offset * 0.8 : 0);
  return {
    path: `M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`,
    midX,
    midY,
  };
}

function buildModuleRows(data: any) {
  if (Array.isArray(data?.moduleRows) && data.moduleRows.length > 0) {
    const overview = data?.overview ?? {};
    return data.moduleRows.map((row: any) => ({
      module: String(row?.module ?? "-"),
      status: String(row?.status ?? "-"),
      detail:
        String(row?.module ?? "") === "live"
          ? `当前运行 ${overview.activeLiveTotal ?? 0}，今日信号 ${overview.runtimeSignalTotal ?? 0}，订单 ${overview.runtimeOrderTotal ?? 0}，成交 ${overview.runtimeTradeTotal ?? 0}，盈亏 ${formatCompactNumber(overview.runtimePnlTotal)}`
          : sanitizeModuleTimeText(String(row?.detail ?? "-")) || "今天还没有可展示的数据",
    }));
  }

  const overview = data?.overview ?? {};
  const generation = data?.generation ?? {};
  const backtest = data?.backtest ?? {};
  const llmOverview = data?.llmOverview ?? {};
  const latestDailyReport = data?.latestDailyReport ?? {};

  return [
    {
      module: "strategy_generation",
      status: Number(generation.running ?? 0) > 0 ? "运行中" : "正常",
      detail: `今日任务 ${generation.total ?? 0}，运行中 ${generation.running ?? 0}，失败 ${generation.failed ?? 0}`,
    },
    {
      module: "llm",
      status: String(llmOverview.status ?? "NORMAL") === "ATTENTION" ? "关注" : "正常",
      detail: `今日调用 ${llmOverview.todayCallTotal ?? 0}，策略生成 ${llmOverview.strategyGenerationCount ?? 0}，场景选择 ${llmOverview.sceneSelectionCount ?? 0}，策略选择 ${llmOverview.strategySelectionCount ?? 0}，采集策略评估 ${llmOverview.externalQualityCount ?? 0}`,
    },
    {
      module: "backtest",
      status: Number(backtest.running ?? 0) > 0 || Number(backtest.suspended ?? 0) > 0 ? "运行中" : "正常",
      detail: `今日任务 ${backtest.total ?? 0}，运行中 ${backtest.running ?? 0}，挂起 ${backtest.suspended ?? 0}，失败 ${backtest.failed ?? 0}`,
    },
    {
      module: "live",
      status: Number(overview.activeLiveTotal ?? 0) > 0 ? "正常" : "待检查",
      detail: `当前运行 ${overview.activeLiveTotal ?? 0}，今日信号 ${overview.runtimeSignalTotal ?? 0}，订单 ${overview.runtimeOrderTotal ?? 0}，成交 ${overview.runtimeTradeTotal ?? 0}，盈亏 ${formatCompactNumber(overview.runtimePnlTotal)}`,
    },
    {
      module: "report",
      status: latestDailyReport?.htmlExists ? "正常" : "待检查",
      detail: latestDailyReport?.reportDate ? `最新日报日期：${latestDailyReport.reportDate}` : "今天还没有可查看的日报。",
    },
    {
      module: "mdsvr",
      status: "待接入",
      detail: "当前页面还没有接入单独的行情健康度接口，先保留占位。",
    },
  ];
}

function toServerPoints(items: any[], key: "cpuUsagePct" | "memoryUsagePct") {
  return (Array.isArray(items) ? items : []).map((item) => ({
    time: String(item?.sampleTime ?? ""),
    value: Number(item?.[key] ?? 0),
  }));
}

export function WorkbenchSystemPage() {
  const documentVisible = useDocumentVisible();
  const moduleColumns = useResizableColumns([132, 108, 420], 88);
  const errorColumns = useResizableColumns([168, 96, 112, 420, 80, 88], 88);
  const processColumns = useResizableColumns([120, 96, 88, 168, 120, 96, 96, 132], 88);
  const [overview, setOverview] = useState<any>(null);
  const [errors, setErrors] = useState<ErrorRow[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [symbols, setSymbols] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<MonitorTab>("error");
  const [networkPositions, setNetworkPositions] = useState<Record<string, NetworkNodePosition>>({});
  const [draggingNode, setDraggingNode] = useState<{ serviceName: string; offsetX: number; offsetY: number } | null>(null);
  const [networkTooltip, setNetworkTooltip] = useState<NetworkTooltipState | null>(null);
  const [initialOverviewLoaded, setInitialOverviewLoaded] = useState(false);
  const [initialErrorsLoaded, setInitialErrorsLoaded] = useState(false);
  const topologySvgRef = useRef<SVGSVGElement | null>(null);
  const topologyGraphRef = useRef<ServiceTopologyGraphHandle | null>(null);

  const [serverSnapshot, setServerSnapshot] = useState<any>(null);
  const [serverHistory, setServerHistory] = useState<any[]>([]);
  const [processSnapshot, setProcessSnapshot] = useState<any[]>([]);
  const [processHistory, setProcessHistory] = useState<any[]>([]);
  const [selectedService, setSelectedService] = useState("GW");
  const [serverMonitorSnapshot, setServerMonitorSnapshot] = useState<ServerMonitorSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSubscribedSymbols(undefined, 200)
      .then((items) => {
        if (!cancelled) {
          setSymbols(items);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadOverview = () => {
      fetchSystemOverview({ date: today, symbols })
        .then((data) => {
          if (!cancelled) {
            setOverview(data);
          }
        })
        .catch((error: any) => {
          if (!cancelled) {
            setMessage(`系统总览获取失败：${error?.message || "unknown error"}`);
          }
        })
        .finally(() => {
          if (!cancelled) setInitialOverviewLoaded(true);
        });
    };
    loadOverview();
    const timer = documentVisible ? window.setInterval(loadOverview, SYSTEM_OVERVIEW_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [documentVisible, symbols]);

  useEffect(() => {
    if (activeTab !== "error") return;
    let cancelled = false;
    const loadErrors = () => {
      fetchSystemErrorList({ date: today, days: errorDays, page: currentPage, pageSize })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setErrors(items);
          setTotal(Number(data?.total ?? 0));
          setPageCount(Number(data?.pageCount ?? 0));
        })
        .catch((error: any) => {
          if (!cancelled) {
            setMessage(`错误日志获取失败：${error?.message || "unknown error"}`);
          }
        })
        .finally(() => {
          if (!cancelled) setInitialErrorsLoaded(true);
        });
    };
    loadErrors();
    const timer = documentVisible ? window.setInterval(loadErrors, SYSTEM_ERROR_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [activeTab, currentPage, documentVisible]);

  useEffect(() => {
    if (activeTab !== "server") return;
    let cancelled = false;
    const loadSnapshot = () => {
      fetchSystemServerMonitorSnapshot({})
        .then((data) => {
          if (!cancelled) setServerSnapshot(data);
        })
        .catch(() => undefined);
    };
    const loadHistory = () => {
      fetchSystemServerMonitorHistory({ dateFrom: tenDaysAgo, dateTo: today })
        .then((data) => {
          if (!cancelled) setServerHistory(Array.isArray(data?.items) ? data.items : []);
        })
        .catch(() => undefined);
    };
    loadSnapshot();
    loadHistory();
    const snapshotTimer = documentVisible ? window.setInterval(loadSnapshot, SYSTEM_SNAPSHOT_POLL_INTERVAL_MS) : undefined;
    const historyTimer = documentVisible ? window.setInterval(loadHistory, SYSTEM_HISTORY_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (snapshotTimer) window.clearInterval(snapshotTimer);
      if (historyTimer) window.clearInterval(historyTimer);
    };
  }, [activeTab, documentVisible]);

  useEffect(() => {
    if (activeTab !== "process") return;
    let cancelled = false;
    const loadSnapshot = () => {
      fetchSystemProcessMonitorSnapshot({})
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setProcessSnapshot(items);
          if (items.length > 0 && !items.some((item: any) => String(item?.serviceName ?? "") === selectedService)) {
            setSelectedService(String(items[0]?.serviceName ?? "GW"));
          }
        })
        .catch(() => undefined);
    };
    const loadHistory = () => {
      fetchSystemProcessMonitorHistory({ dateFrom: tenDaysAgo, dateTo: today })
        .then((data) => {
          if (!cancelled) {
            setProcessHistory(Array.isArray(data?.items) ? data.items : []);
          }
        })
        .catch(() => undefined);
    };
    loadSnapshot();
    loadHistory();
    const snapshotTimer = documentVisible ? window.setInterval(loadSnapshot, SYSTEM_SNAPSHOT_POLL_INTERVAL_MS) : undefined;
    const historyTimer = documentVisible ? window.setInterval(loadHistory, SYSTEM_HISTORY_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (snapshotTimer) window.clearInterval(snapshotTimer);
      if (historyTimer) window.clearInterval(historyTimer);
    };
  }, [activeTab, documentVisible, selectedService]);

  useEffect(() => {
    setNetworkPositions((current) => {
      const rows = Array.isArray(serverMonitorSnapshot?.nodes) ? serverMonitorSnapshot.nodes : [];
      const monitorNodes: NetworkNode[] = rows.map((row: any) => ({
        serviceName: String(row?.serviceName ?? "-"),
        status:
          String(row?.status ?? "DISCONNECTED").toUpperCase() === "PARTIAL"
            ? "PARTIAL"
            : (String(row?.status ?? "DISCONNECTED").toUpperCase() === "CONNECTED" ? "CONNECTED" : "DISCONNECTED"),
        localAddress: row?.host ? `${row.host}:${row?.port ?? ""}` : "-",
        inbound: 0,
        outbound: 0,
        inboundServices: [],
        outboundServices: [],
      }));
      const autoPositions = buildNetworkTopologyPositions(monitorNodes);
      const next: Record<string, NetworkNodePosition> = {};
      monitorNodes.forEach((node) => {
        next[node.serviceName] = current[node.serviceName] ?? autoPositions[node.serviceName];
      });
      return next;
    });
  }, [serverMonitorSnapshot]);

  useEffect(() => {
    if (activeTab !== "network") return;
    let cancelled = false;
    const loadSnapshot = () => {
      fetchServerMonitorSnapshot()
        .then((data) => {
          if (!cancelled) {
            setServerMonitorSnapshot(data);
          }
        })
        .catch(() => undefined);
    };
    loadSnapshot();
    const timer = documentVisible ? window.setInterval(loadSnapshot, SYSTEM_SNAPSHOT_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [activeTab, documentVisible]);

  const metricCards = useMemo(() => {
    const info = overview?.overview ?? {};
    const llmOverview = overview?.llmOverview ?? {};
    const generatedAt = String(overview?.generatedAt ?? "-");
    return [
      { label: "统计时间", value: generatedAt === "-" ? "-" : generatedAt.slice(11, 19), hint: generatedAt },
      { label: "当前运行策略", value: String(info.activeLiveTotal ?? 0), hint: "当前已上线并在运行的策略数量" },
      {
        label: "今日信号",
        value: String(info.runtimeSignalTotal ?? 0),
        hint: `订单 ${info.runtimeOrderTotal ?? 0} / 成交 ${info.runtimeTradeTotal ?? 0} / 盈亏 ${formatCompactNumber(info.runtimePnlTotal)}`,
      },
      { label: "大模型调用", value: String(llmOverview.todayCallTotal ?? 0), hint: `策略生成 ${llmOverview.strategyGenerationCount ?? 0} / 场景选择 ${llmOverview.sceneSelectionCount ?? 0} / 策略选择 ${llmOverview.strategySelectionCount ?? 0} / 采集策略评估 ${llmOverview.externalQualityCount ?? 0}` },
      { label: "今日异常", value: String(info.errorCount ?? info.errorTotal ?? 0), hint: "来自今天的错误与告警统计" },
    ];
  }, [overview]);

  const summaryCards = useMemo(() => {
    const info = overview?.overview ?? {};
    const generation = overview?.generation ?? {};
    const backtest = overview?.backtest ?? {};
    return [
      {
        title: "策略生成",
        values: [`今日任务：${generation.total ?? 0}`, `运行中：${generation.running ?? 0}`, `失败：${generation.failed ?? 0}`],
      },
      {
        title: "回测验证",
        values: [`今日任务：${backtest.total ?? 0}`, `运行中：${backtest.running ?? 0}`, `挂起：${backtest.suspended ?? 0}`, `失败：${backtest.failed ?? 0}`],
      },
      {
        title: "实盘运行",
        values: [`当前运行：${info.activeLiveTotal ?? 0}`],
      },
    ];
  }, [overview]);

  const moduleRows = useMemo(() => buildModuleRows(overview), [overview]);

  const processHistorySeries = useMemo(() => {
    const hit = processHistory.find((item: any) => String(item?.serviceName ?? "") === selectedService);
    return Array.isArray(hit?.series) ? hit.series : [];
  }, [processHistory, selectedService]);

  const networkNodes = useMemo<NetworkNode[]>(() => {
    const rows = Array.isArray(serverMonitorSnapshot?.nodes) ? serverMonitorSnapshot.nodes : [];
    const edgeRows = Array.isArray(serverMonitorSnapshot?.edges) ? serverMonitorSnapshot.edges : [];
    const totalIngressConnections =
      Number(serverMonitorSnapshot?.ingress?.tcp?.activeConnections ?? 0) +
      Number(serverMonitorSnapshot?.ingress?.websocket?.activeConnections ?? 0) +
      Number(serverMonitorSnapshot?.ingress?.http?.activeConnections ?? 0);
    return rows.map((row: any) => {
      const serviceName = String(row?.serviceName ?? "-");
      const address = row?.host ? `${row.host}:${row?.port ?? ""}` : "-";
      const inboundServices = Array.from(new Set(
        edgeRows
          .filter((edge: any) => String(edge?.targetService ?? "") === serviceName)
          .map((edge: any) => String(edge?.sourceService ?? "-"))
          .filter(Boolean),
      ));
      const outboundServices = Array.from(new Set(
        edgeRows
          .filter((edge: any) => String(edge?.sourceService ?? "") === serviceName)
          .map((edge: any) => String(edge?.targetService ?? "-"))
          .filter(Boolean),
      ));
      const inbound = serviceName.toLowerCase() === "gateway"
        ? totalIngressConnections
        : inboundServices.length;
      const outbound = outboundServices.length;
      return {
        serviceName,
        status: String(row?.status ?? "DISCONNECTED").toUpperCase() === "PARTIAL" ? "PARTIAL" : (String(row?.status ?? "DISCONNECTED").toUpperCase() === "CONNECTED" ? "CONNECTED" : "DISCONNECTED"),
        localAddress: address,
        inbound,
        outbound,
        inboundServices,
        outboundServices,
      };
    });
  }, [serverMonitorSnapshot]);

  const networkEdges = useMemo<NetworkEdge[]>(() => {
    const rows = Array.isArray(serverMonitorSnapshot?.edges) ? serverMonitorSnapshot.edges : [];
    return rows.map((row: any) => ({
      source: String(row?.sourceService ?? "-"),
      target: String(row?.targetService ?? "-"),
      channelType:
        row?.requestSeen && row?.subscribeSeen
          ? "REQ+SUB"
          : row?.subscribeSeen
            ? "SUB"
            : row?.requestSeen
              ? "REQ"
              : (String(row?.channelType ?? "").toLowerCase().includes("subscribe") && String(row?.channelType ?? "").toLowerCase().includes("request")
                ? "REQ+SUB"
                : String(row?.channelType ?? "").toLowerCase().includes("subscribe")
                  ? "SUB"
                  : String(row?.channelType ?? "").toLowerCase().includes("request")
                    ? "REQ"
                    : "-"),
      topic: [
        ...(Array.isArray(row?.recentRequestTopics) ? row.recentRequestTopics.map((item: any) => String(item?.topic ?? "")).filter(Boolean) : []),
        ...(Array.isArray(row?.recentSubscribeTopics) ? row.recentSubscribeTopics.map((item: any) => String(item?.topic ?? "")).filter(Boolean) : []),
      ].slice(0, 5).join(", ") || "-",
      status: String(row?.status ?? "DISCONNECTED").toUpperCase() === "CONNECTED" ? "CONNECTED" : (String(row?.status ?? "").toUpperCase() === "PARTIAL" ? "CONNECTING" : "DISCONNECTED"),
      lastActiveTime: formatDateTime(row?.lastSeenTime),
      errorCount: String(row?.status ?? "").toUpperCase() === "DISCONNECTED" ? 1 : 0,
    }));
  }, [serverMonitorSnapshot]);

  const networkZkRows = useMemo<ZkStatusRow[]>(() => {
    const rows = Array.isArray(serverMonitorSnapshot?.nodes) ? serverMonitorSnapshot.nodes : [];
    return rows.map((row: any) => ({
      serviceName: String(row?.serviceName ?? "-"),
      role: String(row?.role ?? "-"),
      zkConnected: Boolean(row?.zkConnected),
      nodePath: String(row?.nodePath ?? "-"),
      activeNode: String(row?.active ?? "-"),
      reason: String(row?.reason ?? "-"),
      updateTime: formatDateTime(row?.updateTime),
    }));
  }, [serverMonitorSnapshot]);

  const ingressCards = useMemo(() => {
    const ingress = serverMonitorSnapshot?.ingress ?? {};
    const tcpActive = Number(ingress?.tcp?.activeConnections ?? 0);
    const tcpPeak = Number(ingress?.tcp?.peakConnections ?? 0);
    const websocketActive = Number(ingress?.websocket?.activeConnections ?? 0);
    const websocketPeak = Number(ingress?.websocket?.peakConnections ?? 0);
    const httpActive = Number(ingress?.http?.activeConnections ?? 0);
    const httpPeak = Number(ingress?.http?.peakConnections ?? 0);
    const httpRequests = Number(ingress?.http?.activeRequests ?? 0);
    return [
      { label: "TCP 入连接", value: String(tcpActive), hint: `峰值 ${tcpPeak}` },
      { label: "WebSocket 入连接", value: String(websocketActive), hint: `峰值 ${websocketPeak}` },
      { label: "HTTP 入连接", value: String(httpActive), hint: `请求中 ${httpRequests}，峰值 ${httpPeak}` },
    ];
  }, [serverMonitorSnapshot]);

  async function exportTopologyImage() {
    if (!topologyGraphRef.current) {
      setMessage("当前没有可导出的拓扑图。");
      return;
    }
    try {
      const dataUrl = await topologyGraphRef.current.exportPng();
      if (!dataUrl) {
        setMessage("当前没有可导出的拓扑图。");
        return;
      }
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = `${now.getMonth() + 1}`.padStart(2, "0");
      const dd = `${now.getDate()}`.padStart(2, "0");
      const hh = `${now.getHours()}`.padStart(2, "0");
      const mi = `${now.getMinutes()}`.padStart(2, "0");
      const ss = `${now.getSeconds()}`.padStart(2, "0");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `service-topology-${yyyy}${mm}${dd}-${hh}${mi}${ss}.png`;
      link.click();
    } catch (error: any) {
      setMessage(`导出拓扑图失败：${error?.message || "unknown error"}`);
    }
  }

  function resolveTopologyPoint(event: ReactMouseEvent<SVGSVGElement | SVGGElement>) {
    const svg = topologySvgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const scaleX = 960 / rect.width;
    const scaleY = 400 / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function beginNodeDrag(serviceName: string, event: ReactMouseEvent<SVGGElement>) {
    const point = resolveTopologyPoint(event);
    if (!point) return;
    const current = networkPositions[serviceName] ?? buildNetworkTopologyPositions(networkNodes)[serviceName];
    if (!current) return;
    event.preventDefault();
    setDraggingNode({
      serviceName,
      offsetX: point.x - current.x,
      offsetY: point.y - current.y,
    });
  }

  function updateDraggedNode(event: ReactMouseEvent<SVGSVGElement>) {
    if (!draggingNode) return;
    const point = resolveTopologyPoint(event);
    if (!point) return;
    setNetworkPositions((current) => ({
      ...current,
      [draggingNode.serviceName]: clampNetworkNodePosition({
        x: point.x - draggingNode.offsetX,
        y: point.y - draggingNode.offsetY,
      }),
    }));
  }

  function endNodeDrag() {
    if (draggingNode) {
      setDraggingNode(null);
    }
  }

  function showNodeTooltip(node: NetworkNode, event: ReactMouseEvent<SVGGElement>) {
    const point = resolveTopologyPoint(event);
    if (!point) return;
    const normalized = normalizeNetworkStatus(node.status);
    setNetworkTooltip({
      x: point.x + 14,
      y: point.y + 12,
      title: node.serviceName,
      lines: [
        `Status: ${normalized.text}`,
        `Listen: ${node.localAddress}`,
        `Inbound: ${node.inbound}`,
        `Outbound: ${node.outbound}`,
      ],
    });
  }

  function showEdgeTooltip(edge: NetworkEdge, event: ReactMouseEvent<SVGGElement>) {
    const point = resolveTopologyPoint(event);
    if (!point) return;
    const normalized = normalizeNetworkStatus(edge.status);
    setNetworkTooltip({
      x: point.x + 14,
      y: point.y + 12,
      title: `${edge.source} -> ${edge.target}`,
      lines: [
        `Type: ${edge.channelType}`,
        `Topic: ${edge.topic}`,
        `Status: ${normalized.text}`,
        `Last active: ${edge.lastActiveTime}`,
        `Errors: ${edge.errorCount}`,
      ],
    });
  }

  function hideNetworkTooltip() {
    setNetworkTooltip(null);
  }

  async function openErrorDetail(row: ErrorRow, fallbackIndex: number) {
    setDetailTitle(`错误详情 - ${row.service || "-"}`);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const data = await fetchSystemErrorDetail({
        date: today,
        logDate: (row as any).latestLogDate || (row as any).logDate || today,
        service: row.service,
        index: row.latestIndex ?? row.index ?? fallbackIndex,
      });
      const item = data?.item ?? {};
      const payload = {
        时间: item.time ?? row.time ?? "-",
        级别: item.level ?? row.level ?? "-",
        服务: item.service ?? row.service ?? "-",
        模块: formatModuleName(String(item.module ?? row.module ?? "-")),
        摘要: item.summary ?? row.summary ?? "-",
        次数: row.count ?? 1,
        首次时间: row.firstTime ?? row.time ?? "-",
        最近时间: row.latestTime ?? row.time ?? "-",
        详情: item.detail ?? row.detail ?? "-",
        日志文件: item.file ?? row.file ?? "-",
        标签: item.tags ?? row.tags ?? [],
      };
      setDetailContent(JSON.stringify(payload, null, 2));
    } catch (error: any) {
      setDetailContent(`错误详情获取失败：${error?.message || "unknown error"}`);
    } finally {
      setDetailLoading(false);
    }
  }

  function closeModal() {
    setDetailTitle("");
    setDetailContent("");
    setDetailLoading(false);
  }

  return (
    <section className="section active">
      <PageLoadingOverlay
        visible={!initialOverviewLoaded || !initialErrorsLoaded}
        text="正在加载系统状态数据..."
      />
      <div className="grid system-metrics-grid">
        {metricCards.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="three">
        {summaryCards.map((card) => (
          <div key={card.title} className="box">
            <h3 className="box-title">{card.title}</h3>
            <div className="quick">
              {card.values.map((value) => (
                <span key={value} className="tag blue">{value}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>系统运行情况</h2>
        {message ? <p className="desc">{message}</p> : null}
        <div className="table">
          <table className="resizable-table">
            <colgroup>{Array.from({ length: 3 }).map((_, index) => <col key={index} style={moduleColumns.colStyle(index)} />)}</colgroup>
            <thead>
              <tr>
                <th><div className="th-content"><span>模块</span><span className="col-resize-handle" onMouseDown={(event) => moduleColumns.startResize(0, event)} /></div></th>
                <th><div className="th-content"><span>状态</span><span className="col-resize-handle" onMouseDown={(event) => moduleColumns.startResize(1, event)} /></div></th>
                <th><div className="th-content"><span>说明</span></div></th>
              </tr>
            </thead>
            <tbody>
              {moduleRows.map((row: any) => {
                const normalized = normalizeStatus(row.status);
                return (
                  <tr key={row.module}>
                    <td>{formatModuleName(row.module)}</td>
                    <td><span className={`tag ${normalized.cls}`}>{normalized.text}</span></td>
                    <td title={row.detail}>{row.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>系统监控</h2>
        <div className="tabs">
          <button className={`tab ${activeTab === "error" ? "active" : ""}`} onClick={() => setActiveTab("error")}>错误日志</button>
          <button className={`tab ${activeTab === "server" ? "active" : ""}`} onClick={() => setActiveTab("server")}>服务器监控</button>
          <button className={`tab ${activeTab === "process" ? "active" : ""}`} onClick={() => setActiveTab("process")}>进程监控</button>
          <button className={`tab ${activeTab === "network" ? "active" : ""}`} onClick={() => setActiveTab("network")}>进程网络连接</button>
        </div>

        {activeTab === "error" ? (
          <>
            <p className="desc">仅展示最近 2 天的错误与告警信息。</p>
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 6 }).map((_, index) => <col key={index} style={errorColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    <th><div className="th-content"><span>时间</span><span className="col-resize-handle" onMouseDown={(event) => errorColumns.startResize(0, event)} /></div></th>
                    <th><div className="th-content"><span>级别</span><span className="col-resize-handle" onMouseDown={(event) => errorColumns.startResize(1, event)} /></div></th>
                    <th><div className="th-content"><span>服务</span><span className="col-resize-handle" onMouseDown={(event) => errorColumns.startResize(2, event)} /></div></th>
                    <th><div className="th-content"><span>摘要</span><span className="col-resize-handle" onMouseDown={(event) => errorColumns.startResize(3, event)} /></div></th>
                    <th><div className="th-content"><span>次数</span><span className="col-resize-handle" onMouseDown={(event) => errorColumns.startResize(4, event)} /></div></th>
                    <th><div className="th-content"><span>操作</span></div></th>
                  </tr>
                </thead>
                <tbody>
                  {errors.map((row, index) => (
                    <tr key={`${row.service}-${row.time}-${index}`}>
                      <td title={row.latestTime || row.time}>{row.latestTime || row.time || "-"}</td>
                      <td><span className={`tag ${String(row.level).toUpperCase() === "ERROR" ? "red" : "orange"}`}>{row.level || "-"}</span></td>
                      <td>{row.service || "-"}</td>
                      <td className="table-subtext" title={row.summary}>{row.summary || "-"}</td>
                      <td>{row.count ?? 1}</td>
                      <td><button className="btn light" onClick={() => openErrorDetail(row, index)}>查看</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <button className="btn light" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>上一页</button>
              <span className="pagination-text">第 {currentPage} / {Math.max(pageCount, 1)} 页，共 {total} 条</span>
              <button className="btn light" disabled={pageCount > 0 ? currentPage >= pageCount : errors.length < pageSize} onClick={() => setCurrentPage((page) => page + 1)}>下一页</button>
            </div>
          </>
        ) : null}

        {activeTab === "server" ? (
          <div className="monitor-panel">
            <div className="grid monitor-card-grid">
              <div className="metric">
                <div className="label">当前 CPU</div>
                <div className="num">{formatPercent(serverSnapshot?.cpuUsagePct)}</div>
                <div className="hint">{serverSnapshot?.serverTime || "-"}</div>
              </div>
              <div className="metric">
                <div className="label">当前内存</div>
                <div className="num">{formatPercent(serverSnapshot?.memoryUsagePct)}</div>
                <div className="hint">{`${formatBytes(serverSnapshot?.memoryUsedBytes)} / ${formatBytes(serverSnapshot?.memoryTotalBytes)}`}</div>
              </div>
            </div>
            <div className="monitor-chart-grid">
              <Suspense fallback={<MonitorLazyFallback />}>
                <LineTrendChart title="最近 10 天 CPU 使用率" points={toServerPoints(serverHistory, "cpuUsagePct")} />
              </Suspense>
              <Suspense fallback={<MonitorLazyFallback />}>
                <LineTrendChart title="最近 10 天内存使用率" points={toServerPoints(serverHistory, "memoryUsagePct")} color="#16a34a" />
              </Suspense>
            </div>
          </div>
        ) : null}

        {activeTab === "process" ? (
          <div className="monitor-panel">
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 8 }).map((_, index) => <col key={index} style={processColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    <th><div className="th-content"><span>服务</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(0, event)} /></div></th>
                    <th><div className="th-content"><span>状态</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(1, event)} /></div></th>
                    <th><div className="th-content"><span>PID</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(2, event)} /></div></th>
                    <th><div className="th-content"><span>启动时间</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(3, event)} /></div></th>
                    <th><div className="th-content"><span>运行时长</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(4, event)} /></div></th>
                    <th><div className="th-content"><span>重启次数</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(5, event)} /></div></th>
                    <th><div className="th-content"><span>当前 CPU</span><span className="col-resize-handle" onMouseDown={(event) => processColumns.startResize(6, event)} /></div></th>
                    <th><div className="th-content"><span>当前内存</span></div></th>
                  </tr>
                </thead>
                <tbody>
                  {processSnapshot.map((row: any) => {
                    const normalized = normalizeStatus(String(row?.status ?? ""));
                    const selected = String(row?.serviceName ?? "") === selectedService;
                    return (
                      <tr key={row?.serviceName} className={selected ? "monitor-selected-row" : ""} onClick={() => setSelectedService(String(row?.serviceName ?? ""))}>
                        <td title={`容器状态：${row?.containerStatus || "-"}`}>{row?.serviceName || "-"}</td>
                        <td><span className={`tag ${normalized.cls}`} title={`容器状态：${row?.containerStatus || "-"}`}>{normalized.text}</span></td>
                        <td>{row?.pid || "-"}</td>
                        <td>{row?.startTime || "-"}</td>
                        <td>{formatUptime(row?.uptimeSeconds)}</td>
                        <td>{row?.restartCount ?? 0}</td>
                        <td>{formatPercent(row?.cpuUsagePct)}</td>
                        <td>{formatBytes(row?.memoryUsedBytes)} / {formatPercent(row?.memoryUsagePct)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="quick">
              {processSnapshot.map((row: any) => (
                <button
                  key={row?.serviceName}
                  className={`tab ${selectedService === row?.serviceName ? "active" : ""}`}
                  onClick={() => setSelectedService(String(row?.serviceName ?? ""))}
                >
                  {row?.serviceName || "-"}
                </button>
              ))}
            </div>
            <div className="monitor-chart-grid">
              <Suspense fallback={<MonitorLazyFallback />}>
                <LineTrendChart title={`${selectedService} 最近 10 天 CPU 使用率`} points={toServerPoints(processHistorySeries, "cpuUsagePct")} />
              </Suspense>
              <Suspense fallback={<MonitorLazyFallback />}>
                <LineTrendChart title={`${selectedService} 最近 10 天内存使用率`} points={toServerPoints(processHistorySeries, "memoryUsagePct")} color="#f59e0b" />
              </Suspense>
            </div>
          </div>
        ) : null}

        {activeTab === "network" ? (
          <div className="monitor-panel">
            <div className="grid monitor-card-grid">
              {ingressCards.map((card) => (
                <div key={card.label} className="metric">
                  <div className="label">{card.label}</div>
                  <div className="num">{card.value}</div>
                  <div className="hint">{card.hint}</div>
                </div>
              ))}
            </div>

            <div className="network-topology-card">
              <div className="network-topology-title">服务网络拓扑图</div>
              <div className="network-topology-legend">
                <span><i className="legend-dot green" />正常</span>
                <span><i className="legend-dot orange" />连接中 / 部分异常</span>
                <span><i className="legend-dot red" />断开</span>
              </div>
              <div className="network-topology-actions">
                <button className="btn light" onClick={exportTopologyImage}>导出图片</button>
              </div>
              <Suspense fallback={<MonitorLazyFallback height={520} />}>
                <ServiceTopologyGraph ref={topologyGraphRef} nodes={networkNodes} edges={networkEdges} storageKey={TOPOLOGY_STORAGE_KEY} />
              </Suspense>
            </div>

            <div className="network-topology-grid">
              {networkNodes.map((node) => {
                const normalized = normalizeNetworkStatus(node.status);
                return (
                  <div key={node.serviceName} className="network-node-card">
                    <div className="network-node-head">
                      <div>
                        <div className="network-node-title">{node.serviceName}</div>
                          <div className="network-node-sub">{node.localAddress}</div>
                      </div>
                      <span className={`tag ${normalized.cls}`}>{normalized.text}</span>
                    </div>
                    <div className="kv"><span>监听地址</span><b>{node.localAddress}</b></div>
                    <div className="kv"><span>入向连接</span><b>{node.inbound}</b></div>
                    <div className="network-node-links" title={node.inboundServices.join(", ") || "-"}>
                      <span>来自服务</span>
                      <b>{node.inboundServices.length > 0 ? node.inboundServices.join(", ") : "-"}</b>
                    </div>
                    <div className="kv"><span>出向连接</span><b>{node.outbound}</b></div>
                    <div className="network-node-links" title={node.outboundServices.join(", ") || "-"}>
                      <span>连接到</span>
                      <b>{node.outboundServices.length > 0 ? node.outboundServices.join(", ") : "-"}</b>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="table">
              <table className="resizable-table">
                <thead>
                  <tr>
                    <th><div className="th-content"><span>来源服务</span></div></th>
                    <th><div className="th-content"><span>目标服务</span></div></th>
                    <th><div className="th-content"><span>链路类型</span></div></th>
                    <th><div className="th-content"><span>Topic / 通道</span></div></th>
                    <th><div className="th-content"><span>状态</span></div></th>
                    <th><div className="th-content"><span>最近活跃时间</span></div></th>
                    <th><div className="th-content"><span>错误次数</span></div></th>
                  </tr>
                </thead>
                <tbody>
                  {networkEdges.map((row, index) => {
                    const normalized = normalizeNetworkStatus(row.status);
                    return (
                      <tr key={`${row.source}-${row.target}-${index}`}>
                        <td title={row.source}>{row.source}</td>
                        <td title={row.target}>{row.target}</td>
                        <td title={row.channelType}>{row.channelType}</td>
                        <td title={row.topic}>{row.topic}</td>
                        <td><span className={`tag ${normalized.cls}`}>{normalized.text}</span></td>
                        <td title={row.lastActiveTime}>{row.lastActiveTime}</td>
                        <td>{row.errorCount}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="table">
              <table className="resizable-table">
                <thead>
                  <tr>
                    <th><div className="th-content"><span>服务</span></div></th>
                    <th><div className="th-content"><span>角色</span></div></th>
                    <th><div className="th-content"><span>ZK 连接</span></div></th>
                    <th><div className="th-content"><span>节点路径</span></div></th>
                    <th><div className="th-content"><span>活动节点</span></div></th>
                    <th><div className="th-content"><span>状态原因</span></div></th>
                    <th><div className="th-content"><span>更新时间</span></div></th>
                  </tr>
                </thead>
                <tbody>
                  {networkZkRows.map((row) => (
                    <tr key={row.serviceName}>
                      <td title={row.serviceName}>{row.serviceName}</td>
                      <td title={row.role}>{row.role}</td>
                      <td><span className={`tag ${row.zkConnected ? "green" : "red"}`}>{row.zkConnected ? "已连接" : "断开"}</span></td>
                      <td title={row.nodePath}>{row.nodePath}</td>
                      <td title={row.activeNode}>{row.activeNode}</td>
                      <td title={row.reason}>{row.reason}</td>
                      <td title={row.updateTime}>{row.updateTime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="large" onClose={closeModal}>
        {detailLoading ? <div className="report-loading">正在加载详情...</div> : <pre className="code-block">{detailContent}</pre>}
      </WorkbenchModal>
    </section>
  );
}
