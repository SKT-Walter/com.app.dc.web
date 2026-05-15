import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  createBacktest,
  fetchBacktestList,
  fetchBacktestReport,
  fetchPublishRecordList,
  fetchSubscribedSymbols,
} from "../../lib/workbenchApi";

type BacktestTaskRow = {
  time: string;
  taskId: string;
  strategyName: string;
  strategyDescription: string;
  strategyVersion: string;
  symbol: string;
  text: string;
  elapsed: string;
  status: string;
  statusCode: string;
  statusDetail: string;
  totalPnl: string;
  forwardScore: string;
  resultCount: string;
};

type PublishRecordRow = {
  publishTime: string;
  publishId: string;
  strategyName: string;
  strategyDescription: string;
  version: string;
  symbol: string;
  text: string;
  sourceTask: string;
  status: string;
};

type PaginationState = {
  page: number;
  pageSize: number;
  total: number;
};

type RecordTab = "task" | "publish";

const today = new Date().toISOString().slice(0, 10);
const defaultBacktestBeginDate = (() => {
  const value = new Date();
  value.setFullYear(value.getFullYear() - 2);
  return value.toISOString().slice(0, 10);
})();
const defaultBacktestEndDate = today;

function parseTime(value?: string) {
  return new Date(String(value ?? "").replace(" ", "T")).getTime() || 0;
}

function sortByTimeDesc<T extends { time?: string; publishTime?: string }>(items: T[]) {
  return [...items].sort((left, right) => parseTime(right.time || right.publishTime) - parseTime(left.time || left.publishTime));
}

function textOrDash(value?: unknown) {
  const text = String(value ?? "").trim();
  return text || "-";
}

function formatCompactNumber(value?: unknown) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "-";
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(6).replace(/\.?0+$/, "");
}

