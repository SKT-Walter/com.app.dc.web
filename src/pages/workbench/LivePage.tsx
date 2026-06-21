import { useEffect, useMemo, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { hasActionPermission } from "../../lib/permission";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  batchDeleteOfflineLiveStrategies,
  createGeneration,
  fillLiveStrategyGaps,
  fetchLiveBalanceSnapshotList,
  fetchLiveOrderList,
  fetchLivePositionSnapshotList,
  fetchLiveSelectionDetail,
  fetchLiveSelectionList,
  fetchLiveSignalList,
  fetchLiveStrategyList,
  fetchLiveTradeList,
  fetchQuantIdList,
  fetchSupportedKlineTexts,
  offlineLiveStrategy,
  onlineLiveStrategy,
} from "../../lib/workbenchApi";

type SelectionRow = {
  symbol: string;
  text: string;
  scene: string;
  structure: string;
  confirmation: string;
  risk: string;
  sceneTime: string;
  strategyName: string;
  strategyVersion: string;
  selectionTime: string;
  decision: string;
  reason: string;
  todaySignalCount: string;
  todayOrderCount: string;
  todayTradeCount: string;
  todayPnl: string;
};

type LiveStrategyRow = {
  id: string;
  strategyName: string;
  description: string;
  strategyVersion: string;
  symbolScope: string;
  textScope: string;
  scene: string;
  status: string;
  effectiveTime: string;
  retireTime: string;
  source: string;
  todaySignalCount: string;
  todayOrderCount: string;
  todayTradeCount: string;
  todayPnl: string;
  latestSignalTime: string;
  latestSignalAction: string;
  latestSignalSummary: string;
  payload: string;
};

type LiveSignalRow = {
  createTime: string;
  symbol: string;
  text: string;
  side: string;
  ocType: string;
  type: string;
  scene: string;
  strategyName: string;
  strategyVersion: string;
  price: string;
  stopPrice: string;
  takerPrice: string;
  remark: string;
};

type LiveOrderRow = {
  createTime: string;
  eventTime: string;
  symbol: string;
  quantId: string;
  tradeMode: string;
  side: string;
  ordType: string;
  ordStatus: string;
  execType: string;
  strategyName: string;
  strategyVersion: string;
  scene: string;
  clOrdID: string;
  orderID: string;
  orderQty: string;
  cumQty: string;
  leavesQty: string;
  price: string;
  avgPx: string;
  lastPx: string;
  lastQty: string;
  fee: string;
  rejectText: string;
  realizedPnl: string;
};

type LiveTradeRow = {
  createTime: string;
  eventTime: string;
  symbol: string;
  quantId: string;
  tradeMode: string;
  side: string;
  ordType: string;
  execType: string;
  strategyName: string;
  strategyVersion: string;
  scene: string;
  clOrdID: string;
  orderID: string;
  execID: string;
  lastPx: string;
  lastQty: string;
  fee: string;
  realizedPnl: string;
};

type LivePositionSnapshotRow = {
  quantId: string;
  symbol: string;
  tradeMode: string;
  positionQty: string;
  averagePrice: string;
  currentPrice: string;
  floatingPnl: string;
  updateTime: string;
};

type LiveBalanceSnapshotRow = {
  quantId: string;
  currency: string;
  tradeMode: string;
  venueTypeGW: string;
  accountId: string;
  accountStatus: string;
  positionType: string;
  balance: string;
  floatingPnl: string;
  usedMargin: string;
  wdBalance: string;
  dayRealizedPnl: string;
  holdRealizedPnl: string;
  dayCommission: string;
  freezedMargin: string;
  freezedCommission: string;
  freezedBalance: string;
  eventTime: string;
  updateTime: string;
};

type LiveLlmOverview = {
  sceneCallTotal: number;
  sceneSuccessTotal: number;
  sceneFailTotal: number;
  selectionCallTotal: number;
  selectionSuccessTotal: number;
  selectionFailTotal: number;
};

type PaginationState = {
  page: number;
  pageSize: number;
  total: number;
};

type TimeRangeState = {
  startTime: string;
  endTime: string;
};

type OrderTradeFilterState = TimeRangeState & {
  quantId: string;
  symbol: string;
};

type OrderFilterState = OrderTradeFilterState & {
  ordTypes: string[];
};

type StrategyFilterState = {
  strategyName: string;
  status: string;
  symbol: string;
  scene: string;
};

type BalanceFilterState = {
  quantId: string;
  currency: string;
};

type LiveTab = "strategies" | "signals" | "orders" | "trades" | "positions" | "balances";
type StrategyViewMode = "list" | "cards";

type StrategySceneCard = {
  scene: string;
  rows: LiveStrategyRow[];
};

type StrategySymbolCard = {
  symbol: string;
  scenes: StrategySceneCard[];
  missingScenes: string[];
  coveredCount: number;
  missingCount: number;
  activeCount: number;
  latestEffectiveTime: string;
};

const STRATEGY_SCENE_ORDER = ["trend", "channel", "breakout", "range", "reversal"];

