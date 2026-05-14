import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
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
  strategyVersion: string;
  symbol: string;
  text: string;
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
  version: string;
  symbol: string;
  text: string;
  sourceTask: string;
  status: string;
};

const today = new Date().toISOString().slice(0, 10);

function parseTime(value?: string) {
  return new Date((value || "").replace(" ", "T")).getTime() || 0;
}

function sortByTimeDesc<T extends { time?: string; publishTime?: string }>(items: T[]) {
  return [...items].sort((a, b) => parseTime(b.time || b.publishTime) - parseTime(a.time || a.publishTime));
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

function normalizeTaskRow(item: any): BacktestTaskRow {
  return {
    time: String(item.updateTime ?? item.createTime ?? item.task?.updateTime ?? ""),
    taskId: String(item.backtestTaskId ?? item.taskId ?? ""),
    strategyName: String(item.strategyName ?? ""),
    strategyVersion: String(item.strategyVersion ?? ""),
    symbol: String(item.payloadSummary?.symbol ?? item.payloadSummary?.symbols ?? ""),
    text: String(item.payloadSummary?.text ?? ""),
    status: String(item.status ?? ""),
    statusCode: String(item.statusCode ?? item.status ?? ""),
    statusDetail: String(item.statusDetail ?? ""),
    totalPnl: String(item.summary?.totalPnl ?? "-"),
    forwardScore: String(item.summary?.forwardScore ?? "-"),
    resultCount: String(item.summary?.resultCount ?? "-"),
  };
}

function normalizePublishRecordRow(item: any): PublishRecordRow {
  return {
    publishTime: String(item.eventTime ?? ""),
    publishId: String(item.id ?? ""),
    strategyName: String(item.strategyName ?? ""),
    version: String(item.toVersion ?? ""),
    symbol: String(item.summary?.symbol ?? "-"),
    text: String(item.summary?.text ?? "-"),
    sourceTask: String(item.summary?.sid ?? item.summary?.strategyVersion ?? "-"),
    status: String(item.eventType ?? "发布成功"),
  };
}

function statusClass(code: string) {
  const upper = String(code || "").toUpperCase();
  if (upper.includes("FAIL")) return "red";
  if (upper.includes("RUN")) return "blue";
  if (upper.includes("SUSPEND") || upper.includes("PEND") || upper.includes("QUEUE")) return "orange";
  return "green";
}

export function WorkbenchBacktestPage() {
  const [tab, setTab] = useState<"tasks" | "publish">("tasks");
  const [tasks, setTasks] = useState<BacktestTaskRow[]>([]);
  const [records, setRecords] = useState<PublishRecordRow[]>([]);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [beginDate, setBeginDate] = useState("2026-04-01");
  const [endDate, setEndDate] = useState("2026-05-11");
  const [text, setText] = useState("15m");
  const [symbol, setSymbol] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [strategyVersion, setStrategyVersion] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");

  const [reportTitle, setReportTitle] = useState("");
  const [reportHtml, setReportHtml] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchSubscribedSymbols("15m", 200)
      .then((items) => {
        if (!cancelled) {
          setSymbols(items);
          setSymbol((current) => current || items[0] || "");
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadData = () => {
      fetchBacktestList({ date: today, limit: 50 })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setTasks(sortByTimeDesc(items.map(normalizeTaskRow)));
        })
        .catch((error: any) => {
          if (!cancelled) {
            openNotice("提示", `回测任务列表获取失败：${error?.message || "unknown error"}`);
          }
        });

      fetchPublishRecordList({ date: today, limit: 50 })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setRecords(sortByTimeDesc(items.map(normalizePublishRecordRow)));
        })
        .catch(() => undefined);
    };

    loadData();
    const timer = window.setInterval(loadData, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const strategyOptions = useMemo(() => {
    const names: string[] = [];
    for (const row of tasks) {
      if (row.strategyName && !names.includes(row.strategyName)) {
        names.push(row.strategyName);
      }
    }
    return names;
  }, [tasks]);

  const versionOptions = useMemo(() => {
    const versions: string[] = [];
    for (const row of tasks) {
      if (row.strategyName === strategyName && row.strategyVersion && !versions.includes(row.strategyVersion)) {
        versions.push(row.strategyVersion);
      }
    }
    return versions;
  }, [tasks, strategyName]);

  const taskOptions = useMemo(() => {
    return tasks.map((row) => ({
      value: row.taskId,
      label: `${(row.time || "").slice(11, 16) || "--:--"} | ${row.strategyName || "-"} | ${row.taskId || "-"}`.trim(),
      row,
    }));
  }, [tasks]);

  useEffect(() => {
    if (!selectedTaskId && taskOptions.length > 0) {
      const first = taskOptions[0].row;
      setSelectedTaskId(first.taskId);
      setStrategyName(first.strategyName || "");
      setStrategyVersion(first.strategyVersion || "");
      setSymbol((current) => current || first.symbol || "");
      setText(first.text || "15m");
    }
  }, [selectedTaskId, taskOptions]);

  useEffect(() => {
    if (versionOptions.length > 0 && !versionOptions.includes(strategyVersion)) {
      setStrategyVersion(versionOptions[0]);
    }
    if (versionOptions.length === 0) {
      setStrategyVersion("");
    }
  }, [strategyVersion, versionOptions]);

  const metrics = useMemo(() => {
    const total = tasks.length;
    const success = tasks.filter((item) => item.statusCode.toUpperCase().includes("SUCCESS")).length;
    const running = tasks.filter((item) => item.statusCode.toUpperCase().includes("RUN")).length;
    const suspended = tasks.filter((item) => item.statusCode.toUpperCase().includes("SUSPEND")).length;
    return [
      { label: "今天的回测任务", value: String(total), hint: "按提交时间倒序展示" },
      { label: "回测成功", value: String(success), hint: "可以直接查看报告" },
      { label: "已挂起", value: String(suspended), hint: "样本窗口不足等任务会显示在这里" },
      { label: "发布成功", value: String(records.length), hint: "今天已经发布到实盘的记录" },
      { label: "运行中", value: String(running), hint: "等待任务处理完成" },
    ];
  }, [records.length, tasks]);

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
      if (!html) {
        openNotice("提示", "当前任务还没有可展示的回测报告。");
      }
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
      if (!html) {
        openNotice("提示", "当前发布记录还没有可展示的回测报告。");
      }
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
      const latest = await fetchBacktestList({ date: today, limit: 50 });
      const items = Array.isArray(latest?.items) ? latest.items : [];
      setTasks(sortByTimeDesc(items.map(normalizeTaskRow)));
    } catch (error: any) {
      openNotice("回测创建失败", error?.message || "unknown error");
    }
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
                <option key={item} value={item}>{item}</option>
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
                if (selected) {
                  setStrategyName(selected.strategyName || "");
                  setStrategyVersion(selected.strategyVersion || "");
                  if (selected.symbol) {
                    setSymbol(selected.symbol);
                  }
                  if (selected.text) {
                    setText(selected.text);
                  }
                }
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
          <button className="btn primary" onClick={handleCreateBacktest}>开始回测</button>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === "tasks" ? "active" : ""}`} onClick={() => setTab("tasks")}>当天提交的回测任务</button>
        <button className={`tab ${tab === "publish" ? "active" : ""}`} onClick={() => setTab("publish")}>当天发布实盘成功记录</button>
      </div>

      {tab === "tasks" ? (
        <div className="card">
          <div className="table">
            <table>
              <colgroup>
                <col className="col-l" />
                <col className="col-m" />
                <col className="col-s" />
                <col className="col-s" />
                <col className="col-s" />
                <col className="col-s" />
                <col className="col-s" />
                <col className="col-l" />
                <col className="col-xs" />
              </colgroup>
              <thead>
                <tr>
                  <th>提交时间</th>
                  <th>策略名称</th>
                  <th>版本</th>
                  <th>品种</th>
                  <th>周期</th>
                  <th>状态</th>
                  <th>结果数</th>
                  <th>说明</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((row) => (
                  <tr key={row.taskId}>
                    <td>{row.time || "-"}</td>
                    <td title={row.strategyName}>{row.strategyName || "-"}</td>
                    <td>{row.strategyVersion || "-"}</td>
                    <td>{row.symbol || "-"}</td>
                    <td>{row.text || "-"}</td>
                    <td><span className={`tag ${statusClass(row.statusCode)}`}>{row.status || row.statusCode || "-"}</span></td>
                    <td>{row.resultCount}</td>
                    <td className="table-subtext" title={row.statusDetail}>{row.statusDetail || "-"}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn light" onClick={() => openTaskReport(row.taskId)}>查看</button>
                        <button className="btn light" onClick={() => downloadTaskReport(row.taskId)}>下载</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table">
            <table>
              <colgroup>
                <col className="col-l" />
                <col className="col-m" />
                <col className="col-s" />
                <col className="col-s" />
                <col className="col-s" />
                <col className="col-m" />
                <col className="col-xs" />
              </colgroup>
              <thead>
                <tr>
                  <th>发布时间</th>
                  <th>策略名称</th>
                  <th>版本</th>
                  <th>品种</th>
                  <th>周期</th>
                  <th>来源任务</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {records.map((row) => (
                  <tr key={row.publishId || `${row.strategyName}-${row.version}-${row.publishTime}`}>
                    <td>{row.publishTime || "-"}</td>
                    <td title={row.strategyName}>{row.strategyName || "-"}</td>
                    <td>{row.version || "-"}</td>
                    <td>{row.symbol || "-"}</td>
                    <td>{row.text || "-"}</td>
                    <td title={row.sourceTask}>{row.sourceTask || "-"}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn light" onClick={() => openPublishReport(row)}>查看</button>
                        <button className="btn light" onClick={() => downloadPublishReport(row)}>下载</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <WorkbenchModal
        open={Boolean(reportTitle)}
        title={reportTitle}
        width="xlarge"
        onClose={closeReport}
      >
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
