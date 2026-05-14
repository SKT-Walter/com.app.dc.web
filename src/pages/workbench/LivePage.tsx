import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  fetchLiveOrderList,
  fetchLiveSelectionDetail,
  fetchLiveSelectionList,
  fetchLiveSignalList,
  fetchLiveStrategyList,
  fetchLiveTradeList,
  fetchSubscribedSymbols,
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
  strategyVersion: string;
  symbolScope: string;
  textScope: string;
  scene: string;
  status: string;
  effectiveTime: string;
  retireTime: string;
  source: string;
  todaySignalCount?: string;
  todayOrderCount?: string;
  todayTradeCount?: string;
  todayPnl?: string;
  latestSignalTime?: string;
  latestSignalAction?: string;
  latestSignalSummary?: string;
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
  rejectText: string;
  realizedPnl: string;
};

type LiveTradeRow = {
  createTime: string;
  eventTime: string;
  symbol: string;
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

type LiveTab = "strategies" | "signals" | "orders" | "trades";

function humanDecision(value: string) {
  if (!value) return "-";
  if (value === "NO_TRADE") return "暂不交易";
  if (value === "WATCH") return "继续观察";
  if (value === "SELECT") return "已选中";
  return value;
}

function humanStatus(value: string) {
  if (!value) return "-";
  if (value === "ACTIVE") return "已上线";
  if (value === "OFFLINE") return "已下线";
  return value;
}

function humanScene(value: string) {
  const scene = String(value ?? "").trim().toLowerCase();
  if (!scene) return "-";
  if (scene === "trend") return "趋势";
  if (scene === "range") return "震荡";
  if (scene === "channel") return "通道";
  return value;
}

function sanitizeDisplayTime(value?: string) {
  const text = String(value ?? "").trim();
  if (!text || text.startsWith("1970-01-01")) return "";
  return text;
}

function textOrDash(value?: string) {
  return value && value.trim() ? value : "-";
}

function formatCompactNumber(value?: string) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "-";
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(6).replace(/\.?0+$/, "");
}