function formatElapsed(value?: unknown) {
  const ms = Number(value ?? 0);
  if (!Number.isFinite(ms) || ms <= 0) return "-";
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${totalMinutes}分钟`;
  }
  if (minutes === 0) {
    return `${hours}小时`;
  }
  return `${hours}小时${minutes}分钟`;
}

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function statusClass(code: string) {
  const upper = String(code || "").toUpperCase();
  if (upper.includes("FAIL")) return "red";
  if (upper.includes("RUN")) return "blue";
  if (upper.includes("SUSPEND") || upper.includes("PEND") || upper.includes("QUEUE") || upper.includes("RETRY")) return "orange";
  return "green";
}

function canShowTaskReport(row: BacktestTaskRow) {
  return String(row.statusCode || "").toUpperCase().includes("SUCCESS");
}

function normalizeTaskRow(item: any): BacktestTaskRow {
  return {
    time: String(item.updateTime ?? item.createTime ?? item.task?.updateTime ?? ""),
    taskId: String(item.backtestTaskId ?? item.taskId ?? ""),
    strategyName: String(item.strategyName ?? ""),
    strategyDescription: String(item.strategyDescription ?? item.candidate?.description ?? ""),
    strategyVersion: String(item.strategyVersion ?? ""),
    symbol: String(item.payloadSummary?.symbol ?? item.payloadSummary?.symbols ?? ""),
    text: String(item.payloadSummary?.text ?? ""),
    elapsed: formatElapsed(item.elapsedMs),
    status: String(item.status ?? ""),
    statusCode: String(item.statusCode ?? item.status ?? ""),
    statusDetail: String(item.statusDetail ?? ""),
    totalPnl: formatCompactNumber(item.summary?.totalPnl ?? "-"),
    forwardScore: formatCompactNumber(item.summary?.forwardScore ?? "-"),
    resultCount: String(item.report?.resultCount ?? item.summary?.resultCount ?? "-"),
  };
}

function normalizePublishRecordRow(item: any): PublishRecordRow {
  return {
    publishTime: String(item.eventTime ?? ""),
    publishId: String(item.id ?? ""),
    strategyName: String(item.strategyName ?? ""),
    strategyDescription: String(item.strategyDescription ?? ""),
    version: String(item.toVersion ?? ""),
    symbol: String(item.summary?.symbol ?? "-"),
    text: String(item.summary?.text ?? "-"),
    sourceTask: String(item.summary?.sid ?? item.summary?.strategyVersion ?? "-"),
    status: String(item.eventType ?? "发布成功"),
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

export function WorkbenchBacktestPage() {
  const taskColumns = useResizableColumns([170, 230, 180, 110, 130, 100, 120, 120, 90, 320, 150], 90);
  const publishColumns = useResizableColumns([170, 180, 110, 120, 90, 220, 150], 90);

  const [tasks, setTasks] = useState<BacktestTaskRow[]>([]);
  const [records, setRecords] = useState<PublishRecordRow[]>([]);
  const [taskSummary, setTaskSummary] = useState({ total: 0, success: 0, running: 0, suspended: 0, failed: 0 });
  const [symbols, setSymbols] = useState<string[]>([]);
  const [beginDate, setBeginDate] = useState(defaultBacktestBeginDate);
  const [endDate, setEndDate] = useState(defaultBacktestEndDate);
  const [text, setText] = useState("15m");
  const [symbol, setSymbol] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [strategyVersion, setStrategyVersion] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");

  const [taskStartDate, setTaskStartDate] = useState(today);
  const [taskEndDate, setTaskEndDate] = useState(today);
  const [taskQuery, setTaskQuery] = useState({ start: today, end: today });
  const [taskPagination, setTaskPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });

  const [publishStartDate, setPublishStartDate] = useState(today);
  const [publishEndDate, setPublishEndDate] = useState(today);
  const [publishQuery, setPublishQuery] = useState({ start: today, end: today });
  const [publishPagination, setPublishPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });

  const [recordTab, setRecordTab] = useState<RecordTab>("task");
  const [reportTitle, setReportTitle] = useState("");
  const [reportHtml, setReportHtml] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchSubscribedSymbols("15m", 200)
      .then((items) => {
        if (cancelled) return;
        setSymbols(items);
        setSymbol((current) => current || items[0] || "");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadData = () => {
      fetchBacktestList({
        dateFrom: taskQuery.start,
        dateTo: taskQuery.end,
        page: taskPagination.page,
        pageSize: taskPagination.pageSize,
      })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setTasks(sortByTimeDesc(items.map(normalizeTaskRow)));
          setTaskPagination((current) => ({
            ...current,
            total: Number(data?.total ?? items.length),
            page: Number(data?.page ?? current.page),
            pageSize: Number(data?.pageSize ?? current.pageSize),
          }));
          setTaskSummary({
            total: Number(data?.summary?.total ?? data?.total ?? items.length),
            success: Number(data?.summary?.success ?? 0),
            running: Number(data?.summary?.running ?? 0),
            suspended: Number(data?.summary?.suspended ?? 0),
            failed: Number(data?.summary?.failed ?? 0),
          });
        })
        .catch((error: any) => {
          if (!cancelled) openNotice("提示", `回测任务列表获取失败：${error?.message || "unknown error"}`);
        });

      fetchPublishRecordList({
        dateFrom: publishQuery.start,
        dateTo: publishQuery.end,
        page: publishPagination.page,
        pageSize: publishPagination.pageSize,
      })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setRecords(sortByTimeDesc(items.map(normalizePublishRecordRow)));
          setPublishPagination((current) => ({
            ...current,
            total: Number(data?.total ?? items.length),
            page: Number(data?.page ?? current.page),
            pageSize: Number(data?.pageSize ?? current.pageSize),
          }));
        })
        .catch((error: any) => {
          if (!cancelled) openNotice("提示", `发布记录获取失败：${error?.message || "unknown error"}`);
        });
    };

    loadData();

    const isTodayTaskQuery = taskQuery.start === today && taskQuery.end === today;
    const isTodayPublishQuery = publishQuery.start === today && publishQuery.end === today;
    const timer = isTodayTaskQuery || isTodayPublishQuery ? window.setInterval(loadData, 5000) : undefined;

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [taskPagination.page, taskPagination.pageSize, taskQuery, publishPagination.page, publishPagination.pageSize, publishQuery]);

  const taskOptions = useMemo(
    () =>
      tasks.map((row) => ({
        value: row.taskId,
        label: `${(row.time || "").slice(11, 16) || "--:--"} | ${row.strategyName || "-"} | ${row.taskId || "-"}`,
        row,
      })),
    [tasks],
  );

  useEffect(() => {
    if (selectedTaskId) return;
    if (taskOptions.length === 0) return;
    const first = taskOptions[0].row;
    setSelectedTaskId(first.taskId);
    setStrategyName(first.strategyName || "");
    setStrategyVersion(first.strategyVersion || "");
    setSymbol((current) => current || first.symbol || "");
    setText(first.text || "15m");
  }, [selectedTaskId, taskOptions]);

  const metrics = useMemo(
    () => [
      { label: "回测任务总数", value: String(taskSummary.total), hint: "默认显示今天提交的回测任务" },
      { label: "回测成功", value: String(taskSummary.success), hint: "可直接查看报告" },
      { label: "已挂起", value: String(taskSummary.suspended), hint: "等待重试等任务会显示在这里" },
      { label: "发布记录", value: String(records.length), hint: "当前查询范围内的发布记录" },
      { label: "运行中", value: String(taskSummary.running), hint: "等待任务处理完成" },
    ],
    [records.length, taskSummary],
  );

  function openNotice(title: string, content: string) {
    setNoticeTitle(title);
    setNoticeContent(content);
  }

  function closeNotice() {
    setNoticeTitle("");
    setNoticeContent("");
  }

  function closeReport() {
    setReportTitle("");
    setReportHtml("");
    setReportLoading(false);
  }

  async function openTaskReport(taskId: string) {
    setReportTitle(`回测报告 - ${taskId}`);
    setReportHtml("");
    setReportLoading(true);
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      const html = String(data?.htmlContent ?? "");
      setReportHtml(html);
      if (!html) openNotice("提示", "当前任务还没有可展示的回测报告。");
    } catch (error: any) {
      openNotice("提示", `回测报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setReportLoading(false);
    }
  }

  async function downloadTaskReport(taskId: string) {
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      const html = String(data?.htmlContent ?? "");
      if (!html) {
        openNotice("提示", "当前任务还没有可下载的回测报告。");
        return;
      }
      downloadHtml(`${taskId}.html`, html);
    } catch (error: any) {
      openNotice("提示", `回测报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function openPublishReport(row: PublishRecordRow) {
    setReportTitle(`发布对应报告 - ${row.strategyName} ${row.version}`);
    setReportHtml("");
    setReportLoading(true);
    try {
      const data = await fetchBacktestReport({ strategyName: row.strategyName, strategyVersion: row.version });
      const html = String(data?.htmlContent ?? "");
      setReportHtml(html);
      if (!html) openNotice("提示", "当前发布记录还没有可展示的回测报告。");
    } catch (error: any) {
      openNotice("提示", `报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setReportLoading(false);
    }
  }

  async function downloadPublishReport(row: PublishRecordRow) {
    try {
      const data = await fetchBacktestReport({ strategyName: row.strategyName, strategyVersion: row.version });
      const html = String(data?.htmlContent ?? "");
      if (!html) {
        openNotice("提示", "当前发布记录还没有可下载的回测报告。");
        return;
      }
      downloadHtml(`${row.strategyName}_${row.version}.html`, html);
    } catch (error: any) {
      openNotice("提示", `报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleCreateBacktest() {
    try {
      const data = await createBacktest({
        strategyName,
        strategyVersion,
        symbol,
        text,
        beginDate,
        endDate,
      });
      openNotice("回测任务已创建", `任务号：${data?.backtestTaskId || data?.taskId || "-"}`);
      setTaskPagination((current) => ({ ...current, page: 1 }));
      setTaskQuery({ start: today, end: today });
      setTaskStartDate(today);
      setTaskEndDate(today);
      setRecordTab("task");
    } catch (error: any) {
      openNotice("回测创建失败", error?.message || "unknown error");
    }
  }

  function renderTaskTable(rows: BacktestTaskRow[], emptyText: string) {
    const headers = ["时间", "回测任务", "策略名称", "版本", "品种", "频率", "回测耗时", "状态", "结果数", "说明", "操作"];
    return (
      <div className="table">
        <table className="resizable-table">
          <colgroup>
            {Array.from({ length: 11 }).map((_, index) => (
              <col key={index} style={taskColumns.colStyle(index)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {headers.map((title, index) => (
                <th key={title}>
                  <div className="th-content">
                    <span>{title}</span>
                    {index < headers.length - 1 ? (
                      <span className="col-resize-handle" onMouseDown={(event) => taskColumns.startResize(index, event)} />
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <tr key={row.taskId || `${row.strategyName}-${row.time}`}>
                  <td title={row.time}>{row.time || "-"}</td>
                  <td title={row.taskId}>{row.taskId || "-"}</td>
                  <td title={row.strategyDescription || row.strategyName}>{row.strategyName || "-"}</td>
                  <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                  <td title={row.symbol}>{row.symbol || "-"}</td>
                  <td title={row.text}>{row.text || "-"}</td>
                  <td title={row.elapsed}>{row.elapsed}</td>
                  <td title={row.status || row.statusCode}>
                    <span className={`tag ${statusClass(row.statusCode)}`}>{row.status || row.statusCode || "-"}</span>
                  </td>
                  <td title={row.resultCount}>{row.resultCount}</td>
                  <td className="table-subtext" title={row.statusDetail}>
                    {row.statusDetail || "-"}
                  </td>
                  <td>
                    {canShowTaskReport(row) ? (
                      <div className="row-actions">
                        <button className="btn light" onClick={() => openTaskReport(row.taskId)}>
                          查看
                        </button>
                        <button className="btn light" onClick={() => downloadTaskReport(row.taskId)}>
                          下载
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={11}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  function renderPublishTable(rows: PublishRecordRow[], emptyText: string) {
    const headers = ["时间", "策略名称", "版本", "品种", "频率", "来源任务", "操作"];
    return (
      <div className="table">
        <table className="resizable-table">
          <colgroup>
            {Array.from({ length: 7 }).map((_, index) => (
              <col key={index} style={publishColumns.colStyle(index)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {headers.map((title, index) => (
                <th key={title}>
                  <div className="th-content">
                    <span>{title}</span>
                    {index < headers.length - 1 ? (
                      <span className="col-resize-handle" onMouseDown={(event) => publishColumns.startResize(index, event)} />
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <tr key={row.publishId || `${row.strategyName}-${row.version}-${row.publishTime}`}>
                  <td title={row.publishTime}>{row.publishTime || "-"}</td>
                  <td title={row.strategyDescription || row.strategyName}>{row.strategyName || "-"}</td>
                  <td title={row.version}>{row.version || "-"}</td>
                  <td title={row.symbol}>{row.symbol || "-"}</td>
                  <td title={row.text}>{row.text || "-"}</td>
                  <td title={row.sourceTask}>{row.sourceTask || "-"}</td>
                  <td>
                    <div className="row-actions">
                      <button className="btn light" onClick={() => openPublishReport(row)}>
                        查看
                      </button>
                      <button className="btn light" onClick={() => downloadPublishReport(row)}>
                        下载
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="section active">
      <div className="grid system-metrics-grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>回测条件</h2>
        <div className="backtest-condition-grid">
          <label className="field">
            <span>开始日期</span>
            <input type="date" value={beginDate} onChange={(event) => setBeginDate(event.target.value)} />
          </label>
          <label className="field">
            <span>结束日期</span>
            <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <label className="field">
            <span>频率</span>
            <select value={text} onChange={(event) => setText(event.target.value)}>
              <option value="15m">15m</option>
              <option value="30m">30m</option>
              <option value="1h">1h</option>
              <option value="4h">4h</option>
            </select>
          </label>
          <label className="field">
            <span>交易品种</span>
            <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
              {symbols.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="backtest-form">
          <label className="field">
            <span>策略名称</span>
            <select
              value={selectedTaskId}
              onChange={(event) => {
                const nextId = event.target.value;
                setSelectedTaskId(nextId);
                const selected = taskOptions.find((item) => item.value === nextId)?.row;
                if (!selected) return;
                setStrategyName(selected.strategyName || "");
                setStrategyVersion(selected.strategyVersion || "");
                if (selected.symbol && selected.symbol !== "-") setSymbol(selected.symbol);
                if (selected.text && selected.text !== "-") setText(selected.text);
              }}
            >
              {taskOptions.length > 0 ? (
                taskOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))
              ) : (
                <option value="">今天还没有可选的回测任务</option>
              )}
            </select>
          </label>
        </div>

        <div className="actions backtest-actions">
          <button className="btn primary" onClick={handleCreateBacktest}>
            开始回测
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button className={`tab ${recordTab === "task" ? "active" : ""}`} type="button" onClick={() => setRecordTab("task")}>
            回测任务记录
          </button>
          <button className={`tab ${recordTab === "publish" ? "active" : ""}`} type="button" onClick={() => setRecordTab("publish")}>
            发布实盘记录
          </button>
        </div>

        {recordTab === "task" ? (
          <>
            <div className="form compact-form">
              <div className="field">
                <label>开始日期</label>
                <input type="date" value={taskStartDate} onChange={(event) => setTaskStartDate(event.target.value)} />
              </div>
              <div className="field">
                <label>结束日期</label>
                <input type="date" value={taskEndDate} onChange={(event) => setTaskEndDate(event.target.value)} />
              </div>
              <div className="field field-actions">
                <button
                  className="btn primary"
                  onClick={() => {
                    setTaskPagination((current) => ({ ...current, page: 1 }));
                    setTaskQuery({ start: taskStartDate, end: taskEndDate });
                  }}
                >
                  查询
                </button>
              </div>
            </div>
            {renderTaskTable(tasks, "所选日期范围内暂无回测任务")}
            <PaginationBar
              pagination={taskPagination}
              onPrev={() => setTaskPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() =>
                setTaskPagination((current) => {
                  const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                  return { ...current, page: Math.min(totalPages, current.page + 1) };
                })
              }
            />
          </>
        ) : (
          <>
            <div className="form compact-form">
              <div className="field">
                <label>开始日期</label>
                <input type="date" value={publishStartDate} onChange={(event) => setPublishStartDate(event.target.value)} />
              </div>
              <div className="field">
                <label>结束日期</label>
                <input type="date" value={publishEndDate} onChange={(event) => setPublishEndDate(event.target.value)} />
              </div>
              <div className="field field-actions">
                <button
                  className="btn primary"
                  onClick={() => {
                    setPublishPagination((current) => ({ ...current, page: 1 }));
                    setPublishQuery({ start: publishStartDate, end: publishEndDate });
                  }}
                >
                  查询
                </button>
              </div>
            </div>
            {renderPublishTable(records, "所选日期范围内暂无发布记录")}
            <PaginationBar
              pagination={publishPagination}
              onPrev={() => setPublishPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() =>
                setPublishPagination((current) => {
                  const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                  return { ...current, page: Math.min(totalPages, current.page + 1) };
                })
              }
            />
          </>
        )}
      </div>

      <WorkbenchModal open={Boolean(reportTitle)} title={reportTitle} width="xlarge" onClose={closeReport}>
        {reportLoading ? (
          <div className="report-loading">正在加载报告...</div>
        ) : reportHtml ? (
          <iframe title={reportTitle} className="report-frame" srcDoc={reportHtml} />
        ) : (
          <div className="report-empty">当前还没有可展示的报告。</div>
        )}
      </WorkbenchModal>

      <WorkbenchModal open={Boolean(noticeTitle)} title={noticeTitle} width="medium" onClose={closeNotice}>
        <pre className="code-block">{noticeContent}</pre>
      </WorkbenchModal>
    </section>
  );
}
