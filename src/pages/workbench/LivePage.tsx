import { useEffect, useState } from "react";
import { fetchLiveSelectionDetail, fetchLiveSelectionList, fetchRunningStrategyList, offlineLiveStrategy, onlineLiveStrategy } from "../../lib/workbenchApi";
import { liveRunning, liveSelections } from "../../lib/workbenchMockData";

export function WorkbenchLivePage() {
  const [selections, setSelections] = useState<any[]>(liveSelections as any[]);
  const [running, setRunning] = useState<any[]>(liveRunning as any[]);
  const [message, setMessage] = useState("实盘运行页优先对接真实工作台 method，失败时保留 mock。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");

  useEffect(() => {
    fetchLiveSelectionList({ text: "15m", limit: 20 })
      .then((data) => {
        if (!Array.isArray(data?.items) || data.items.length <= 0) {
          return;
        }
        setSelections(
          data.items.map((item: any) => ({
            symbol: item.symbol || "",
            text: item.text || "",
            scene: item.sceneAnalysis?.scene || "",
            risk: item.sceneAnalysis?.riskLevel || item.sceneAnalysis?.risk || "",
            strategy: [item.selection?.strategyName, item.selection?.strategyVersion].filter(Boolean).join(" "),
            action: item.selection?.decision || "",
            reason: item.selection?.reason || item.sceneAnalysis?.reason || "",
          })),
        );
        setMessage("已切换到真实实盘选择列表。");
      })
      .catch(() => undefined);

    fetchRunningStrategyList({ limit: 50 })
      .then((data) => {
        if (!Array.isArray(data?.items) || data.items.length <= 0) {
          return;
        }
        setRunning(
          data.items.map((item: any) => ({
            quantId: item.quantId || "",
            strategyName: item.algo || item.strategyName || "",
            strategyVersion: item.strategyVersion || "",
            symbol: item.symbols || "",
            text: item.text || "",
            scene: item.scene || "",
            runtimeStatus: item.strategyStatus || "",
            todaySignalCount: item.todaySignalCount ?? 0,
            todayOrderCount: item.todayOrderCount ?? 0,
            todayTradeCount: item.todayTradeCount ?? 0,
            todayPnl: item.todayPnl ?? 0,
          })),
        );
      })
      .catch(() => undefined);
  }, []);

  async function openSelectionDetail(symbol: string, text: string) {
    try {
      const data = await fetchLiveSelectionDetail({ symbol, text });
      setDetailTitle(`Selection Detail - ${symbol} ${text}`);
      setDetailContent(JSON.stringify(data, null, 2));
    } catch {
      setDetailTitle(`Selection Detail - ${symbol} ${text}`);
      setDetailContent("暂时拿不到真实选择详情。");
    }
  }

  async function handleOnline(row: any) {
    try {
      await onlineLiveStrategy({
        strategyName: (row.strategy || "").split(" ")[0] || row.strategyName || "",
        strategyVersion: (row.strategy || "").split(" ")[1] || row.strategyVersion || "",
        symbol: row.symbol,
        text: row.text,
      });
      setMessage(`已提交上线请求：${row.symbol} ${row.text}`);
    } catch (error: any) {
      setMessage(`上线接口暂不可用。${error?.message ? ` ${error.message}` : ""}`);
    }
  }

  async function handleOffline(row: any) {
    try {
      await offlineLiveStrategy({
        strategyName: (row.strategy || "").split(" ")[0] || row.strategyName || "",
        strategyVersion: (row.strategy || "").split(" ")[1] || row.strategyVersion || "",
        symbol: row.symbol,
        text: row.text,
      });
      setMessage(`已提交下线请求：${row.symbol} ${row.text}`);
    } catch (error: any) {
      setMessage(`下线接口暂不可用。${error?.message ? ` ${error.message}` : ""}`);
    }
  }

  return (
    <section className="section active">
      <div className="card">
        <h2>当前实盘选择</h2>
        <p className="desc">这里对接 INDSvr 的场景选择、策略选择和上线/下线主控方法。</p>
        <div className="guide">{message}</div>
        <div className="live-list">
          {selections.map((row) => (
            <article key={`${row.symbol}-${row.text}`} className="live-item">
              <div className="live-head">
                <div>
                  <div className="live-title">{row.symbol}</div>
                  <div className="live-sub">
                    {row.text} / {row.scene}
                  </div>
                </div>
                <div className="strategy-row-actions">
                  <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text)}>
                    查看详情
                  </button>
                  <button className="btn success" onClick={() => handleOnline(row)}>
                    上线
                  </button>
                  <button className="btn danger" onClick={() => handleOffline(row)}>
                    下线
                  </button>
                </div>
              </div>
              <div className="live-grid">
                <div className="live-block">
                  <h4>Scene</h4>
                  <div className="kv">
                    <span>结果</span>
                    <b>{row.scene}</b>
                  </div>
                  <div className="kv">
                    <span>风险</span>
                    <b>{row.risk}</b>
                  </div>
                </div>
                <div className="live-block">
                  <h4>Selection</h4>
                  <div className="kv">
                    <span>策略</span>
                    <b>{row.strategy}</b>
                  </div>
                  <div className="kv">
                    <span>动作</span>
                    <b>{row.action}</b>
                  </div>
                </div>
                <div className="live-block">
                  <h4>原因</h4>
                  <div className="reason">{row.reason}</div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>当前运行实盘策略</h2>
        <p className="desc">这里对接 QuantSvr 的运行策略列表方法。</p>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>quantId</th>
                <th>策略</th>
                <th>版本</th>
                <th>品种</th>
                <th>频率</th>
                <th>场景</th>
                <th>运行态</th>
                <th>今日信号</th>
                <th>今日订单</th>
                <th>今日成交</th>
                <th>今日 PnL</th>
              </tr>
            </thead>
            <tbody>
              {running.map((row) => (
                <tr key={row.quantId}>
                  <td>{row.quantId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.strategyVersion}</td>
                  <td>{row.symbol}</td>
                  <td>{row.text}</td>
                  <td>{row.scene}</td>
                  <td>
                    <span className={`tag ${row.runtimeStatus === "RUNNING" || row.runtimeStatus === "Start" ? "green" : "orange"}`}>{row.runtimeStatus}</span>
                  </td>
                  <td>{row.todaySignalCount}</td>
                  <td>{row.todayOrderCount}</td>
                  <td>{row.todayTradeCount}</td>
                  <td>{row.todayPnl}</td>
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
