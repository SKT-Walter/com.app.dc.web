import { useEffect, useMemo, useState } from "react";
import { LineTrendChart } from "../../components/LineTrendChart";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  fetchSubscribedSymbols,
  fetchSystemErrorDetail,
  fetchSystemErrorList,
  fetchSystemOverview,
  fetchSystemProcessMonitorHistory,
  fetchSystemProcessMonitorSnapshot,
  fetchSystemServerMonitorHistory,
  fetchSystemServerMonitorSnapshot,
} from "../../lib/workbenchApi";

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

type MonitorTab = "error" | "server" | "process";

const today = new Date().toISOString().slice(0, 10);
const tenDaysAgo = (() => {
  const value = new Date();
  value.setDate(value.getDate() - 9);
  return value.toISOString().slice(0, 10);
})();
const pageSize = 20;
const errorDays = 2;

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

function sanitizeModuleTimeText(value: string) {
  return value.includes("1970-01-01") ? "" : value;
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
  const moduleColumns = useResizableColumns([160, 120, 520], 90);
  const errorColumns = useResizableColumns([170, 100, 120, 520, 90, 100], 90);
  const processColumns = useResizableColumns([120, 110, 90, 170, 130, 110, 110, 140], 90);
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

  const [serverSnapshot, setServerSnapshot] = useState<any>(null);
  const [serverHistory, setServerHistory] = useState<any[]>([]);
  const [processSnapshot, setProcessSnapshot] = useState<any[]>([]);
  const [processHistory, setProcessHistory] = useState<any[]>([]);
  const [selectedService, setSelectedService] = useState("GW");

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
        });
    };
    loadOverview();
    const timer = window.setInterval(loadOverview, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [symbols]);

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
        });
    };
    loadErrors();
    const timer = window.setInterval(loadErrors, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, currentPage]);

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
    const snapshotTimer = window.setInterval(loadSnapshot, 5000);
    const historyTimer = window.setInterval(loadHistory, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(snapshotTimer);
      window.clearInterval(historyTimer);
    };
  }, [activeTab]);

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
    const snapshotTimer = window.setInterval(loadSnapshot, 5000);
    const historyTimer = window.setInterval(loadHistory, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(snapshotTimer);
      window.clearInterval(historyTimer);
    };
  }, [activeTab, selectedService]);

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
              <LineTrendChart title="最近 10 天 CPU 使用率" points={toServerPoints(serverHistory, "cpuUsagePct")} />
              <LineTrendChart title="最近 10 天内存使用率" points={toServerPoints(serverHistory, "memoryUsagePct")} color="#16a34a" />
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
              <LineTrendChart title={`${selectedService} 最近 10 天 CPU 使用率`} points={toServerPoints(processHistorySeries, "cpuUsagePct")} />
              <LineTrendChart title={`${selectedService} 最近 10 天内存使用率`} points={toServerPoints(processHistorySeries, "memoryUsagePct")} color="#f59e0b" />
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