function todayRange() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    startTime: `${today} 00:00:00`,
    endTime: `${today} 23:59:59`,
  };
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
      <div className="pagination-summary">共 {pagination.total} 条，第 {pagination.page} / {totalPages} 页</div>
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
  const strategyColumns = useResizableColumns([180, 110, 160, 110, 120, 110, 360, 360, 190, 190, 130, 110], 100);
  const signalColumns = useResizableColumns([170, 120, 80, 90, 90, 90, 100, 180, 100, 110, 110, 110, 260], 90);
  const orderColumns = useResizableColumns([170, 170, 120, 90, 110, 110, 110, 170, 100, 110, 180, 180, 100, 100, 100, 100, 100, 100, 100, 120], 90);
  const tradeColumns = useResizableColumns([170, 170, 120, 90, 110, 110, 170, 100, 110, 180, 180, 180, 100, 100, 100, 120], 90);

  const [symbols, setSymbols] = useState<string[]>([]);
  const [selections, setSelections] = useState<SelectionRow[]>([]);
  const [liveRows, setLiveRows] = useState<LiveStrategyRow[]>([]);
  const [llmOverview, setLlmOverview] = useState<LiveLlmOverview | null>(null);
  const [activeTab, setActiveTab] = useState<LiveTab>("strategies");
  const [signalRows, setSignalRows] = useState<LiveSignalRow[]>([]);
  const [orderRows, setOrderRows] = useState<LiveOrderRow[]>([]);
  const [tradeRows, setTradeRows] = useState<LiveTradeRow[]>([]);
  const [signalPagination, setSignalPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [orderPagination, setOrderPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [tradePagination, setTradePagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [signalRange, setSignalRange] = useState<TimeRangeState>(todayRange());
  const [signalQueryRange, setSignalQueryRange] = useState<TimeRangeState>(todayRange());
  const [orderRange, setOrderRange] = useState<TimeRangeState>(todayRange());
  const [orderQueryRange, setOrderQueryRange] = useState<TimeRangeState>(todayRange());
  const [tradeRange, setTradeRange] = useState<TimeRangeState>(todayRange());
  const [tradeQueryRange, setTradeQueryRange] = useState<TimeRangeState>(todayRange());
  const [message, setMessage] = useState("");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchSubscribedSymbols("15m", 200)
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

    const loadLiveBase = async () => {
      try {
        const data = await fetchLiveSelectionList({ text: "15m", limit: 50 });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setSelections(
          items.map((item: any) => ({
            symbol: String(item.symbol ?? ""),
            text: String(item.text ?? ""),
            scene: String(item.sceneAnalysis?.scene ?? item.scene ?? ""),
            structure: String(item.sceneAnalysis?.h1Structure ?? item.sceneAnalysis?.structure ?? "-"),
            confirmation: String(item.sceneAnalysis?.m15Confirmation ?? item.sceneAnalysis?.confidence ?? "-"),
            risk: String(item.sceneAnalysis?.riskLevel ?? item.sceneAnalysis?.risk ?? "-"),
            sceneTime: sanitizeDisplayTime(String(item.sceneAnalysis?.runTime ?? "")),
            strategyName: String(item.selection?.strategyName ?? ""),
            strategyVersion: String(item.selection?.strategyVersion ?? ""),
            selectionTime: sanitizeDisplayTime(String(item.selection?.selectionTime ?? "")),
            decision: String(item.selection?.decision ?? ""),
            reason: String(item.selection?.reason ?? item.sceneAnalysis?.reason ?? ""),
            todaySignalCount: String(item.todaySignalCount ?? "-"),
            todayOrderCount: String(item.todayOrderCount ?? "-"),
            todayTradeCount: String(item.todayTradeCount ?? "-"),
            todayPnl: formatCompactNumber(String(item.todayPnl ?? "0")),
          })),
        );
        if (data?.llmOverview) {
          setLlmOverview({
            sceneCallTotal: Number(data.llmOverview.sceneCallTotal ?? 0),
            sceneSuccessTotal: Number(data.llmOverview.sceneSuccessTotal ?? 0),
            sceneFailTotal: Number(data.llmOverview.sceneFailTotal ?? 0),
            selectionCallTotal: Number(data.llmOverview.selectionCallTotal ?? 0),
            selectionSuccessTotal: Number(data.llmOverview.selectionSuccessTotal ?? 0),
            selectionFailTotal: Number(data.llmOverview.selectionFailTotal ?? 0),
          });
        } else {
          setLlmOverview(null);
        }
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当前实盘选择获取失败：${error?.message || "unknown error"}`);
        }
      }

      try {
        const data = await fetchLiveStrategyList({ limit: 200 });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setLiveRows(
          items.map((item: any) => ({
            id: String(item.id ?? ""),
            strategyName: String(item.strategyName ?? ""),
            strategyVersion: String(item.strategyVersion ?? ""),
            symbolScope: String(item.symbolScope ?? item.symbol ?? ""),
            textScope: String(item.textScope ?? item.text ?? ""),
            scene: String(item.scene ?? ""),
            status: String(item.status ?? ""),
            effectiveTime: sanitizeDisplayTime(String(item.effectiveTime ?? item.createdAt ?? "")),
            retireTime: sanitizeDisplayTime(String(item.retireTime ?? item.offlineTime ?? "")),
            source: String(item.source ?? ""),
            todaySignalCount: item.todaySignalCount != null ? String(item.todaySignalCount) : "-",
            todayOrderCount: item.todayOrderCount != null ? String(item.todayOrderCount) : "-",
            todayTradeCount: item.todayTradeCount != null ? String(item.todayTradeCount) : "-",
            todayPnl: item.todayPnl != null ? formatCompactNumber(String(item.todayPnl)) : "-",
            latestSignalTime: sanitizeDisplayTime(String(item.latestSignalTime ?? "")),
            latestSignalAction: String(item.latestSignalAction ?? ""),
            latestSignalSummary: String(item.latestSignalSummary ?? ""),
          })),
        );
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当前运行实盘策略获取失败：${error?.message || "unknown error"}`);
        }
      }
    };

    loadLiveBase();
    const timer = window.setInterval(loadLiveBase, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadSignals = async () => {
      try {
        const data = await fetchLiveSignalList({
          ...signalQueryRange,
          page: signalPagination.page,
          pageSize: signalPagination.pageSize,
          symbols,
          text: "15m",
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setSignalRows(
          items.map((item: any) => ({
            createTime: sanitizeDisplayTime(String(item.createTime ?? "")),
            symbol: String(item.symbol ?? ""),
            text: String(item.text ?? ""),
            side: String(item.side ?? ""),
            ocType: String(item.ocType ?? ""),
            type: String(item.type ?? ""),
            scene: String(item.scene ?? ""),
            strategyName: String(item.strategyName ?? ""),
            strategyVersion: String(item.strategyVersion ?? ""),
            price: formatCompactNumber(String(item.price ?? "")),
            stopPrice: formatCompactNumber(String(item.stopPrice ?? "")),
            takerPrice: formatCompactNumber(String(item.takerPrice ?? "")),
            remark: String(item.remark ?? ""),
          })),
        );
        setSignalPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当日信号记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    if (activeTab !== "signals") return;
    loadSignals();
    const timer = window.setInterval(loadSignals, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, signalPagination.page, signalPagination.pageSize, signalQueryRange, symbols]);

  useEffect(() => {
    let cancelled = false;
    const loadOrders = async () => {
      try {
        const data = await fetchLiveOrderList({
          ...orderQueryRange,
          page: orderPagination.page,
          pageSize: orderPagination.pageSize,
          symbols,
          text: "15m",
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setOrderRows(
          items.map((item: any) => ({
            createTime: sanitizeDisplayTime(String(item.createTime ?? "")),
            eventTime: sanitizeDisplayTime(String(item.eventTime ?? "")),
            symbol: String(item.symbol ?? ""),
            side: String(item.side ?? ""),
            ordType: String(item.ordType ?? ""),
            ordStatus: String(item.ordStatus ?? ""),
            execType: String(item.execType ?? ""),
            strategyName: String(item.strategyName ?? ""),
            strategyVersion: String(item.strategyVersion ?? ""),
            scene: String(item.scene ?? ""),
            clOrdID: String(item.clOrdID ?? ""),
            orderID: String(item.orderID ?? ""),
            orderQty: formatCompactNumber(String(item.orderQty ?? "")),
            cumQty: formatCompactNumber(String(item.cumQty ?? "")),
            leavesQty: formatCompactNumber(String(item.leavesQty ?? "")),
            price: formatCompactNumber(String(item.price ?? "")),
            avgPx: formatCompactNumber(String(item.avgPx ?? "")),
            lastPx: formatCompactNumber(String(item.lastPx ?? "")),
            lastQty: formatCompactNumber(String(item.lastQty ?? "")),
            rejectText: String(item.rejectText ?? ""),
            realizedPnl: formatCompactNumber(String(item.realizedPnl ?? "")),
          })),
        );
        setOrderPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当日订单记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    if (activeTab !== "orders") return;
    loadOrders();
    const timer = window.setInterval(loadOrders, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, orderPagination.page, orderPagination.pageSize, orderQueryRange, symbols]);

  useEffect(() => {
    let cancelled = false;
    const loadTrades = async () => {
      try {
        const data = await fetchLiveTradeList({
          ...tradeQueryRange,
          page: tradePagination.page,
          pageSize: tradePagination.pageSize,
          symbols,
          text: "15m",
        });
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setTradeRows(
          items.map((item: any) => ({
            createTime: sanitizeDisplayTime(String(item.createTime ?? "")),
            eventTime: sanitizeDisplayTime(String(item.eventTime ?? "")),
            symbol: String(item.symbol ?? ""),
            side: String(item.side ?? ""),
            ordType: String(item.ordType ?? ""),
            execType: String(item.execType ?? ""),
            strategyName: String(item.strategyName ?? ""),
            strategyVersion: String(item.strategyVersion ?? ""),
            scene: String(item.scene ?? ""),
            clOrdID: String(item.clOrdID ?? ""),
            orderID: String(item.orderID ?? ""),
            execID: String(item.execID ?? ""),
            lastPx: formatCompactNumber(String(item.lastPx ?? "")),
            lastQty: formatCompactNumber(String(item.lastQty ?? "")),
            fee: formatCompactNumber(String(item.fee ?? "")),
            realizedPnl: formatCompactNumber(String(item.realizedPnl ?? "")),
          })),
        );
        setTradePagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`当日成交记录获取失败：${error?.message || "unknown error"}`);
        }
      }
    };
    if (activeTab !== "trades") return;
    loadTrades();
    const timer = window.setInterval(loadTrades, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, tradePagination.page, tradePagination.pageSize, tradeQueryRange, symbols]);

  const fallbackLlmStats = useMemo(() => {
    const total = selections.length;
    const sceneSuccess = selections.filter((item) => !!item.scene).length;
    const selectionSuccess = selections.filter((item) => !!item.strategyName || !!item.decision).length;
    return {
      scene: { total, success: sceneSuccess, fail: Math.max(0, total - sceneSuccess) },
      selection: { total, success: selectionSuccess, fail: Math.max(0, total - selectionSuccess) },
    };
  }, [selections]);

  const llmStats = llmOverview
    ? {
        scene: {
          total: llmOverview.sceneCallTotal,
          success: llmOverview.sceneSuccessTotal,
          fail: llmOverview.sceneFailTotal,
        },
        selection: {
          total: llmOverview.selectionCallTotal,
          success: llmOverview.selectionSuccessTotal,
          fail: llmOverview.selectionFailTotal,
        },
      }
    : fallbackLlmStats;

  async function openSelectionDetail(symbol: string, text: string, mode: "scene" | "selection" | "detail") {
    setDetailTitle(`${symbol} ${text} - ${mode === "scene" ? "场景内容" : mode === "selection" ? "策略内容" : "选择详情"}`);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const data = await fetchLiveSelectionDetail({ symbol, text });
      if (mode === "scene") {
        setDetailContent(String(data?.sceneAnalysis?.promptText ?? data?.sceneAnalysis?.reason ?? "暂无场景内容"));
      } else if (mode === "selection") {
        setDetailContent(String(data?.selection?.payloadJson ?? data?.selection?.reason ?? "暂无策略内容"));
      } else {
        setDetailContent(
          JSON.stringify(
            {
              symbol,
              text,
              sceneAnalysis: data?.sceneAnalysis ?? {},
              selection: data?.selection ?? {},
              activeLiveRows: data?.activeLiveRows ?? [],
            },
            null,
            2,
          ),
        );
      }
    } catch (error: any) {
      setDetailContent(`内容获取失败：${error?.message || "unknown error"}`);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleOnline(row: LiveStrategyRow) {
    try {
      await onlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbolScope,
        text: row.textScope,
      });
      setMessage(`已提交上线请求：${row.strategyName} ${row.strategyVersion}`);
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
      setMessage(`已提交下线请求：${row.strategyName} ${row.strategyVersion}`);
    } catch (error: any) {
      setMessage(`下线失败：${error?.message || "unknown error"}`);
    }
  }

  function closeModal() {
    setDetailTitle("");
    setDetailContent("");
    setDetailLoading(false);
  }

  function renderRecordQueryBar(
    range: TimeRangeState,
    setRange: (value: TimeRangeState) => void,
    onQuery: () => void,
    onResetToday: () => void,
  ) {
    return (
      <div className="form compact-form">
        <div className="field">
          <label>开始时间</label>
          <input
            type="datetime-local"
            value={range.startTime.replace(" ", "T")}
            onChange={(event) => setRange({ ...range, startTime: event.target.value.replace("T", " ") })}
          />
        </div>
        <div className="field">
          <label>结束时间</label>
          <input
            type="datetime-local"
            value={range.endTime.replace(" ", "T")}
            onChange={(event) => setRange({ ...range, endTime: event.target.value.replace("T", " ") })}
          />
        </div>
        <div className="field field-actions">
          <div className="actions compact">
            <button className="btn primary" onClick={onQuery}>
              查询
            </button>
            <button className="btn light" onClick={onResetToday}>
              回到今天
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="section active">
      <div className="card">
        <h2>当前实盘选择</h2>
        {message ? <div className="guide">{message}</div> : null}

        <div className="llm-status-grid">
          <div className="llm-note">
            <strong>场景选择</strong>
            <div className="quick">
              <span className="tag green">状态正常</span>
              <span className="tag blue">今日调用：{llmStats.scene.total}</span>
              <span className="tag green">成功：{llmStats.scene.success}</span>
              <span className="tag orange">失败：{llmStats.scene.fail}</span>
            </div>
          </div>
          <div className="llm-note">
            <strong>策略选择</strong>
            <div className="quick">
              <span className="tag green">状态正常</span>
              <span className="tag blue">今日调用：{llmStats.selection.total}</span>
              <span className="tag green">成功：{llmStats.selection.success}</span>
              <span className="tag orange">失败：{llmStats.selection.fail}</span>
            </div>
          </div>
        </div>

        <div className="live-list">
          {selections.map((row) => (
            <article key={`${row.symbol}-${row.text}`} className="live-item">
              <div className="live-head">
                <div>
                  <div className="live-title">{row.symbol}</div>
                  <div className="live-sub">
                    {row.text} / {humanScene(row.scene)}
                  </div>
                </div>
                <div className="strategy-row-actions">
                  <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text, "detail")}>
                    查看详情
                  </button>
                </div>
              </div>

              <div className="live-grid live-grid-four">
                <div className="live-block">
                  <h4>场景选择</h4>
                  <div className="kv">
                    <span>场景</span>
                    <b>{humanScene(row.scene)}</b>
                  </div>
                  <div className="kv">
                    <span>结构</span>
                    <b>{textOrDash(row.structure)}</b>
                  </div>
                  <div className="kv">
                    <span>确认</span>
                    <b>{textOrDash(row.confirmation)}</b>
                  </div>
                  <div className="kv">
                    <span>时间</span>
                    <b>{textOrDash(row.sceneTime)}</b>
                  </div>
                  <div className="actions compact">
                    <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text, "scene")}>
                      查看内容
                    </button>
                  </div>
                </div>

                <div className="live-block">
                  <h4>策略选择</h4>
                  <div className="kv">
                    <span>策略</span>
                    <b>{[row.strategyName, row.strategyVersion].filter(Boolean).join(" ") || "-"}</b>
                  </div>
                  <div className="kv">
                    <span>动作</span>
                    <b>{humanDecision(row.decision)}</b>
                  </div>
                  <div className="kv">
                    <span>风险</span>
                    <b>{textOrDash(row.risk)}</b>
                  </div>
                  <div className="kv">
                    <span>时间</span>
                    <b>{textOrDash(row.selectionTime)}</b>
                  </div>
                  <div className="actions compact">
                    <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text, "selection")}>
                      查看内容
                    </button>
                  </div>
                </div>

                <div className="live-block">
                  <h4>选择原因</h4>
                  <div className="reason">{row.reason || "-"}</div>
                </div>

                <div className="live-block">
                  <h4>今日表现</h4>
                  <div className="kv">
                    <span>信号</span>
                    <b>{row.todaySignalCount}</b>
                  </div>
                  <div className="kv">
                    <span>订单</span>
                    <b>{row.todayOrderCount}</b>
                  </div>
                  <div className="kv">
                    <span>成交</span>
                    <b>{row.todayTradeCount}</b>
                  </div>
                  <div className="kv">
                    <span>盈亏</span>
                    <b>{row.todayPnl}</b>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <h2>实盘运行</h2>
          <div className="tabs">
            <button className={`tab ${activeTab === "strategies" ? "active" : ""}`} onClick={() => setActiveTab("strategies")}>
              当前运行实盘策略
            </button>
            <button className={`tab ${activeTab === "signals" ? "active" : ""}`} onClick={() => setActiveTab("signals")}>
              信号记录
            </button>
            <button className={`tab ${activeTab === "orders" ? "active" : ""}`} onClick={() => setActiveTab("orders")}>
              订单记录
            </button>
            <button className={`tab ${activeTab === "trades" ? "active" : ""}`} onClick={() => setActiveTab("trades")}>
              成交记录
            </button>
          </div>
        </div>

        {activeTab === "strategies" ? (
          <div className="table">
            <table className="resizable-table">
              <colgroup>
                {Array.from({ length: 12 }).map((_, index) => (
                  <col key={index} style={strategyColumns.colStyle(index)} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {["策略", "版本", "交易品种", "频率", "场景", "状态", "今日表现", "最近信号", "上线时间", "下线时间", "来源", "操作"].map(
                    (title, index) => (
                      <th key={title}>
                        <div className="th-content">
                          <span>{title}</span>
                          {index < 11 ? <span className="col-resize-handle" onMouseDown={(event) => strategyColumns.startResize(index, event)} /> : null}
                        </div>
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {liveRows.length > 0 ? (
                  liveRows.map((row) => {
                    const todaySummary = `信号 ${row.todaySignalCount || "-"} / 订单 ${row.todayOrderCount || "-"} / 成交 ${row.todayTradeCount || "-"} / 盈亏 ${
                      row.todayPnl || "-"
                    }`;
                    const latestSignal = [row.latestSignalTime, row.latestSignalAction, row.latestSignalSummary].filter(Boolean).join(" / ") || "-";
                    return (
                      <tr key={row.id || `${row.strategyName}-${row.strategyVersion}-${row.symbolScope}-${row.effectiveTime}`}>
                        <td title={row.strategyName}>{row.strategyName || "-"}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                        <td title={row.symbolScope}>{row.symbolScope || "-"}</td>
                        <td title={row.textScope}>{row.textScope || "-"}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td>
                          <span className={`tag ${row.status === "ACTIVE" ? "green" : "orange"}`}>{humanStatus(row.status)}</span>
                        </td>
                        <td title={todaySummary}>{todaySummary}</td>
                        <td title={latestSignal}>{latestSignal}</td>
                        <td title={row.effectiveTime}>{row.effectiveTime || "-"}</td>
                        <td title={row.retireTime}>{row.retireTime || "-"}</td>
                        <td title={row.source}>{row.source || "-"}</td>
                        <td>
                          <div className="strategy-row-actions">
                            {row.status === "ACTIVE" ? (
                              <button className="btn danger" onClick={() => handleOffline(row)}>
                                下线
                              </button>
                            ) : (
                              <button className="btn success" onClick={() => handleOnline(row)}>
                                上线
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={12}>当前还没有可展示的实盘策略。</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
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
              () => {
                const range = todayRange();
                setSignalRange(range);
                setSignalPagination((current) => ({ ...current, page: 1 }));
                setSignalQueryRange(range);
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>
                  {Array.from({ length: 13 }).map((_, index) => (
                    <col key={index} style={signalColumns.colStyle(index)} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {["时间", "交易品种", "频率", "方向", "开平", "类型", "场景", "策略", "版本", "价格", "止损价", "止盈价", "备注"].map(
                      (title, index) => (
                        <th key={title}>
                          <div className="th-content">
                            <span>{title}</span>
                            {index < 12 ? <span className="col-resize-handle" onMouseDown={(event) => signalColumns.startResize(index, event)} /> : null}
                          </div>
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {signalRows.length > 0 ? (
                    signalRows.map((row, index) => (
                      <tr key={`${row.createTime}-${row.symbol}-${index}`}>
                        <td title={row.createTime}>{row.createTime || "-"}</td>
                        <td title={row.symbol}>{row.symbol || "-"}</td>
                        <td title={row.text}>{row.text || "-"}</td>
                        <td title={row.side}>{row.side || "-"}</td>
                        <td title={row.ocType}>{row.ocType || "-"}</td>
                        <td title={row.type}>{row.type || "-"}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td title={row.strategyName}>{row.strategyName || "-"}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                        <td title={row.price}>{row.price || "-"}</td>
                        <td title={row.stopPrice}>{row.stopPrice || "-"}</td>
                        <td title={row.takerPrice}>{row.takerPrice || "-"}</td>
                        <td title={row.remark}>{row.remark || "-"}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={13}>今天还没有可展示的信号记录。</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={signalPagination}
              onPrev={() => setSignalPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() =>
                setSignalPagination((current) => ({
                  ...current,
                  page: current.page + 1,
                }))
              }
            />
          </>
        ) : null}

        {activeTab === "orders" ? (
          <>
            {renderRecordQueryBar(
              orderRange,
              setOrderRange,
              () => {
                setOrderPagination((current) => ({ ...current, page: 1 }));
                setOrderQueryRange(orderRange);
              },
              () => {
                const range = todayRange();
                setOrderRange(range);
                setOrderPagination((current) => ({ ...current, page: 1 }));
                setOrderQueryRange(range);
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>
                  {Array.from({ length: 20 }).map((_, index) => (
                    <col key={index} style={orderColumns.colStyle(index)} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {["创建时间", "事件时间", "交易品种", "方向", "订单类型", "订单状态", "执行类型", "策略", "版本", "场景", "本地单号", "订单号", "委托数量", "累计成交", "剩余数量", "委托价格", "均价", "最新价", "最新量", "拒绝原因"].map(
                      (title, index) => (
                        <th key={title}>
                          <div className="th-content">
                            <span>{title}</span>
                            {index < 19 ? <span className="col-resize-handle" onMouseDown={(event) => orderColumns.startResize(index, event)} /> : null}
                          </div>
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {orderRows.length > 0 ? (
                    orderRows.map((row, index) => (
                      <tr key={`${row.orderID}-${row.createTime}-${index}`}>
                        <td title={row.createTime}>{row.createTime || "-"}</td>
                        <td title={row.eventTime}>{row.eventTime || "-"}</td>
                        <td title={row.symbol}>{row.symbol || "-"}</td>
                        <td title={row.side}>{row.side || "-"}</td>
                        <td title={row.ordType}>{row.ordType || "-"}</td>
                        <td title={row.ordStatus}>{row.ordStatus || "-"}</td>
                        <td title={row.execType}>{row.execType || "-"}</td>
                        <td title={row.strategyName}>{row.strategyName || "-"}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td title={row.clOrdID}>{row.clOrdID || "-"}</td>
                        <td title={row.orderID}>{row.orderID || "-"}</td>
                        <td title={row.orderQty}>{row.orderQty || "-"}</td>
                        <td title={row.cumQty}>{row.cumQty || "-"}</td>
                        <td title={row.leavesQty}>{row.leavesQty || "-"}</td>
                        <td title={row.price}>{row.price || "-"}</td>
                        <td title={row.avgPx}>{row.avgPx || "-"}</td>
                        <td title={row.lastPx}>{row.lastPx || "-"}</td>
                        <td title={row.lastQty}>{row.lastQty || "-"}</td>
                        <td title={row.rejectText}>{row.rejectText || "-"}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={20}>今天还没有可展示的订单记录。</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={orderPagination}
              onPrev={() => setOrderPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() =>
                setOrderPagination((current) => ({
                  ...current,
                  page: current.page + 1,
                }))
              }
            />
          </>
        ) : null}

        {activeTab === "trades" ? (
          <>
            {renderRecordQueryBar(
              tradeRange,
              setTradeRange,
              () => {
                setTradePagination((current) => ({ ...current, page: 1 }));
                setTradeQueryRange(tradeRange);
              },
              () => {
                const range = todayRange();
                setTradeRange(range);
                setTradePagination((current) => ({ ...current, page: 1 }));
                setTradeQueryRange(range);
              },
            )}
            <div className="table">
              <table className="resizable-table">
                <colgroup>
                  {Array.from({ length: 16 }).map((_, index) => (
                    <col key={index} style={tradeColumns.colStyle(index)} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {["创建时间", "事件时间", "交易品种", "方向", "订单类型", "执行类型", "策略", "版本", "场景", "本地单号", "订单号", "成交号", "成交价", "成交量", "手续费", "实现盈亏"].map(
                      (title, index) => (
                        <th key={title}>
                          <div className="th-content">
                            <span>{title}</span>
                            {index < 15 ? <span className="col-resize-handle" onMouseDown={(event) => tradeColumns.startResize(index, event)} /> : null}
                          </div>
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {tradeRows.length > 0 ? (
                    tradeRows.map((row, index) => (
                      <tr key={`${row.execID}-${row.createTime}-${index}`}>
                        <td title={row.createTime}>{row.createTime || "-"}</td>
                        <td title={row.eventTime}>{row.eventTime || "-"}</td>
                        <td title={row.symbol}>{row.symbol || "-"}</td>
                        <td title={row.side}>{row.side || "-"}</td>
                        <td title={row.ordType}>{row.ordType || "-"}</td>
                        <td title={row.execType}>{row.execType || "-"}</td>
                        <td title={row.strategyName}>{row.strategyName || "-"}</td>
                        <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                        <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                        <td title={row.clOrdID}>{row.clOrdID || "-"}</td>
                        <td title={row.orderID}>{row.orderID || "-"}</td>
                        <td title={row.execID}>{row.execID || "-"}</td>
                        <td title={row.lastPx}>{row.lastPx || "-"}</td>
                        <td title={row.lastQty}>{row.lastQty || "-"}</td>
                        <td title={row.fee}>{row.fee || "-"}</td>
                        <td title={row.realizedPnl}>{row.realizedPnl || "-"}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={16}>今天还没有可展示的成交记录。</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={tradePagination}
              onPrev={() => setTradePagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() =>
                setTradePagination((current) => ({
                  ...current,
                  page: current.page + 1,
                }))
              }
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
