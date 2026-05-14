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

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function parseTime(value?: string) {
  return new Date((value || "").replace(" ", "T")).getTime() || 0;
}

function sortByTimeDesc<T extends { time?: string; publishTime?: string }>(items: T[]) {
  return [...items].sort((a, b) => parseTime(b.time || b.publishTime) - parseTime(a.time || a.publishTime)) as T[];
}

function normalizeTaskRow(item: any): BacktestTaskRow {
  return {
    time: String(item.createTime ?? item.task?.createTime ?? ""),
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

function statusClass(status: string) {
  const upper = status.toUpperCase();
  if (upper.includes("FAIL")) {
    return "red";
  }
  if (upper.includes("RUN")) {
    return "blue";
  }
  if (upper.includes("PEND") || upper.includes("SUSPEND")) {
    return "orange";
  }
  return "green";
}

export function WorkbenchBacktestPage() {
  const [tab, setTab] = useState<"tasks" | "publish">("tasks");
  const [tasks, setTasks] = useState<BacktestTaskRow[]>([]);
  const [records, setRecords] = useState<PublishRecordRow[]>([]);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [message, setMessage] = useState("这里展示今天提交的回测任务和发布记录，查看或下载时才会读取完整报告。");
  const [reportTitle, setReportTitle] = useState("");
  const [reportHtml, setReportHtml] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [beginDate, setBeginDate] = useState("2026-04-01");
  const [endDate, setEndDate] = useState("2026-05-11");
  const [text, setText] = useState("15m");
  const [symbol, setSymbol] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [strategyVersion, setStrategyVersion] = useState("");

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
    fetchBacktestList({ date: today, limit: 50 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setTasks(sortByTimeDesc(items.map(normalizeTaskRow)));
      })
      .catch((error: any) => setMessage(`回测任务列表获取失败：${error?.message || "unknown error"}`));

    fetchPublishRecordList({ date: today, limit: 50 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setRecords(sortByTimeDesc(items.map(normalizePublishRecordRow)));
      })
      .catch(() => undefined);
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

  useEffect(() => {
    if (!strategyName && strategyOptions.length > 0) {
      setStrategyName(strategyOptions[0]);
    }
  }, [strategyName, strategyOptions]);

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
    return [
      { label: "今天的回测任务", value: String(total), hint: "按提交时间倒序展示" },
      { label: "回测成功", value: String(success), hint: "可以直接查看报告" },
      { label: "发布成功", value: String(records.length), hint: "今天已经发布到实盘的记录" },
      { label: "运行中", value: String(running), hint: "等待任务处理完成" },
    ];
  }, [records.length, tasks]);

  async function openTaskReport(taskId: string) {
    setReportTitle(`回测报告 - ${taskId}`);
    setReportHtml("");
    setReportLoading(true);
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      const html = String(data?.htmlContent ?? "");
      setReportHtml(html);
      if (!html) {
        setMessage("当前任务还没有可以展示的回测报告。");
      }
    } catch (error: any) {
      setMessage(`回测报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setReportLoading(false);
    }
  }

  async function openPublishReport(row: PublishRecordRow) {
    setReportTitle(`发布对应报告 - ${row.strategyName} ${row.version}`);
    setReportHtml("");
    setReportLoading(true);
    try {
      const data = await fetchBacktestReport({
        strategyName: row.strategyName,
        strategyVersion: row.version,
      });
      const html = String(data?.htmlContent ?? "");
      setReportHtml(html);
      if (!html) {
        setMessage("当前发布记录还没有可以展示的回测报告。");
      }
    } catch (error: any) {
      setMessage(`报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setReportLoading(false);
    }
  }

  async function downloadTaskReport(taskId: string) {
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      const html = String(data?.htmlContent ?? "");
      if (!html) {
        setMessage("当前任务还没有可以下载的回测报告。");
        return;
      }
      downloadHtml(`${taskId}.html`, html);
    } catch (error: any) {
      setMessage(`回测报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function downloadPublishReport(row: PublishRecordRow) {
    try {
      const data = await fetchBacktestReport({
        strategyName: row.strategyName,
        strategyVersion: row.version,
      });
      const html = String(data?.htmlContent ?? "");
      if (!html) {
        setMessage("当前发布记录还没有可以下载的回测报告。");
        return;
      }
      downloadHtml(`${row.strategyName}-${row.version}.html`, html);
    } catch (error: any) {
      setMessage(`报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleCreate() {
    if (!strategyName || !strategyVersion || !symbol) {
      setMessage("请先选择策略名称、版本和交易品种。");
      return;
    }
    try {
      await createBacktest({ strategyName, strategyVersion, symbol, text, beginDate, endDate });
      setMessage("回测任务已提交，请稍后刷新下方列表。");
    } catch (error: any) {
      setMessage(`回测任务创建失败：${error?.message || "unknown error"}`);
    }
  }

  function closeModal() {
    setReportTitle("");
    setReportHtml("");
    setReportLoading(false);
  }

  return (
    <section className="section active">
      <div className="grid">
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
        <p className="desc">这里使用今天已经出现过的策略名称和版本发起回测，并且只从当前已订阅的交易品种里选择。</p>
        <div className="guide">{message}</div>
        <div className="form">
          <div className="field">
            <label>开始日期</label>
            <input type="date" value={beginDate} onChange={(e) => setBeginDate(e.target.value)} />
          </div>
          <div className="field">
            <label>结束日期</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="field">
            <label>K 线频率</label>
            <select value={text} onChange={(e) => setText(e.target.value)}>
              <option value="15m">15m</option>
              <option value="5m">5m</option>
              <option value="1h">1h</option>
            </select>
          </div>
          <div className="field">
            <label>交易品种</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} disabled={symbols.length <= 0}>
              {symbols.length > 0 ? (
                symbols.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))
              ) : (
                <option value="">暂无可用品种</option>
              )}
            </select>
          </div>
          <div className="field">
            <label>策略名称</label>
            <select value={strategyName} onChange={(e) => setStrategyName(e.target.value)} disabled={strategyOptions.length <= 0}>
              {strategyOptions.length > 0 ? (
                strategyOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))
              ) : (
                <option value="">今天还没有回测策略</option>
              )}
            </select>
          </div>
          <div className="field">
            <label>策略版本</label>
            <select value={strategyVersion} onChange={(e) => setStrategyVersion(e.target.value)} disabled={versionOptions.length <= 0}>
              {versionOptions.length > 0 ? (
                versionOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))
              ) : (
                <option value="">暂无版本</option>
              )}
            </select>
          </div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={handleCreate}>
            开始回测
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button type="button" className={`tab${tab === "tasks" ? " active" : ""}`} onClick={() => setTab("tasks")}>
            当天提交的回测任务
          </button>
          <button type="button" className={`tab${tab === "publish" ? " active" : ""}`} onClick={() => setTab("publish")}>
            当天发布实盘成功记录
          </button>
        </div>

        {tab === "tasks" ? (
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>提交时间</th>
                  <th>回测任务</th>
                  <th>策略名称</th>
                  <th>版本</th>
                  <th>品种</th>
                  <th>频率</th>
                  <th>状态</th>
                  <th>总盈亏</th>
                  <th>前向评分</th>
                  <th>结果数</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {tasks.length > 0 ? (
                  tasks.map((row) => (
                    <tr key={row.taskId}>
                      <td>{row.time || "-"}</td>
                      <td>{row.taskId}</td>
                      <td>{row.strategyName}</td>
                      <td>{row.strategyVersion}</td>
                      <td>{row.symbol}</td>
                      <td>{row.text}</td>
                      <td>
                        <span className={`tag ${statusClass(row.statusCode)}`}>{row.status}</span>
                        {row.statusDetail ? <div className="table-subtext">{row.statusDetail}</div> : null}
                      </td>
                      <td>{row.totalPnl}</td>
                      <td>{row.forwardScore}</td>
                      <td>{row.resultCount}</td>
                      <td className="report-actions-inline">
                        <button className="btn primary" onClick={() => openTaskReport(row.taskId)}>
                          查看
                        </button>
                        <button className="btn light" onClick={() => downloadTaskReport(row.taskId)}>
                          下载
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={11}>今天还没有回测任务。</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>发布时间</th>
                  <th>发布 ID</th>
                  <th>策略名称</th>
                  <th>版本</th>
                  <th>品种</th>
                  <th>频率</th>
                  <th>来源任务</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {records.length > 0 ? (
                  records.map((row) => (
                    <tr key={row.publishId}>
                      <td>{row.publishTime || "-"}</td>
                      <td>{row.publishId}</td>
                      <td>{row.strategyName}</td>
                      <td>{row.version}</td>
                      <td>{row.symbol}</td>
                      <td>{row.text}</td>
                      <td>{row.sourceTask}</td>
                      <td>
                        <span className={`tag ${statusClass(row.status)}`}>{row.status}</span>
                      </td>
                      <td className="report-actions-inline">
                        <button className="btn primary" onClick={() => openPublishReport(row)}>
                          查看
                        </button>
                        <button className="btn light" onClick={() => downloadPublishReport(row)}>
                          下载
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9}>今天还没有发布记录。</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <WorkbenchModal open={Boolean(reportTitle)} title={reportTitle} width="xlarge" onClose={closeModal}>
        {reportLoading ? (
          <div className="reason">报告加载中...</div>
        ) : reportHtml ? (
          <iframe title={reportTitle} srcDoc={reportHtml} className="report-frame" />
        ) : (
          <div className="reason">当前没有可展示的报告内容。</div>
        )}
      </WorkbenchModal>
    </section>
  );
}
