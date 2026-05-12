import { useEffect, useMemo, useState } from "react";
import { createBacktest, fetchBacktestDetail, fetchBacktestList, fetchBacktestReport, fetchPublishRecordList } from "../../lib/workbenchApi";
import { backtestTasks, publishRecords } from "../../lib/workbenchMockData";

const today = new Date().toISOString().slice(0, 10);

export function WorkbenchBacktestPage() {
  const [tasks, setTasks] = useState<any[]>(backtestTasks as any[]);
  const [records, setRecords] = useState<any[]>(publishRecords as any[]);
  const [message, setMessage] = useState("回测页优先对接 SIMSvr 工作台方法，失败时回落到 mock。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [beginDate, setBeginDate] = useState("2026-04-01");
  const [endDate, setEndDate] = useState("2026-05-11");
  const [text, setText] = useState("15m");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [strategyName, setStrategyName] = useState("ema_pullback_v1");
  const [strategyVersion, setStrategyVersion] = useState("v1");

  useEffect(() => {
    fetchBacktestList({ date: today, limit: 50 })
      .then((data) => {
        if (!Array.isArray(data?.items) || data.items.length <= 0) {
          return;
        }
        setTasks(
          data.items.map((item: any) => ({
            time: item.createTime || "",
            taskId: item.backtestTaskId || item.taskId || "",
            strategyName: item.strategyName || "",
            symbol: item.payloadSummary?.symbol || item.payloadSummary?.symbols || "",
            text: item.payloadSummary?.text || "",
            status: item.status || "",
            returnPct: item.summary?.totalPnl ?? "-",
            drawdown: item.summary?.forwardScore ?? "-",
            winRate: item.summary?.resultCount ?? "-",
          })),
        );
        setMessage("已切换到真实回测任务列表。");
      })
      .catch(() => undefined);

    fetchPublishRecordList({ date: today, limit: 50 })
      .then((data) => {
        if (!Array.isArray(data?.items) || data.items.length <= 0) {
          return;
        }
        setRecords(
          data.items.map((item: any) => ({
            publishTime: item.eventTime || "",
            publishId: item.id || "",
            strategyName: item.strategyName || "",
            version: item.toVersion || "",
            symbol: item.summary?.symbol || "-",
            text: item.summary?.text || "-",
            operator: item.source || "",
          })),
        );
      })
      .catch(() => undefined);
  }, []);

  const metrics = useMemo(() => {
    const total = tasks.length;
    const success = tasks.filter((item) => String(item.status).toUpperCase().includes("SUCCESS") || item.status === "成功").length;
    const running = tasks.filter((item) => String(item.status).toUpperCase().includes("RUN") || item.status === "RUNNING").length;
    return [
      { label: "今日回测任务", value: String(total), hint: "以最新任务为准" },
      { label: "回测成功", value: String(success), hint: "可查看报告" },
      { label: "已发布记录", value: String(records.length), hint: "工作台发布记录" },
      { label: "运行中", value: String(running), hint: "等待完成" },
    ];
  }, [records.length, tasks]);

  async function openBacktestDetail(taskId: string) {
    try {
      const data = await fetchBacktestDetail({ backtestTaskId: taskId });
      setDetailTitle(`Backtest Detail - ${taskId}`);
      setDetailContent(JSON.stringify(data, null, 2));
    } catch {
      setDetailTitle(`Backtest Detail - ${taskId}`);
      setDetailContent("暂时拿不到真实回测详情。");
    }
  }

  async function openBacktestReport(taskId: string) {
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      setDetailTitle(`Backtest Report - ${taskId}`);
      setDetailContent(JSON.stringify(data, null, 2));
    } catch {
      setDetailTitle(`Backtest Report - ${taskId}`);
      setDetailContent("暂时拿不到真实回测报告路径。");
    }
  }

  async function handleCreate() {
    try {
      await createBacktest({ strategyName, strategyVersion, symbol, text, beginDate, endDate });
      setMessage("回测任务已提交，稍后可以在列表里刷新查看。");
    } catch (error: any) {
      setMessage(`真实回测创建接口暂不可用，页面先保留联调壳。${error?.message ? ` ${error.message}` : ""}`);
    }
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
        <p className="desc">这里对接 `dc.sim.workbench.backtest.create`，当前失败时继续保留页面联调能力。</p>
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
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="BTCUSDT">BTCUSDT</option>
              <option value="ETHUSDT">ETHUSDT</option>
              <option value="SOLUSDT">SOLUSDT</option>
            </select>
          </div>
          <div className="field">
            <label>策略名称</label>
            <input value={strategyName} onChange={(e) => setStrategyName(e.target.value)} />
          </div>
          <div className="field">
            <label>策略版本</label>
            <input value={strategyVersion} onChange={(e) => setStrategyVersion(e.target.value)} />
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
          <div className="tab active">当天提交的回测任务</div>
          <div className="tab">当天发布实盘成功记录</div>
        </div>

        <div className="table">
          <table>
            <thead>
              <tr>
                <th>提交时间</th>
                <th>回测任务</th>
                <th>策略</th>
                <th>品种</th>
                <th>频率</th>
                <th>状态</th>
                <th>总 PnL</th>
                <th>前向分</th>
                <th>结果数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((row) => (
                <tr key={row.taskId}>
                  <td>{row.time}</td>
                  <td>{row.taskId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.symbol}</td>
                  <td>{row.text}</td>
                  <td>
                    <span className="tag green">{row.status}</span>
                  </td>
                  <td>{String(row.returnPct)}</td>
                  <td>{String(row.drawdown)}</td>
                  <td>{String(row.winRate)}</td>
                  <td>
                    <button className="btn primary" onClick={() => openBacktestDetail(row.taskId)}>
                      详情
                    </button>{" "}
                    <button className="btn light" onClick={() => openBacktestReport(row.taskId)}>
                      报告
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="table" style={{ marginTop: 16 }}>
          <table>
            <thead>
              <tr>
                <th>发布时间</th>
                <th>发布 ID</th>
                <th>策略</th>
                <th>版本</th>
                <th>品种</th>
                <th>频率</th>
                <th>来源</th>
              </tr>
            </thead>
            <tbody>
              {records.map((row) => (
                <tr key={row.publishId}>
                  <td>{row.publishTime}</td>
                  <td>{row.publishId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.version}</td>
                  <td>{row.symbol}</td>
                  <td>{row.text}</td>
                  <td>{row.operator}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {detailTitle && (
        <div className="card">
          <h2>{detailTitle}</h2>
          <pre className="reason" style={{ whiteSpace: "pre-wrap" }}>
            {detailContent}
          </pre>
          <div className="actions">
            <button
              className="btn light"
              onClick={() => {
                setDetailTitle("");
                setDetailContent("");
              }}
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