function localDateText(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function todayRange(baseDate = localDateText()): TimeRangeState {
  const today = baseDate;
  return {
    startTime: `${today} 00:00:00`,
    endTime: `${today} 23:59:59`,
  };
}

function todayOrderTradeRange(baseDate = localDateText()): OrderTradeFilterState {
  return {
    ...todayRange(baseDate),
    quantId: "",
    symbol: "",
  };
}

function todayOrderRange(baseDate = localDateText()): OrderFilterState {
  return {
    ...todayOrderTradeRange(baseDate),
    ordTypes: ["LIMIT", "MARKET"],
  };
}

function defaultStrategyFilters(): StrategyFilterState {
  return {
    strategyName: "",
    status: "",
    symbol: "",
    scene: "",
  };
}

function defaultBalanceFilters(): BalanceFilterState {
  return {
    quantId: "",
    currency: "",
  };
}

const DEFAULT_ORDER_TYPE_OPTIONS = [
  "LIMIT",
  "MARKET",
  "STOP",
  "STOP_MARKET",
  "TAKE_PROFIT",
  "TAKE_PROFIT_MARKET",
  "TRAILING_STOP_MARKET",
];

const DEFAULT_ORDER_FILTER_ORD_TYPES = ["LIMIT", "MARKET"];

function isDefaultOrderOrdTypes(value: string[]) {
  if (value.length !== DEFAULT_ORDER_FILTER_ORD_TYPES.length) return false;
  return DEFAULT_ORDER_FILTER_ORD_TYPES.every((ordType) => value.includes(ordType));
}

function shiftDate(dateText: string, days: number) {
  const value = new Date(`${dateText}T00:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function toDateValue(value: string) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const normalized = text.replace("T", " ");
  return normalized.slice(0, 10);
}

function fromDateValue(value: string, boundary: "start" | "end") {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return boundary === "start" ? `${text} 00:00:00` : `${text} 23:59:59`;
}

function textOrDash(value?: string) {
  const text = String(value ?? "").trim();
  return text || "-";
}

function firstNonBlankValue(...values: unknown[]) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function parsePayloadObject(payload?: string) {
  const text = String(payload ?? "").trim();
  if (!text) return {} as Record<string, any>;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeScopeValue(value?: string) {
  const text = String(value ?? "").trim();
  if (!text || text === "*" || text === "-") return "";
  return text;
}

function resolveRegenerateDefaultDays(text?: string) {
  const normalized = String(text ?? "").trim().toLowerCase();
  return normalized === "1m" ? 365 : 730;
}

function resolveRegenerateText(row: LiveStrategyRow, payload: Record<string, any>) {
  const nestedPayload = payload?.payload ?? {};
  const requestPayload = payload?.requestPayload ?? {};
  const backtestParam = payload?.backtestParam ?? {};
  return firstNonBlankValue(
    normalizeScopeValue(row.textScope),
    payload?.text,
    payload?.timeframe,
    nestedPayload?.text,
    nestedPayload?.timeframe,
    requestPayload?.text,
    requestPayload?.timeframe,
    backtestParam?.text,
    backtestParam?.timeframe,
  );
}

function resolveRegenerateSymbol(row: LiveStrategyRow, payload: Record<string, any>) {
  const nestedPayload = payload?.payload ?? {};
  const requestPayload = payload?.requestPayload ?? {};
  const backtestParam = payload?.backtestParam ?? {};
  return firstNonBlankValue(
    normalizeScopeValue(row.symbolScope),
    payload?.symbol,
    payload?.symbols,
    nestedPayload?.symbol,
    nestedPayload?.symbols,
    requestPayload?.symbol,
    requestPayload?.symbols,
    backtestParam?.symbol,
    backtestParam?.symbols,
  );
}

function sanitizeDisplayTime(value?: string) {
  const text = String(value ?? "").trim();
  if (!text || text.startsWith("1970-01-01")) return "";
  return text;
}

function formatEpochMillis(value: number) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "-";
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hour = `${date.getHours()}`.padStart(2, "0");
  const minute = `${date.getMinutes()}`.padStart(2, "0");
  const second = `${date.getSeconds()}`.padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

function formatDisplayDateTime(value?: string) {
  const text = sanitizeDisplayTime(value);
  if (!text) return "-";
  if (/^\d{11,17}$/.test(text)) {
    const numeric = Number(text);
    if (Number.isFinite(numeric) && numeric > 0) {
      return formatEpochMillis(numeric);
    }
  }
  const normalized = text.replace("T", " ").replace(/\.\d+$/, "");
  return normalized || "-";
}

function toSortableTime(value?: string) {
  const text = sanitizeDisplayTime(value);
  if (!text) return 0;
  if (/^\d{11,17}$/.test(text)) {
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric : 0;
  }
  const normalized = text.replace(" ", "T");
  const time = Date.parse(normalized);
  return Number.isFinite(time) ? time : 0;
}

function formatCompactNumber(value?: string | number) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "-";
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(6).replace(/\.?0+$/, "");
}

function formatNumberOrDash(value?: string | number) {
  const text = String(value ?? "").trim();
  if (!text) return "-";
  return formatCompactNumber(text);
}

function parseNumericValue(value?: string | number) {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function humanDecision(value: string) {
  const text = String(value ?? "").trim().toUpperCase();
  if (!text) return "-";
  if (text === "NO_TRADE") return "暂不交易";
  if (text === "WATCH") return "继续观察";
  if (text === "SELECT") return "已选中";
  return value;
}

function humanStatus(value: string) {
  const text = String(value ?? "").trim().toUpperCase();
  if (!text) return "-";
  if (text === "ACTIVE") return "已上线";
  if (text === "OFFLINE") return "已下线";
  return value;
}

function humanScene(value: string) {
  const scene = String(value ?? "").trim().toLowerCase();
  if (!scene) return "-";
  if (scene === "trend") return "趋势";
  if (scene === "range") return "震荡";
  if (scene === "channel") return "通道";
  if (scene === "breakout") return "突破";
  if (scene === "reversal") return "反转";
  if (scene === "no_trade") return "暂不交易";
  return value;
}

function humanStructure(value: string) {
  const text = String(value ?? "").trim().toUpperCase();
  if (!text || text === "-") return "-";
  if (text === "TREND_UP") return "上升趋势";
  if (text === "TREND_DOWN") return "下降趋势";
  if (text === "RANGE") return "震荡结构";
  if (text === "CHANNEL_UP") return "上行通道";
  if (text === "CHANNEL_DOWN") return "下行通道";
  if (text === "BREAKOUT_UP") return "向上突破";
  if (text === "BREAKOUT_DOWN") return "向下突破";
  return value;
}

function humanConfirmation(value: string) {
  const text = String(value ?? "").trim().toUpperCase();
  if (!text || text === "-") return "-";
  if (text === "STRONG_CONFIRM") return "强确认";
  if (text === "CONFIRM") return "确认";
  if (text === "WEAK_CONFIRM") return "弱确认";
  if (text === "UNKNOWN") return "未知";
  if (text === "NONE") return "无";
  return value;
}

function humanRisk(value: string) {
  const text = String(value ?? "").trim().toUpperCase();
  if (!text || text === "-") return "-";
  if (text === "LOW") return "低";
  if (text === "MEDIUM") return "中";
  if (text === "HIGH") return "高";
  return value;
}

function humanSelectionReason(value: string) {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text || text === "-") return "-";
  if (text === "no_directionally_compatible_candidates") return "没有方向兼容的候选策略";
  if (text === "single_active_candidate") return "只有一个可用候选策略";
  if (text === "no_candidates") return "没有候选策略";
  if (text === "scene_null") return "场景结果为空";
  if (text === "no_trade") return "当前判断暂不交易";
  return value;
}

function formatStrategyBadge(row: LiveStrategyRow) {
  const strategy = String(row.strategyName ?? "").trim();
  const version = String(row.strategyVersion ?? "").trim();
  if (!strategy) return "-";
  return version ? `${strategy}@${version}` : strategy;
}

function resolveStrategyTokenTone(row: LiveStrategyRow) {
  const pnl = parseNumericValue(row.todayPnl);
  const orderCount = parseNumericValue(row.todayOrderCount);
  const signalCount = parseNumericValue(row.todaySignalCount);
  if (pnl > 0) return "profit";
  if (pnl < 0) return "loss";
  if (orderCount > 0) return "order";
  if (signalCount > 0) return "signal";
  return row.status === "ACTIVE" ? "active" : "offline";
}

function buildStrategyTokenTitle(row: LiveStrategyRow) {
  return [
    formatStrategyBadge(row),
    `状态：${humanStatus(row.status)}`,
    `信号：${formatNumberOrDash(row.todaySignalCount)}`,
    `订单：${formatNumberOrDash(row.todayOrderCount)}`,
    `成交：${formatNumberOrDash(row.todayTradeCount)}`,
    `盈亏：${formatNumberOrDash(row.todayPnl)}`,
  ].join("\n");
}

function normalizeSelectionRow(item: any): SelectionRow {
  const sceneAnalysis = item?.sceneAnalysis ?? {};
  const selection = item?.selection ?? {};
  return {
    symbol: textOrDash(item?.symbol ?? sceneAnalysis?.symbol),
    text: textOrDash(item?.text ?? sceneAnalysis?.text),
    scene: String(item?.scene ?? sceneAnalysis?.scene ?? ""),
    structure: textOrDash(sceneAnalysis?.h1Structure ?? sceneAnalysis?.structure ?? sceneAnalysis?.marketStructure),
    confirmation: textOrDash(sceneAnalysis?.m15Confirmation ?? sceneAnalysis?.confirmation),
    risk: textOrDash(selection?.risk ?? selection?.riskLevel),
    sceneTime: sanitizeDisplayTime(
      item?.sceneTime
        ?? sceneAnalysis?.runTime
        ?? sceneAnalysis?.analysisTime
        ?? sceneAnalysis?.createTime
        ?? sceneAnalysis?.eventTime,
    ),
    strategyName: textOrDash(selection?.strategyName ?? item?.strategyName),
    strategyVersion: textOrDash(selection?.strategyVersion ?? item?.strategyVersion),
    selectionTime: sanitizeDisplayTime(item?.selectionTime ?? selection?.selectionTime ?? selection?.createTime ?? selection?.eventTime),
    decision: String(selection?.decision ?? item?.decision ?? ""),
    reason: textOrDash(selection?.reason ?? item?.reason),
    todaySignalCount: String(item?.todaySignalCount ?? 0),
    todayOrderCount: String(item?.todayOrderCount ?? 0),
    todayTradeCount: String(item?.todayTradeCount ?? 0),
    todayPnl: formatCompactNumber(item?.todayPnl ?? 0),
  };
}

function sortSelectionRows(rows: SelectionRow[]) {
  return [...rows].sort((left, right) => {
    const leftSelectionTime = toSortableTime(left.selectionTime);
    const rightSelectionTime = toSortableTime(right.selectionTime);
    if (rightSelectionTime !== leftSelectionTime) {
      return rightSelectionTime - leftSelectionTime;
    }

    const leftSceneTime = toSortableTime(left.sceneTime);
    const rightSceneTime = toSortableTime(right.sceneTime);
    if (rightSceneTime !== leftSceneTime) {
      return rightSceneTime - leftSceneTime;
    }

    const leftLatest = Math.max(leftSelectionTime, leftSceneTime);
    const rightLatest = Math.max(rightSelectionTime, rightSceneTime);
    if (rightLatest !== leftLatest) {
      return rightLatest - leftLatest;
    }

    return String(left.symbol ?? "").localeCompare(String(right.symbol ?? ""));
  });
}

function normalizeStrategyRow(item: any): LiveStrategyRow {
  return {
    id: String(item?.id ?? `${item?.strategyName ?? ""}-${item?.strategyVersion ?? ""}-${item?.symbolScope ?? ""}-${item?.effectiveTime ?? ""}`),
    strategyName: textOrDash(item?.strategyName),
    description: textOrDash(item?.description),
    strategyVersion: textOrDash(item?.strategyVersion),
    symbolScope: textOrDash(item?.symbolScope),
    textScope: textOrDash(item?.textScope),
    scene: String(item?.scene ?? ""),
    status: String(item?.status ?? ""),
    effectiveTime: sanitizeDisplayTime(item?.effectiveTime),
    retireTime: sanitizeDisplayTime(item?.retireTime),
    source: textOrDash(item?.source),
    todaySignalCount: String(item?.todaySignalCount ?? 0),
    todayOrderCount: String(item?.todayOrderCount ?? 0),
    todayTradeCount: String(item?.todayTradeCount ?? 0),
    todayPnl: formatCompactNumber(item?.todayPnl ?? 0),
    latestSignalTime: sanitizeDisplayTime(item?.latestSignalTime),
    latestSignalAction: textOrDash(item?.latestSignalAction),
    latestSignalSummary: textOrDash(item?.latestSignalSummary),
    payload: String(item?.payload ?? ""),
  };
}

function normalizeSignalRow(item: any): LiveSignalRow {
  return {
    createTime: sanitizeDisplayTime(item?.createTime),
    symbol: textOrDash(item?.symbol),
    text: textOrDash(item?.text),
    side: textOrDash(item?.side),
    ocType: textOrDash(item?.ocType),
    type: textOrDash(item?.type),
    scene: String(item?.scene ?? ""),
    strategyName: textOrDash(item?.strategyName),
    strategyVersion: textOrDash(item?.strategyVersion),
    price: textOrDash(item?.price),
    stopPrice: textOrDash(item?.stopPrice),
    takerPrice: textOrDash(item?.takerPrice),
    remark: textOrDash(item?.remark),
  };
}

function normalizeOrderRow(item: any): LiveOrderRow {
  return {
    createTime: sanitizeDisplayTime(item?.createTime),
    eventTime: sanitizeDisplayTime(item?.eventTime),
    symbol: textOrDash(item?.symbol),
    quantId: textOrDash(item?.quantId),
    tradeMode: textOrDash(item?.tradeMode),
    side: textOrDash(item?.side),
    ordType: textOrDash(item?.ordType),
    ordStatus: textOrDash(item?.ordStatus),
    execType: textOrDash(item?.execType),
    strategyName: textOrDash(item?.strategyName),
    strategyVersion: textOrDash(item?.strategyVersion),
    scene: String(item?.scene ?? ""),
    clOrdID: textOrDash(item?.clOrdID),
    orderID: textOrDash(item?.orderID),
    orderQty: textOrDash(item?.orderQty),
    cumQty: textOrDash(item?.cumQty),
    leavesQty: textOrDash(item?.leavesQty),
    price: textOrDash(item?.price),
    avgPx: textOrDash(item?.avgPx),
    lastPx: textOrDash(item?.lastPx),
    lastQty: textOrDash(item?.lastQty),
    fee: formatCompactNumber(item?.fee ?? 0),
    rejectText: textOrDash(item?.rejectText),
    realizedPnl: formatCompactNumber(item?.realizedPnl ?? 0),
  };
}

function normalizeTradeRow(item: any): LiveTradeRow {
  return {
    createTime: sanitizeDisplayTime(item?.createTime),
    eventTime: sanitizeDisplayTime(item?.eventTime),
    symbol: textOrDash(item?.symbol),
    quantId: textOrDash(item?.quantId),
    tradeMode: textOrDash(item?.tradeMode),
    side: textOrDash(item?.side),
    ordType: textOrDash(item?.ordType),
    execType: textOrDash(item?.execType),
    strategyName: textOrDash(item?.strategyName),
    strategyVersion: textOrDash(item?.strategyVersion),
    scene: String(item?.scene ?? ""),
    clOrdID: textOrDash(item?.clOrdID),
    orderID: textOrDash(item?.orderID),
    execID: textOrDash(item?.execID),
    lastPx: textOrDash(item?.lastPx),
    lastQty: textOrDash(item?.lastQty),
    fee: formatCompactNumber(item?.fee ?? 0),
    realizedPnl: formatCompactNumber(item?.realizedPnl ?? 0),
  };
}

function normalizePositionSnapshotRow(item: any): LivePositionSnapshotRow {
  return {
    quantId: textOrDash(item?.quantId),
    symbol: textOrDash(item?.symbol),
    tradeMode: textOrDash(item?.tradeMode),
    positionQty: formatCompactNumber(item?.positionQty ?? 0),
    averagePrice: formatCompactNumber(item?.averagePrice ?? 0),
    currentPrice: formatNumberOrDash(item?.currentPrice),
    floatingPnl: formatNumberOrDash(item?.floatingPnl),
    updateTime: formatDisplayDateTime(item?.updateTime),
  };
}

function normalizeBalanceSnapshotRow(item: any): LiveBalanceSnapshotRow {
  return {
    quantId: textOrDash(item?.quantId),
    currency: textOrDash(item?.currency),
    tradeMode: textOrDash(item?.tradeMode),
    venueTypeGW: textOrDash(item?.venueTypeGW),
    accountId: textOrDash(item?.accountId),
    accountStatus: textOrDash(item?.accountStatus),
    positionType: textOrDash(item?.positionType),
    balance: formatCompactNumber(item?.balance ?? 0),
    floatingPnl: formatCompactNumber(item?.floatingPnl ?? 0),
    usedMargin: formatCompactNumber(item?.usedMargin ?? 0),
    wdBalance: formatCompactNumber(item?.wdBalance ?? 0),
    dayRealizedPnl: formatCompactNumber(item?.dayRealizedPnl ?? 0),
    holdRealizedPnl: formatCompactNumber(item?.holdRealizedPnl ?? 0),
    dayCommission: formatCompactNumber(item?.dayCommission ?? 0),
    freezedMargin: formatCompactNumber(item?.freezedMargin ?? 0),
    freezedCommission: formatCompactNumber(item?.freezedCommission ?? 0),
    freezedBalance: formatCompactNumber(item?.freezedBalance ?? 0),
    eventTime: formatDisplayDateTime(item?.eventTime),
    updateTime: formatDisplayDateTime(item?.updateTime),
  };
}

function normalizeLlmOverview(value: any): LiveLlmOverview {
  return {
    sceneCallTotal: Number(value?.sceneCallTotal ?? 0),
    sceneSuccessTotal: Number(value?.sceneSuccessTotal ?? 0),
    sceneFailTotal: Number(value?.sceneFailTotal ?? 0),
    selectionCallTotal: Number(value?.selectionCallTotal ?? 0),
    selectionSuccessTotal: Number(value?.selectionSuccessTotal ?? 0),
    selectionFailTotal: Number(value?.selectionFailTotal ?? 0),
  };
}

function firstSymbolText(rows: SelectionRow[], fallbackText = "15m") {
  return rows.find((row) => row.text !== "-")?.text ?? fallbackText;
}

function pickSymbols(rows: SelectionRow[]) {
  return Array.from(new Set(rows.map((row) => row.symbol).filter((value) => value && value !== "-")));
}

function PaginationBar({
  pagination,
  onPrev,
  onNext,
}: {
  pagination: PaginationState;
  onPrev: () => void;
  onNext: () => void;
}) {
  const totalPages = Math.max(1, Math.ceil((pagination.total || 0) / pagination.pageSize));
  return (
    <div className="pagination-bar">
      <div className="pagination-summary">
        共 {pagination.total} 条，第 {pagination.page} / {totalPages} 页
      </div>
      <div className="pagination-actions">
        <button className="btn light" onClick={onPrev} disabled={pagination.page <= 1}>
          上一页
        </button>
        <button className="btn light" onClick={onNext} disabled={pagination.page >= totalPages}>
          下一页
        </button>
      </div>
    </div>
  );
}

export function WorkbenchLivePage() {
  const canGenerate = hasActionPermission("generate.create");
  const canBatchGenerate = hasActionPermission("generate.batchCreate");
  const canOnline = hasActionPermission("live.online");
  const canOffline = hasActionPermission("live.offline");
  const canGapFill = hasActionPermission("live.gapFill");
  const canBatchDeleteOffline = hasActionPermission("live.batchDeleteOffline");
  const initialReportDate = localDateText();
  const strategyColumns = useResizableColumns([220, 176, 280, 88, 120, 88, 88, 88, 260, 260, 160, 160, 110], 88);
  const signalColumns = useResizableColumns([168, 120, 72, 72, 72, 88, 88, 150, 88, 100, 100, 100, 220], 88);
  const orderColumns = useResizableColumns([168, 168, 120, 88, 160, 72, 104, 104, 104, 160, 88, 88, 168, 168, 96, 96, 96, 96, 96, 96, 96, 96, 110, 180], 88);
  const tradeColumns = useResizableColumns([168, 168, 120, 88, 160, 72, 104, 104, 160, 88, 88, 168, 168, 168, 96, 96, 96, 110], 88);
  const positionColumns = useResizableColumns([160, 140, 108, 120, 120, 120, 120, 168], 88);
  const balanceColumns = useResizableColumns([160, 96, 108, 120, 120, 120, 168], 88);

  const [symbols, setSymbols] = useState<string[]>([]);
  const [quantIds, setQuantIds] = useState<string[]>([]);
  const [selections, setSelections] = useState<SelectionRow[]>([]);
  const [liveRows, setLiveRows] = useState<LiveStrategyRow[]>([]);
  const [strategyPagination, setStrategyPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [llmOverview, setLlmOverview] = useState<LiveLlmOverview | null>(null);
  const [activeTab, setActiveTab] = useState<LiveTab>("strategies");
  const [signalRows, setSignalRows] = useState<LiveSignalRow[]>([]);
  const [orderRows, setOrderRows] = useState<LiveOrderRow[]>([]);
  const [tradeRows, setTradeRows] = useState<LiveTradeRow[]>([]);
  const [positionRows, setPositionRows] = useState<LivePositionSnapshotRow[]>([]);
  const [balanceRows, setBalanceRows] = useState<LiveBalanceSnapshotRow[]>([]);
  const [signalPagination, setSignalPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [orderPagination, setOrderPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [tradePagination, setTradePagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [positionPagination, setPositionPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [balancePagination, setBalancePagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [reportDate, setReportDate] = useState(initialReportDate);
  const [strategyFilters, setStrategyFilters] = useState<StrategyFilterState>(defaultStrategyFilters());
  const [strategyQueryFilters, setStrategyQueryFilters] = useState<StrategyFilterState>(defaultStrategyFilters());
  const [signalRange, setSignalRange] = useState<TimeRangeState>(todayRange(initialReportDate));
  const [signalQueryRange, setSignalQueryRange] = useState<TimeRangeState>(todayRange(initialReportDate));
  const [orderRange, setOrderRange] = useState<OrderFilterState>(todayOrderRange(initialReportDate));
  const [orderQueryRange, setOrderQueryRange] = useState<OrderFilterState>(todayOrderRange(initialReportDate));
  const [tradeRange, setTradeRange] = useState<OrderTradeFilterState>(todayOrderTradeRange(initialReportDate));
  const [tradeQueryRange, setTradeQueryRange] = useState<OrderTradeFilterState>(todayOrderTradeRange(initialReportDate));
  const [positionFilters, setPositionFilters] = useState<OrderTradeFilterState>(todayOrderTradeRange(initialReportDate));
  const [positionQueryFilters, setPositionQueryFilters] = useState<OrderTradeFilterState>(todayOrderTradeRange(initialReportDate));
  const [balanceFilters, setBalanceFilters] = useState<BalanceFilterState>(defaultBalanceFilters());
  const [balanceQueryFilters, setBalanceQueryFilters] = useState<BalanceFilterState>(defaultBalanceFilters());
  const [message, setMessage] = useState("");
  const [initialSelectionsLoaded, setInitialSelectionsLoaded] = useState(false);
  const [initialStrategiesLoaded, setInitialStrategiesLoaded] = useState(false);
  const [strategyReloadTick, setStrategyReloadTick] = useState(0);
  const [strategyViewMode, setStrategyViewMode] = useState<StrategyViewMode>("list");
  const [gapFillBusyKey, setGapFillBusyKey] = useState("");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [defaultText, setDefaultText] = useState("15m");
  const [selectionExpanded, setSelectionExpanded] = useState(false);
  const orderTypeOptions = useMemo(() => {
    const dynamic = orderRows
      .map((row) => String(row.ordType ?? "").trim().toUpperCase())
      .filter((value) => value && value !== "-");
    return Array.from(new Set([...DEFAULT_ORDER_TYPE_OPTIONS, ...dynamic]));
  }, [orderRows]);

  const activeText = useMemo(() => firstSymbolText(selections, defaultText), [defaultText, selections]);
  const subscribedSymbolsText = useMemo(() => (symbols.length > 0 ? symbols.join(" / ") : "-"), [symbols]);
  const strategyCards = useMemo<StrategySymbolCard[]>(() => {
    const subscribedSymbolSet = new Set(
      symbols.map((item) => String(item ?? "").trim().toUpperCase()).filter(Boolean),
    );
    const cardMap = new Map<string, Map<string, LiveStrategyRow[]>>();
    liveRows.forEach((row) => {
      const symbolParts = String(row.symbolScope ?? "")
        .split(/[;,/|]/)
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean);
      const uniqueSymbols = (symbolParts.length > 0 ? Array.from(new Set(symbolParts)) : [])
        .filter((symbol) => subscribedSymbolSet.size === 0 || subscribedSymbolSet.has(symbol));
      const scene = String(row.scene ?? "").trim().toLowerCase();
      uniqueSymbols.forEach((symbol) => {
        const sceneMap = cardMap.get(symbol) ?? new Map<string, LiveStrategyRow[]>();
        const rows = sceneMap.get(scene) ?? [];
        rows.push(row);
        sceneMap.set(scene, rows);
        cardMap.set(symbol, sceneMap);
      });
    });
    symbols
      .map((item) => String(item ?? "").trim().toUpperCase())
      .filter(Boolean)
      .forEach((symbol) => {
        if (!cardMap.has(symbol)) {
          cardMap.set(symbol, new Map<string, LiveStrategyRow[]>());
        }
      });
    return Array.from(cardMap.entries())
      .map(([symbol, sceneMap]) => {
        const scenes = STRATEGY_SCENE_ORDER.map((scene) => {
          const rows = [...(sceneMap.get(scene) ?? [])].sort((left, right) => {
            if (left.status !== right.status) {
              return left.status === "ACTIVE" ? -1 : 1;
            }
            return toSortableTime(right.effectiveTime || right.retireTime) - toSortableTime(left.effectiveTime || left.retireTime);
          });
          return { scene, rows };
        });
        const coveredCount = scenes.filter((item) => item.rows.length > 0).length;
        const latestEffectiveTime = scenes
          .flatMap((item) => item.rows)
          .map((row) => sanitizeDisplayTime(row.effectiveTime))
          .sort((left, right) => toSortableTime(right) - toSortableTime(left))[0] || "";
        const activeCount = scenes.flatMap((item) => item.rows).filter((row) => row.status === "ACTIVE").length;
        const missingScenes = scenes.filter((item) => item.rows.length === 0).map((item) => item.scene);
        return {
          symbol,
          scenes,
          missingScenes,
          coveredCount,
          missingCount: STRATEGY_SCENE_ORDER.length - coveredCount,
          activeCount,
          latestEffectiveTime,
        };
      })
      .sort((left, right) => {
        if (left.missingCount !== right.missingCount) return left.missingCount - right.missingCount;
        return left.symbol.localeCompare(right.symbol);
      });
  }, [liveRows, symbols]);
  const strategyCardSummary = useMemo(() => {
    const total = strategyCards.length;
    const full = strategyCards.filter((item) => item.missingCount === 0).length;
    const missingOne = strategyCards.filter((item) => item.missingCount === 1).length;
    const missingTwoPlus = strategyCards.filter((item) => item.missingCount >= 2).length;
    return { total, full, missingOne, missingTwoPlus };
  }, [strategyCards]);
  const strategySceneGapSummary = useMemo(() => {
    return STRATEGY_SCENE_ORDER.map((scene) => ({
      scene,
      missingCount: strategyCards.filter((card) => card.missingScenes.includes(scene)).length,
    })).sort((left, right) => right.missingCount - left.missingCount);
  }, [strategyCards]);
  const totalMissingSceneCount = useMemo(
    () => strategyCards.reduce((sum, card) => sum + card.missingScenes.length, 0),
    [strategyCards],
  );

  function syncReportDate(nextDateRaw: any) {
    const nextDate = String(nextDateRaw ?? "").trim();
    if (!nextDate || nextDate === reportDate) return;
    const previousDate = reportDate;
    const previousSignalDefault = todayRange(previousDate);
    const nextSignalDefault = todayRange(nextDate);
    const previousOrderDefault = todayOrderRange(previousDate);
    const nextOrderDefault = todayOrderRange(nextDate);
    const previousTradeDefault = todayOrderTradeRange(previousDate);
    const nextTradeDefault = todayOrderTradeRange(nextDate);
    setReportDate(nextDate);
    setSignalRange((current) => (
      current.startTime === previousSignalDefault.startTime && current.endTime === previousSignalDefault.endTime
        ? nextSignalDefault
        : current
    ));
    setSignalQueryRange((current) => (
      current.startTime === previousSignalDefault.startTime && current.endTime === previousSignalDefault.endTime
        ? nextSignalDefault
        : current
    ));
    setOrderRange((current) => (
      current.startTime === previousOrderDefault.startTime
        && current.endTime === previousOrderDefault.endTime
        && !current.quantId
        && !current.symbol
        && isDefaultOrderOrdTypes(current.ordTypes)
        ? nextOrderDefault
        : current
    ));
    setOrderQueryRange((current) => (
      current.startTime === previousOrderDefault.startTime
        && current.endTime === previousOrderDefault.endTime
        && !current.quantId
        && !current.symbol
        && isDefaultOrderOrdTypes(current.ordTypes)
        ? nextOrderDefault
        : current
    ));
    setTradeRange((current) => (
      current.startTime === previousTradeDefault.startTime
        && current.endTime === previousTradeDefault.endTime
        && !current.quantId
        && !current.symbol
        ? nextTradeDefault
        : current
    ));
    setTradeQueryRange((current) => (
      current.startTime === previousTradeDefault.startTime
        && current.endTime === previousTradeDefault.endTime
        && !current.quantId
        && !current.symbol
        ? nextTradeDefault
        : current
    ));
  }

  useEffect(() => {
    let cancelled = false;
    const loadSelections = async () => {
      try {
        const kline = await fetchSupportedKlineTexts();
        if (cancelled) return;
        setDefaultText(kline.defaultText);
        const data = await fetchLiveSelectionList({ text: kline.defaultText, limit: 200 });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        const rows = sortSelectionRows(items.map(normalizeSelectionRow));
        setSelections(rows);
        setSymbols(pickSymbols(rows));
        setLlmOverview(normalizeLlmOverview(data?.llmOverview));
        syncReportDate(data?.date);
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当前实盘选择获取失败：${error?.message || "unknown error"}`);
        }
      } finally {
        if (!cancelled) {
          setInitialSelectionsLoaded(true);
        }
      }
    };
    loadSelections();
    const timer = window.setInterval(loadSelections, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadQuantIds = async () => {
      try {
        const data = await fetchQuantIdList({ limit: 500 });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        const ids = items
          .map((item: any) => String(item?.quantId ?? "").trim())
          .filter(Boolean);
        setQuantIds(Array.from(new Set(ids)));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`QuantId 列表获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    loadQuantIds();
    const timer = window.setInterval(loadQuantIds, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadStrategies = async () => {
      try {
        const requestPage = strategyViewMode === "cards" ? 1 : strategyPagination.page;
        const requestPageSize = strategyViewMode === "cards" ? 500 : strategyPagination.pageSize;
        const data = await fetchLiveStrategyList({
          date: reportDate,
          page: requestPage,
          pageSize: requestPageSize,
          strategyName: strategyQueryFilters.strategyName,
          status: strategyQueryFilters.status,
          symbol: strategyQueryFilters.symbol,
          scene: strategyQueryFilters.scene,
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setLiveRows(items.map(normalizeStrategyRow));
        syncReportDate(data?.date);
        setStrategyPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: strategyViewMode === "cards" ? current.page : Number(data?.page ?? current.page),
          pageSize: strategyViewMode === "cards" ? current.pageSize : Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当前运行实盘策略获取失败：${error?.message || "unknown error"}`);
        }
      } finally {
        if (!cancelled) {
          setInitialStrategiesLoaded(true);
        }
      }
    };
    loadStrategies();
    const timer = window.setInterval(loadStrategies, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [reportDate, strategyPagination.page, strategyPagination.pageSize, strategyReloadTick, strategyQueryFilters, strategyViewMode]);

  useEffect(() => {
    if (activeTab !== "signals") return;
    let cancelled = false;
    const loadSignals = async () => {
      try {
        const data = await fetchLiveSignalList({
          startTime: signalQueryRange.startTime,
          endTime: signalQueryRange.endTime,
          symbols,
          text: activeText,
          page: signalPagination.page,
          pageSize: signalPagination.pageSize,
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setSignalRows(items.map(normalizeSignalRow));
        setSignalPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`信号记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    loadSignals();
    const timer = window.setInterval(loadSignals, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, symbols, activeText, signalQueryRange, signalPagination.page, signalPagination.pageSize]);

  useEffect(() => {
    if (activeTab !== "orders") return;
    let cancelled = false;
    const loadOrders = async () => {
      try {
        const data = await fetchLiveOrderList({
          startTime: orderQueryRange.startTime,
          endTime: orderQueryRange.endTime,
          symbol: orderQueryRange.symbol,
          quantId: orderQueryRange.quantId,
          ordTypes: orderQueryRange.ordTypes,
          page: orderPagination.page,
          pageSize: orderPagination.pageSize,
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setOrderRows(items.map(normalizeOrderRow));
        setOrderPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`订单记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    loadOrders();
    const timer = window.setInterval(loadOrders, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, orderQueryRange, orderPagination.page, orderPagination.pageSize]);

  useEffect(() => {
    if (activeTab !== "trades") return;
    let cancelled = false;
    const loadTrades = async () => {
      try {
        const data = await fetchLiveTradeList({
          startTime: tradeQueryRange.startTime,
          endTime: tradeQueryRange.endTime,
          symbol: tradeQueryRange.symbol,
          quantId: tradeQueryRange.quantId,
          page: tradePagination.page,
          pageSize: tradePagination.pageSize,
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setTradeRows(items.map(normalizeTradeRow));
        setTradePagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`成交记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    loadTrades();
    const timer = window.setInterval(loadTrades, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, tradeQueryRange, tradePagination.page, tradePagination.pageSize]);

  useEffect(() => {
    if (activeTab !== "positions") return;
    let cancelled = false;
    const loadPositions = async () => {
      try {
        const data = await fetchLivePositionSnapshotList({
          quantId: positionQueryFilters.quantId,
          symbol: positionQueryFilters.symbol,
          page: positionPagination.page,
          pageSize: positionPagination.pageSize,
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setPositionRows(items.map(normalizePositionSnapshotRow));
        setPositionPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`持仓记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    loadPositions();
    const timer = window.setInterval(loadPositions, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, positionQueryFilters, positionPagination.page, positionPagination.pageSize]);

  useEffect(() => {
    if (activeTab !== "balances") return;
    let cancelled = false;
    const loadBalances = async () => {
      try {
        const data = await fetchLiveBalanceSnapshotList({
          quantId: balanceQueryFilters.quantId,
          currency: balanceQueryFilters.currency,
          page: balancePagination.page,
          pageSize: balancePagination.pageSize,
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setBalanceRows(items.map(normalizeBalanceSnapshotRow));
        setBalancePagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`资金记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    loadBalances();
    const timer = window.setInterval(loadBalances, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, balanceQueryFilters, balancePagination.page, balancePagination.pageSize]);

  async function openSelectionDetail(row: SelectionRow, target: "scene" | "selection") {
    setDetailTitle(target === "scene" ? `${row.symbol} 场景详情` : `${row.symbol} 策略详情`);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const data = await fetchLiveSelectionDetail({ symbol: row.symbol, text: row.text === "-" ? "" : row.text });
      const content =
        target === "scene"
          ? JSON.stringify(data?.sceneAnalysis ?? data?.item?.sceneAnalysis ?? {}, null, 2)
          : JSON.stringify(data?.selection ?? data?.item?.selection ?? {}, null, 2);
      setDetailContent(content || "暂无内容");
    } catch (error: any) {
      setDetailContent(`加载失败：${error?.message || "unknown error"}`);
    } finally {
      setDetailLoading(false);
    }
  }

  function closeModal() {
    setDetailTitle("");
    setDetailContent("");
    setDetailLoading(false);
  }

  async function handleOnline(row: LiveStrategyRow) {
    try {
      await onlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbolScope,
        text: row.textScope,
      });
      setMessage(`策略已上线：${row.strategyName}`);
      setStrategyReloadTick((current) => current + 1);
    } catch (error: any) {
      setMessage(`上线失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleOffline(row: LiveStrategyRow) {
    try {
      await offlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbolScope,
        text: row.textScope,
      });
      setMessage(`策略已下线：${row.strategyName}`);
      setStrategyReloadTick((current) => current + 1);
    } catch (error: any) {
      setMessage(`下线失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleBatchDeleteOfflineStrategies() {
    const offlineRows = liveRows.filter((row) => row.status === "OFFLINE");
    if (offlineRows.length === 0) {
      setMessage("批量删除失败：当前页没有已下线策略");
      return;
    }
    const confirmed = window.confirm(
      `确认批量删除当前页已下线策略？\n\n当前页已下线策略数量：${offlineRows.length}\n\n删除后这些策略会从当前运行实盘策略列表中移除。`,
    );
    if (!confirmed) {
      return;
    }
    try {
      const data = await batchDeleteOfflineLiveStrategies({
        items: offlineRows.map((row) => ({
          strategyName: row.strategyName,
          strategyVersion: row.strategyVersion,
          symbolScope: row.symbolScope,
          textScope: row.textScope,
        })),
      });
      const deletedCount = Number(data?.deletedCount ?? 0);
      const failureCount = Number(data?.failureCount ?? 0);
      if (failureCount > 0) {
        const preview = Array.isArray(data?.failures)
          ? data.failures
              .slice(0, 3)
              .map((item: any) => `${item?.strategyName || "-"}: ${item?.message || "删除失败"}`)
              .join("；")
          : "";
        setMessage(
          `批量删除部分完成：已删除 ${deletedCount} 条，失败 ${failureCount} 条${preview ? `；${preview}` : ""}`,
        );
      } else {
        setMessage(`批量删除已下线策略完成：共删除 ${deletedCount} 条`);
      }
      setStrategyReloadTick((current) => current + 1);
    } catch (error: any) {
      setMessage(`批量删除失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleRegenerate(row: LiveStrategyRow) {
    const confirmed = window.confirm(
      `确认重新提交策略生成并回测？\n\n策略：${row.strategyName}\n版本：${row.strategyVersion}\n\n系统会基于当前策略逻辑重新提交到 INDSvr，并生成下一版本。`,
    );
    if (!confirmed) {
      return;
    }
    const payload = parsePayloadObject(row.payload);
    const text = resolveRegenerateText(row, payload);
    const symbol = resolveRegenerateSymbol(row, payload);
    const description = row.description === "-" ? "" : row.description;
    if (!description.trim()) {
      setMessage(`策略生成并回测失败：${row.strategyName} 缺少策略描述`);
      return;
    }
    if (!text) {
      setMessage(`策略生成并回测失败：${row.strategyName} 缺少回测频率`);
      return;
    }
    if (!symbol) {
      setMessage(`策略生成并回测失败：${row.strategyName} 缺少回测品种`);
      return;
    }
    const endDate = localDateText();
    const beginDate = shiftDate(endDate, -(resolveRegenerateDefaultDays(text) - 1));
    try {
      await createGeneration({
        sourceType: "MANUAL",
        scene: row.scene || "",
        strategyName: row.strategyName,
        description: description.trim(),
        provider: "deepseek",
        generationEngine: "full_java",
        parentVersion: row.strategyVersion,
        payload: {
          symbols: symbol,
          text,
          beginDate,
          endDate,
        },
      });
      setMessage(`策略生成并回测已提交：${row.strategyName} ${row.strategyVersion} -> 下一版本`);
    } catch (error: any) {
      setMessage(`策略生成并回测失败：${error?.message || "unknown error"}`);
    }
  }

  async function submitRegenerate(row: LiveStrategyRow) {
    const payload = parsePayloadObject(row.payload);
    const text = resolveRegenerateText(row, payload);
    const symbol = resolveRegenerateSymbol(row, payload);
    const description = row.description === "-" ? "" : row.description;
    if (!description.trim()) {
      throw new Error(`${row.strategyName} 缺少策略描述`);
    }
    if (!text) {
      throw new Error(`${row.strategyName} 缺少回测频率`);
    }
    if (!symbol) {
      throw new Error(`${row.strategyName} 缺少回测品种`);
    }
    const endDate = localDateText();
    const beginDate = shiftDate(endDate, -(resolveRegenerateDefaultDays(text) - 1));
    await createGeneration({
      sourceType: "MANUAL",
      scene: row.scene || "",
      strategyName: row.strategyName,
      description: description.trim(),
      provider: "deepseek",
      generationEngine: "full_java",
      parentVersion: row.strategyVersion,
      payload: {
        symbols: symbol,
        text,
        beginDate,
        endDate,
      },
    });
  }

  async function handleBatchRegenerate() {
    if (liveRows.length === 0) {
      setMessage("批量策略生成并回测失败：当前没有可提交的实盘策略");
      return;
    }
    const confirmed = window.confirm(
      `确认批量重新提交策略生成并回测？\n\n当前策略数量：${liveRows.length}\n\n系统会将当前列表中的所有策略重新提交到 INDSvr，并分别生成下一版本。`,
    );
    if (!confirmed) {
      return;
    }
    let successCount = 0;
    const failures: string[] = [];
    for (const row of liveRows) {
      try {
        await submitRegenerate(row);
        successCount += 1;
      } catch (error: any) {
        failures.push(error?.message || `${row.strategyName} 提交失败`);
      }
    }
    if (failures.length === 0) {
      setMessage(`批量策略生成并回测已提交：共 ${successCount} 条`);
      return;
    }
    const preview = failures.slice(0, 3).join("；");
    setMessage(
      `批量策略生成并回测部分失败：成功 ${successCount} 条，失败 ${failures.length} 条${preview ? `；${preview}` : ""}`,
    );
  }

  function renderRecordQueryBar(
    range: TimeRangeState,
    setRange: (value: TimeRangeState) => void,
    onQuery: () => void,
  ) {
    return (
      <div className="query-bar live-query-bar">
        <div className="field">
          <label>开始日期</label>
          <input
            type="date"
            value={toDateValue(range.startTime)}
            onChange={(event) => setRange({ ...range, startTime: fromDateValue(event.target.value, "start") })}
          />
        </div>
        <div className="field">
          <label>结束日期</label>
          <input
            type="date"
            value={toDateValue(range.endTime)}
            onChange={(event) => setRange({ ...range, endTime: fromDateValue(event.target.value, "end") })}
          />
        </div>
        <div className="actions live-query-actions">
          <button className="btn primary" onClick={onQuery}>
            查询
          </button>
        </div>
      </div>
    );
  }

  function renderOrderQueryBar(
    range: OrderFilterState,
    setRange: (value: OrderFilterState) => void,
    onQuery: () => void,
  ) {
    return (
      <div className="query-bar live-query-bar live-query-bar-wide live-query-bar-orders">
        <div className="field">
          <label>开始日期</label>
          <input
            type="date"
            value={toDateValue(range.startTime)}
            onChange={(event) => setRange({ ...range, startTime: fromDateValue(event.target.value, "start") })}
          />
        </div>
        <div className="field">
          <label>结束日期</label>
          <input
            type="date"
            value={toDateValue(range.endTime)}
            onChange={(event) => setRange({ ...range, endTime: fromDateValue(event.target.value, "end") })}
          />
        </div>
        <div className="field">
          <label>QuantId</label>
          <select value={range.quantId} onChange={(event) => setRange({ ...range, quantId: event.target.value })}>
            <option value="">全部 QuantId</option>
            {quantIds.map((quantId) => (
              <option key={quantId} value={quantId}>
                {quantId}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>交易品种</label>
          <select value={range.symbol} onChange={(event) => setRange({ ...range, symbol: event.target.value })}>
            <option value="">全部品种</option>
            {symbols.map((symbol) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>订单类型</label>
          <details className="multi-select-dropdown">
            <summary className="multi-select-summary">选择订单类型</summary>
            <div className="multi-select-panel">
              {orderTypeOptions.map((ordType) => {
                const checked = range.ordTypes.includes(ordType);
                return (
                  <label key={ordType} className="multi-select-option">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => {
                        const ordTypes = event.target.checked
                          ? [...range.ordTypes, ordType]
                          : range.ordTypes.filter((value) => value !== ordType);
                        setRange({ ...range, ordTypes });
                      }}
                    />
                    <span>{ordType}</span>
                  </label>
                );
              })}
            </div>
          </details>
        </div>
        <div className="actions live-query-actions">
          <button className="btn primary" onClick={onQuery}>
            查询
          </button>
        </div>
      </div>
    );
  }

  function renderTradeQueryBar(
    range: OrderTradeFilterState,
    setRange: (value: OrderTradeFilterState) => void,
    onQuery: () => void,
  ) {
    return (
      <div className="query-bar live-query-bar live-query-bar-wide">
        <div className="field">
          <label>开始日期</label>
          <input
            type="date"
            value={toDateValue(range.startTime)}
            onChange={(event) => setRange({ ...range, startTime: fromDateValue(event.target.value, "start") })}
          />
        </div>
        <div className="field">
          <label>结束日期</label>
          <input
            type="date"
            value={toDateValue(range.endTime)}
            onChange={(event) => setRange({ ...range, endTime: fromDateValue(event.target.value, "end") })}
          />
        </div>
        <div className="field">
          <label>QuantId</label>
          <select value={range.quantId} onChange={(event) => setRange({ ...range, quantId: event.target.value })}>
            <option value="">全部 QuantId</option>
            {quantIds.map((quantId) => (
              <option key={quantId} value={quantId}>
                {quantId}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>交易品种</label>
          <select value={range.symbol} onChange={(event) => setRange({ ...range, symbol: event.target.value })}>
            <option value="">全部品种</option>
            {symbols.map((symbol) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        </div>
        <div className="actions live-query-actions">
          <button className="btn primary" onClick={onQuery}>
            查询
          </button>
        </div>
      </div>
    );
  }

  async function submitGapFillRequest(payload: Record<string, unknown>, successPrefix: string) {
    setGapFillBusyKey(String(payload.batchScope ?? "all"));
    try {
      const data = await fillLiveStrategyGaps(payload);
      const acceptedCount = Number(data?.acceptedCount ?? 0);
      const submittedCount = Number(data?.submittedCount ?? 0);
      const batchId = String(data?.batchId ?? "").trim();
      const memoryRefresh = data?.memoryRefresh ?? {};
      const memoryRefreshText = memoryRefresh?.enabled === false
        ? "，优化记忆未刷新"
        : memoryRefresh?.accepted
          ? "，优化记忆已刷新"
          : memoryRefresh?.reason
            ? `，优化记忆未刷新：${String(memoryRefresh.reason).slice(0, 40)}`
            : "";
      const sampleTaskIds = Array.isArray(data?.items)
        ? data.items
          .map((item: any) => String(item?.generationTaskId ?? "").trim())
          .filter(Boolean)
          .slice(0, 6)
        : [];
      setMessage(
        `${successPrefix}：已提交 ${submittedCount} 条，accepted ${acceptedCount} 条`
        + (batchId ? `，批次 ${batchId}` : "")
        + memoryRefreshText
        + (sampleTaskIds.length > 0 ? `，任务 ${sampleTaskIds.join(" / ")}` : ""),
      );
      setStrategyReloadTick((value) => value + 1);
    } catch (error: any) {
      setMessage(`补充缺少场景失败：${error?.message || "unknown error"}`);
    } finally {
      setGapFillBusyKey("");
    }
  }

  async function handleFillSingleCard(card: StrategySymbolCard) {
    if (card.missingScenes.length === 0) {
      setMessage(`${card.symbol} 当前已齐全，无需补充。`);
      return;
    }
    const confirmed = window.confirm(
      `确认补齐 ${card.symbol} 的缺口场景？\n\n缺口：${card.missingScenes.map((scene) => humanScene(scene)).join(" / ")}\n默认每个场景会直接生成多条策略并提交到 INDSvr。`,
    );
    if (!confirmed) {
      return;
    }
    await submitGapFillRequest(
      {
        batchScope: card.symbol,
        symbol: card.symbol,
        scenes: card.missingScenes,
      },
      `${card.symbol} 缺口补充已提交`,
    );
  }

  async function handleFillAllMissingScenes() {
    const gaps = strategyCards
      .filter((card) => card.missingScenes.length > 0)
      .map((card) => ({
        symbol: card.symbol,
        scenes: card.missingScenes,
      }));
    if (gaps.length === 0) {
      setMessage("当前卡片范围内没有缺少场景。");
      return;
    }
    const confirmed = window.confirm(
      `确认一键补充当前卡片范围内的缺口场景？\n\n品种数：${gaps.length}\n缺口场景数：${totalMissingSceneCount}\n系统会直接生成多条策略并提交到 INDSvr。`,
    );
    if (!confirmed) {
      return;
    }
    await submitGapFillRequest(
      {
        batchScope: "all",
        gaps,
      },
      "一键补充缺少场景已提交",
    );
  }

  function renderStrategyQueryBar() {
    return (
      <div className="query-bar live-query-bar live-query-bar-wide">
        <div className="field">
          <label>策略名称</label>
          <input
            type="text"
            placeholder="输入策略名称"
            value={strategyFilters.strategyName}
            onChange={(event) => setStrategyFilters({ ...strategyFilters, strategyName: event.target.value })}
          />
        </div>
        <div className="field">
          <label>状态</label>
          <select value={strategyFilters.status} onChange={(event) => setStrategyFilters({ ...strategyFilters, status: event.target.value })}>
            <option value="">全部状态</option>
            <option value="ACTIVE">已上线</option>
            <option value="OFFLINE">已下线</option>
          </select>
        </div>
        <div className="field">
          <label>交易品种</label>
          <select value={strategyFilters.symbol} onChange={(event) => setStrategyFilters({ ...strategyFilters, symbol: event.target.value })}>
            <option value="">全部品种</option>
            {symbols.map((symbol) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>场景</label>
          <select value={strategyFilters.scene} onChange={(event) => setStrategyFilters({ ...strategyFilters, scene: event.target.value })}>
            <option value="">全部场景</option>
            <option value="trend">趋势</option>
            <option value="range">震荡</option>
            <option value="channel">通道</option>
            <option value="breakout">突破</option>
            <option value="reversal">反转</option>
          </select>
        </div>
        <div className="actions live-query-actions">
          <button
            className="btn primary"
            onClick={() => {
              setStrategyPagination((current) => ({ ...current, page: 1 }));
              setStrategyQueryFilters({ ...strategyFilters });
            }}
          >
            查询
          </button>
        </div>
      </div>
    );
  }

  const currentPageOfflineStrategyCount = liveRows.filter((row) => row.status === "OFFLINE").length;

  function renderPositionQueryBar(
    range: OrderTradeFilterState,
    setRange: (value: OrderTradeFilterState) => void,
    onQuery: () => void,
  ) {
    return (
      <div className="query-bar live-query-bar live-query-bar-wide">
        <div className="field">
          <label>QuantId</label>
          <select value={range.quantId} onChange={(event) => setRange({ ...range, quantId: event.target.value })}>
            <option value="">全部 QuantId</option>
            {quantIds.map((quantId) => (
              <option key={quantId} value={quantId}>
                {quantId}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>交易品种</label>
          <select value={range.symbol} onChange={(event) => setRange({ ...range, symbol: event.target.value })}>
            <option value="">全部品种</option>
            {symbols.map((symbol) => (
              <option key={symbol} value={symbol}>
                {symbol}
              </option>
            ))}
          </select>
        </div>
        <div className="actions live-query-actions">
          <button className="btn primary" onClick={onQuery}>
            查询
          </button>
        </div>
      </div>
    );
  }

  function renderBalanceQueryBar(
    range: BalanceFilterState,
    setRange: (value: BalanceFilterState) => void,
    onQuery: () => void,
  ) {
    return (
      <div className="query-bar live-query-bar live-query-bar-wide">
        <div className="field">
          <label>QuantId</label>
          <select value={range.quantId} onChange={(event) => setRange({ ...range, quantId: event.target.value })}>
            <option value="">全部 QuantId</option>
            {quantIds.map((quantId) => (
              <option key={quantId} value={quantId}>
                {quantId}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>币种</label>
          <input
            type="text"
            placeholder="如 USDT"
            value={range.currency}
            onChange={(event) => setRange({ ...range, currency: event.target.value.toUpperCase() })}
          />
        </div>
        <div className="actions live-query-actions">
          <button className="btn primary" onClick={onQuery}>
            查询
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="section active">
      <PageLoadingOverlay
        visible={!initialSelectionsLoaded || !initialStrategiesLoaded}
        text="正在加载实盘运行数据..."
      />
      {message ? <div className="alert error">{message}</div> : null}

      <div className="card">
        <h2>当前实盘选择</h2>
        <div className="llm-status-grid">
          <div className="live-block">
            <h4>场景选择</h4>
            <div className="kv"><span>状态</span><b>正常</b></div>
            <div className="kv"><span>今日调用</span><b>{llmOverview?.sceneCallTotal ?? 0}</b></div>
            <div className="kv"><span>成功</span><b>{llmOverview?.sceneSuccessTotal ?? 0}</b></div>
            <div className="kv"><span>失败</span><b>{llmOverview?.sceneFailTotal ?? 0}</b></div>
          </div>
          <div className="live-block">
            <h4>策略选择</h4>
            <div className="kv"><span>状态</span><b>正常</b></div>
            <div className="kv"><span>今日调用</span><b>{llmOverview?.selectionCallTotal ?? 0}</b></div>
            <div className="kv"><span>成功</span><b>{llmOverview?.selectionSuccessTotal ?? 0}</b></div>
            <div className="kv"><span>失败</span><b>{llmOverview?.selectionFailTotal ?? 0}</b></div>
          </div>
        </div>

        <div className="live-selection-toggle-bar">
          <div className="live-selection-toggle-copy">
            <div className="live-selection-toggle-title">场景与策略选择结果</div>
            <div className="live-selection-toggle-sub">
              {selectionExpanded ? `已展开 ${selections.length} 条` : `已折叠 ${selections.length} 条`}
            </div>
          </div>
          <button
            type="button"
            className="btn light live-fold-toggle"
            onClick={() => setSelectionExpanded((current) => !current)}
          >
            {selectionExpanded ? "收起" : "展开"}
          </button>
        </div>

        {selectionExpanded ? (
          <div className="live-list">
            {selections.length > 0 ? (
              selections.map((row) => (
                <div className="live-item" key={`${row.symbol}-${row.text}`}>
                  <div className="live-head">
                    <div>
                      <div className="live-title">{row.symbol}</div>
                      <div className="live-sub">
                        {textOrDash(row.text)} / {humanDecision(row.decision)}
                      </div>
                    </div>
                  </div>

                  <div className="live-grid live-grid-four">
                    <div className="live-block">
                      <h4>场景选择</h4>
                      <div className="kv"><span>场景</span><b>{humanScene(row.scene)}</b></div>
                      <div className="kv"><span>结构</span><b>{humanStructure(row.structure)}</b></div>
                      <div className="kv"><span>确认</span><b>{humanConfirmation(row.confirmation)}</b></div>
                      <div className="kv"><span>时间</span><b>{textOrDash(row.sceneTime)}</b></div>
                      <div className="actions compact">
                        <button className="btn light" onClick={() => openSelectionDetail(row, "scene")}>查看内容</button>
                      </div>
                    </div>

                    <div className="live-block">
                      <h4>策略选择</h4>
                      <div className="kv"><span>策略名称</span><b>{row.strategyName}</b></div>
                      <div className="kv"><span>动作</span><b>{humanDecision(row.decision)}</b></div>
                      <div className="kv"><span>风险</span><b>{humanRisk(row.risk)}</b></div>
                      <div className="kv"><span>时间</span><b>{textOrDash(row.selectionTime)}</b></div>
                      <div className="actions compact">
                        <button className="btn light" onClick={() => openSelectionDetail(row, "selection")}>查看内容</button>
                      </div>
                    </div>

                    <div className="live-block">
                      <h4>选择原因</h4>
                      <div className="reason">{humanSelectionReason(row.reason)}</div>
                    </div>

                    <div className="live-block">
                      <h4>今日表现</h4>
                      <div className="kv"><span>信号</span><b>{row.todaySignalCount}</b></div>
                      <div className="kv"><span>订单</span><b>{row.todayOrderCount}</b></div>
                      <div className="kv"><span>成交</span><b>{row.todayTradeCount}</b></div>
                      <div className="kv"><span>盈亏</span><b>{row.todayPnl}</b></div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="live-item">当前还没有可展示的场景与策略选择结果。</div>
            )}
          </div>
        ) : null}
      </div>

      <div className="card">
        <h2>实盘记录</h2>
        <div className="tabs">
          <button className={`tab ${activeTab === "strategies" ? "active" : ""}`} onClick={() => setActiveTab("strategies")}>当前运行实盘策略</button>
          <button className={`tab ${activeTab === "signals" ? "active" : ""}`} onClick={() => setActiveTab("signals")}>信号记录</button>
          <button className={`tab ${activeTab === "orders" ? "active" : ""}`} onClick={() => setActiveTab("orders")}>订单记录</button>
          <button className={`tab ${activeTab === "trades" ? "active" : ""}`} onClick={() => setActiveTab("trades")}>成交记录</button>
          <button className={`tab ${activeTab === "positions" ? "active" : ""}`} onClick={() => setActiveTab("positions")}>持仓记录</button>
          <button className={`tab ${activeTab === "balances" ? "active" : ""}`} onClick={() => setActiveTab("balances")}>资金记录</button>
        </div>

        {activeTab === "strategies" ? (
          <>
            {renderStrategyQueryBar()}
            <div className="table-actions-wrap table-actions-nowrap live-strategy-toolbar">
              <div className="strategy-view-toggle" role="tablist" aria-label="实盘策略视图模式">
                <button
                  className={`btn ${strategyViewMode === "list" ? "primary" : "light"}`}
                  onClick={() => setStrategyViewMode("list")}
                >
                  列表模式
                </button>
                <button
                  className={`btn ${strategyViewMode === "cards" ? "primary" : "light"}`}
                  onClick={() => setStrategyViewMode("cards")}
                >
                  卡片模式
                </button>
              </div>
              <button className="btn success" onClick={handleBatchRegenerate} disabled={!canBatchGenerate}>
                批量策略生成并回测
              </button>
              {strategyViewMode === "cards" && canGapFill ? (
                <button
                  className="btn primary"
                  onClick={handleFillAllMissingScenes}
                  disabled={totalMissingSceneCount === 0 || gapFillBusyKey === "all"}
                >
                  {gapFillBusyKey === "all" ? "补充中..." : `一键补充缺少场景${totalMissingSceneCount > 0 ? `（${totalMissingSceneCount}）` : ""}`}
                </button>
              ) : null}
              <button
                className="btn danger"
                onClick={handleBatchDeleteOfflineStrategies}
                disabled={!canBatchDeleteOffline || currentPageOfflineStrategyCount === 0}
              >
                批量删除已下线策略{currentPageOfflineStrategyCount > 0 ? `（${currentPageOfflineStrategyCount}）` : ""}
              </button>
            </div>
            {strategyViewMode === "cards" ? (
              <>
                <div className="strategy-card-summary">
                  <div className="strategy-card-summary-item">
                    <span className="label">按当前筛选统计</span>
                    <strong>{strategyCardSummary.total}</strong>
                  </div>
                  <div className="strategy-card-summary-item ok">
                    <span className="label">已齐全</span>
                    <strong>{strategyCardSummary.full}</strong>
                  </div>
                  <div className="strategy-card-summary-item warn">
                    <span className="label">差 1 个场景</span>
                    <strong>{strategyCardSummary.missingOne}</strong>
                  </div>
                  <div className="strategy-card-summary-item danger">
                    <span className="label">缺 2 个及以上</span>
                    <strong>{strategyCardSummary.missingTwoPlus}</strong>
                  </div>
                </div>
                <div className="strategy-scene-gap-strip">
                  {strategySceneGapSummary.map((item) => (
                    <div key={item.scene} className={`strategy-scene-gap-chip ${item.missingCount > 0 ? "missing" : "ok"}`}>
                      <span>{humanScene(item.scene)}</span>
                      <strong>{item.missingCount}</strong>
                    </div>
                  ))}
                </div>
                <div className="strategy-card-grid">
                  {strategyCards.length > 0 ? (
                    strategyCards.map((card) => (
                      <article key={card.symbol} className="strategy-symbol-card">
                        <div className="strategy-symbol-card-head">
                          <div>
                            <div className="strategy-symbol-card-title">{card.symbol}</div>
                            <div className="strategy-symbol-card-sub">
                              激活 {card.activeCount} / 覆盖 {card.coveredCount}/{STRATEGY_SCENE_ORDER.length}
                            </div>
                          </div>
                          <span className={`strategy-completion-badge ${card.missingCount === 0 ? "ok" : card.missingCount === 1 ? "warn" : "danger"}`}>
                            {card.coveredCount}/{STRATEGY_SCENE_ORDER.length}
                          </span>
                        </div>
                        <div className="strategy-symbol-gap-row">
                          <span className="strategy-symbol-gap-label">缺口场景</span>
                          {card.missingScenes.length > 0 ? (
                            <div className="strategy-symbol-gap-list">
                              {card.missingScenes.map((scene) => (
                                <span key={`${card.symbol}-${scene}`} className="strategy-symbol-gap-chip">
                                  {humanScene(scene)}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="strategy-symbol-gap-none">已齐全</span>
                          )}
                        </div>
                        <div className="strategy-scene-grid">
                          {card.scenes.map((sceneCard) => (
                            <section
                              key={`${card.symbol}-${sceneCard.scene}`}
                              className={`strategy-scene-slot ${sceneCard.rows.length > 0 ? "filled" : "empty"}`}
                            >
                              <div className="strategy-scene-slot-head">
                                <span>{humanScene(sceneCard.scene)}</span>
                              </div>
                              {sceneCard.rows.length > 0 ? (
                                <div className="strategy-scene-token-list">
                                  {sceneCard.rows.slice(0, 6).map((row, index) => (
                                    <span
                                      key={row.id}
                                      className={`strategy-scene-token ${resolveStrategyTokenTone(row)}`}
                                      title={buildStrategyTokenTitle(row)}
                                    >
                                      {index + 1}
                                    </span>
                                  ))}
                                  {sceneCard.rows.length > 6 ? (
                                    <span className="strategy-scene-token more" title={`还有 ${sceneCard.rows.length - 6} 条策略`}>
                                      +{sceneCard.rows.length - 6}
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <div className="strategy-scene-empty">缺少策略</div>
                              )}
                            </section>
                          ))}
                        </div>
                        <div className="strategy-symbol-card-foot">
                          <div>最近上线：{textOrDash(card.latestEffectiveTime)}</div>
                          {card.missingScenes.length > 0 && canGapFill ? (
                            <button
                              className="btn light"
                              onClick={() => handleFillSingleCard(card)}
                              disabled={gapFillBusyKey === card.symbol}
                            >
                              {gapFillBusyKey === card.symbol ? "补充中..." : "补齐该品种缺口"}
                            </button>
                          ) : null}
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="live-item">当前筛选条件下还没有可展示的策略覆盖卡片。</div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="table">
                  <table className="resizable-table">
                    <colgroup>
                      {Array.from({ length: 13 }).map((_, index) => (
                        <col key={index} style={strategyColumns.colStyle(index)} />
                      ))}
                    </colgroup>
                    <thead>
                      <tr>
                        {["操作", "策略名称", "策略描述", "版本", "交易品种", "频率", "场景", "状态", "今日表现", "最近信号", "上线时间", "下线时间", "来源"].map((title, index) => (
                          <th key={title}>
                            <div className="th-content">
                              <span>{title}</span>
                              {index < 12 ? <span className="col-resize-handle" onMouseDown={(event) => strategyColumns.startResize(index, event)} /> : null}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {liveRows.length > 0 ? (
                        liveRows.map((row) => {
                          const todaySummary = `信号 ${row.todaySignalCount} / 订单 ${row.todayOrderCount} / 成交 ${row.todayTradeCount} / 盈亏 ${row.todayPnl}`;
                          const latestSignal = [sanitizeDisplayTime(row.latestSignalTime), row.latestSignalAction !== "-" ? row.latestSignalAction : "", row.latestSignalSummary !== "-" ? row.latestSignalSummary : ""].filter(Boolean).join(" / ");
                          return (
                            <tr key={row.id}>
                              <td className="strategy-action-cell">
                                <div className="strategy-row-actions">
                                  {row.status === "ACTIVE" ? (
                                    <>
                                      <button className="btn danger" onClick={() => handleOffline(row)} disabled={!canOffline}>下线</button>
                                      <button className="btn success" onClick={() => handleRegenerate(row)} disabled={!canGenerate}>策略生成并回测</button>
                                    </>
                                  ) : (
                                    <>
                                      <button className="btn success" onClick={() => handleOnline(row)} disabled={!canOnline}>上线</button>
                                      <button className="btn success" onClick={() => handleRegenerate(row)} disabled={!canGenerate}>策略生成并回测</button>
                                    </>
                                  )}
                                </div>
                              </td>
                              <td title={row.description || row.strategyName}>{row.strategyName}</td>
                              <td title={row.description || "-"}>{row.description || "-"}</td>
                              <td title={row.strategyVersion}>{row.strategyVersion}</td>
                              <td title={row.symbolScope}>{row.symbolScope}</td>
                              <td title={row.textScope}>{row.textScope}</td>
                              <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                              <td><span className={`tag ${row.status === "ACTIVE" ? "green" : "orange"}`}>{humanStatus(row.status)}</span></td>
                              <td title={todaySummary}>{todaySummary}</td>
                              <td title={latestSignal || "-"}>{latestSignal || "-"}</td>
                              <td title={textOrDash(row.effectiveTime)}>{textOrDash(row.effectiveTime)}</td>
                              <td title={textOrDash(row.retireTime)}>{textOrDash(row.retireTime)}</td>
                              <td title={row.source}>{row.source}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={13}>当前还没有可展示的实盘策略。</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  pagination={strategyPagination}
                  onPrev={() => setStrategyPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
                  onNext={() => setStrategyPagination((current) => ({ ...current, page: current.page + 1 }))}
                />
              </>
            )}
          </>
        ) : null}

        {activeTab === "signals" ? (
          <>
            {renderRecordQueryBar(
              signalRange,
              setSignalRange,
              () => {
                setSignalPagination((current) => ({ ...current, page: 1 }));
                setSignalQueryRange(signalRange);
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 13 }).map((_, index) => <col key={index} style={signalColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    {["时间", "交易品种", "频率", "方向", "开平", "类型", "场景", "策略名称", "版本", "价格", "止损价", "止盈价", "备注"].map((title, index) => (
                      <th key={title}>
                        <div className="th-content">
                          <span>{title}</span>
                          {index < 12 ? <span className="col-resize-handle" onMouseDown={(event) => signalColumns.startResize(index, event)} /> : null}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {signalRows.length > 0 ? (
                    signalRows.map((row, index) => (
                      <tr key={`${row.createTime}-${row.symbol}-${index}`}>
                        <td title={row.createTime}>{textOrDash(row.createTime)}</td>
                        <td title={row.symbol}>{row.symbol}</td>
                        <td title={row.text}>{row.text}</td>
                        <td title={row.side}>{row.side}</td>
                        <td title={row.ocType}>{row.ocType}</td>
                        <td title={row.type}>{row.type}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td title={row.strategyName}>{row.strategyName}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion}</td>
                        <td title={row.price}>{row.price}</td>
                        <td title={row.stopPrice}>{row.stopPrice}</td>
                        <td title={row.takerPrice}>{row.takerPrice}</td>
                        <td title={row.remark}>{row.remark}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={13}>当前查询范围内还没有信号记录。</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={signalPagination}
              onPrev={() => setSignalPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() => setSignalPagination((current) => ({ ...current, page: current.page + 1 }))}
            />
          </>
        ) : null}

        {activeTab === "orders" ? (
          <>
            {renderOrderQueryBar(
              orderRange,
              setOrderRange,
              () => {
                setOrderPagination((current) => ({ ...current, page: 1 }));
                setOrderQueryRange({ ...orderRange });
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 24 }).map((_, index) => <col key={index} style={orderColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    {["创建时间", "事件时间", "交易品种", "交易方式", "QuantId", "方向", "订单类型", "订单状态", "执行类型", "策略名称", "版本", "场景", "本地单号", "订单号", "委托数量", "累计成交", "剩余数量", "委托价格", "均价", "最新价", "最新量", "手续费", "实现盈亏", "拒绝原因"].map((title, index) => (
                      <th key={title}>
                        <div className="th-content">
                          <span>{title}</span>
                          {index < 23 ? <span className="col-resize-handle" onMouseDown={(event) => orderColumns.startResize(index, event)} /> : null}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orderRows.length > 0 ? (
                    orderRows.map((row, index) => (
                      <tr key={`${row.orderID}-${row.createTime}-${index}`}>
                        <td title={row.createTime}>{textOrDash(row.createTime)}</td>
                        <td title={row.eventTime}>{textOrDash(row.eventTime)}</td>
                        <td title={row.symbol}>{row.symbol}</td>
                        <td title={row.tradeMode}>{row.tradeMode}</td>
                        <td title={row.quantId}>{row.quantId}</td>
                        <td title={row.side}>{row.side}</td>
                        <td title={row.ordType}>{row.ordType}</td>
                        <td title={row.ordStatus}>{row.ordStatus}</td>
                        <td title={row.execType}>{row.execType}</td>
                        <td title={row.strategyName}>{row.strategyName}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td title={row.clOrdID}>{row.clOrdID}</td>
                        <td title={row.orderID}>{row.orderID}</td>
                        <td title={row.orderQty}>{row.orderQty}</td>
                        <td title={row.cumQty}>{row.cumQty}</td>
                        <td title={row.leavesQty}>{row.leavesQty}</td>
                        <td title={row.price}>{row.price}</td>
                        <td title={row.avgPx}>{row.avgPx}</td>
                        <td title={row.lastPx}>{row.lastPx}</td>
                        <td title={row.lastQty}>{row.lastQty}</td>
                        <td title={row.fee}>{row.fee}</td>
                        <td title={row.realizedPnl}>{row.realizedPnl}</td>
                        <td title={row.rejectText}>{row.rejectText}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={24}>当前查询范围内还没有订单记录。</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={orderPagination}
              onPrev={() => setOrderPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() => setOrderPagination((current) => ({ ...current, page: current.page + 1 }))}
            />
          </>
        ) : null}

        {activeTab === "trades" ? (
          <>
            {renderTradeQueryBar(
              tradeRange,
              setTradeRange,
              () => {
                setTradePagination((current) => ({ ...current, page: 1 }));
                setTradeQueryRange({ ...tradeRange });
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 18 }).map((_, index) => <col key={index} style={tradeColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    {["创建时间", "事件时间", "交易品种", "交易方式", "QuantId", "方向", "订单类型", "执行类型", "策略名称", "版本", "场景", "本地单号", "订单号", "成交号", "成交价", "成交量", "手续费", "实现盈亏"].map((title, index) => (
                      <th key={title}>
                        <div className="th-content">
                          <span>{title}</span>
                          {index < 17 ? <span className="col-resize-handle" onMouseDown={(event) => tradeColumns.startResize(index, event)} /> : null}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tradeRows.length > 0 ? (
                    tradeRows.map((row, index) => (
                      <tr key={`${row.execID}-${row.createTime}-${index}`}>
                        <td title={row.createTime}>{textOrDash(row.createTime)}</td>
                        <td title={row.eventTime}>{textOrDash(row.eventTime)}</td>
                        <td title={row.symbol}>{row.symbol}</td>
                        <td title={row.tradeMode}>{row.tradeMode}</td>
                        <td title={row.quantId}>{row.quantId}</td>
                        <td title={row.side}>{row.side}</td>
                        <td title={row.ordType}>{row.ordType}</td>
                        <td title={row.execType}>{row.execType}</td>
                        <td title={row.strategyName}>{row.strategyName}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td title={row.clOrdID}>{row.clOrdID}</td>
                        <td title={row.orderID}>{row.orderID}</td>
                        <td title={row.execID}>{row.execID}</td>
                        <td title={row.lastPx}>{row.lastPx}</td>
                        <td title={row.lastQty}>{row.lastQty}</td>
                        <td title={row.fee}>{row.fee}</td>
                        <td title={row.realizedPnl}>{row.realizedPnl}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={18}>当前查询范围内还没有成交记录。</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={tradePagination}
              onPrev={() => setTradePagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() => setTradePagination((current) => ({ ...current, page: current.page + 1 }))}
            />
          </>
        ) : null}

        {activeTab === "positions" ? (
          <>
            {renderPositionQueryBar(
              positionFilters,
              setPositionFilters,
              () => {
                setPositionPagination((current) => ({ ...current, page: 1 }));
                setPositionQueryFilters({ ...positionFilters });
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 8 }).map((_, index) => <col key={index} style={positionColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    {["QuantId", "交易品种", "交易方式", "仓位", "均价", "当前价格", "浮动盈亏", "更新时间"].map((title, index) => (
                      <th key={title}>
                        <div className="th-content">
                          <span>{title}</span>
                          {index < 7 ? <span className="col-resize-handle" onMouseDown={(event) => positionColumns.startResize(index, event)} /> : null}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {positionRows.length > 0 ? (
                    positionRows.map((row, index) => (
                      <tr key={`${row.quantId}-${row.symbol}-${index}`}>
                        <td title={row.quantId}>{row.quantId}</td>
                        <td title={row.symbol}>{row.symbol}</td>
                        <td title={row.tradeMode}>{row.tradeMode}</td>
                        <td title={row.positionQty}>{row.positionQty}</td>
                        <td title={row.averagePrice}>{row.averagePrice}</td>
                        <td title={row.currentPrice}>{row.currentPrice}</td>
                        <td title={row.floatingPnl}>{row.floatingPnl}</td>
                        <td title={row.updateTime}>{textOrDash(row.updateTime)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={8}>当前还没有可展示的持仓最新快照。</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={positionPagination}
              onPrev={() => setPositionPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() => setPositionPagination((current) => ({ ...current, page: current.page + 1 }))}
            />
          </>
        ) : null}

        {activeTab === "balances" ? (
          <>
            {renderBalanceQueryBar(
              balanceFilters,
              setBalanceFilters,
              () => {
                setBalancePagination((current) => ({ ...current, page: 1 }));
                setBalanceQueryFilters({ ...balanceFilters });
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>{Array.from({ length: 7 }).map((_, index) => <col key={index} style={balanceColumns.colStyle(index)} />)}</colgroup>
                <thead>
                  <tr>
                    {["QuantId", "币种", "交易方式", "交易通道", "余额", "浮动盈亏", "更新时间"].map((title, index) => (
                      <th key={title}>
                        <div className="th-content">
                          <span>{title}</span>
                          {index < 6 ? <span className="col-resize-handle" onMouseDown={(event) => balanceColumns.startResize(index, event)} /> : null}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {balanceRows.length > 0 ? (
                    balanceRows.map((row, index) => (
                      <tr key={`${row.quantId}-${row.currency}-${row.accountId}-${index}`}>
                        <td title={row.quantId}>{row.quantId}</td>
                        <td title={row.currency}>{row.currency}</td>
                        <td title={row.tradeMode}>{row.tradeMode}</td>
                        <td title={row.venueTypeGW}>{row.venueTypeGW}</td>
                        <td title={row.balance}>{row.balance}</td>
                        <td title={row.floatingPnl}>{row.floatingPnl}</td>
                        <td title={row.updateTime}>{row.updateTime}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={7}>当前还没有可展示的资金最新快照。</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={balancePagination}
              onPrev={() => setBalancePagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() => setBalancePagination((current) => ({ ...current, page: current.page + 1 }))}
            />
          </>
        ) : null}
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="xlarge" onClose={closeModal}>
        {detailLoading ? (
          <div className="reason">内容加载中...</div>
        ) : (
          <pre className="reason" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>
            {detailContent}
          </pre>
        )}
      </WorkbenchModal>
    </section>
  );
}

