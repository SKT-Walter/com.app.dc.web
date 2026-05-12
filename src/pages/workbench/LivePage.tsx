import { liveRunning, liveSelections } from "../../lib/workbenchMockData";

export function WorkbenchLivePage() {
  return (
    <section className="section active">
      <div className="card">
        <h2>当前实盘选择</h2>
        <p className="desc">对接 INDSvr 的场景选择、策略选择和上线/下线主控接口。</p>
        <div className="live-list">
          {liveSelections.map((row) => (
            <article key={`${row.symbol}-${row.text}`} className="live-item">
              <div className="live-head">
                <div>
                  <div className="live-title">{row.symbol}</div>
                  <div className="live-sub">{row.text} / {row.scene}</div>
                </div>
                <div className="strategy-row-actions">
                  <button className="btn light">查看 Scene Prompt</button>
                  <button className="btn light">查看 Selection Prompt</button>
                  <button className="btn success">上线</button>
                  <button className="btn danger">下线</button>
                </div>
              </div>
              <div className="live-grid">
                <div className="live-block">
                  <h4>Scene</h4>
                  <div className="kv"><span>结果</span><b>{row.scene}</b></div>
                  <div className="kv"><span>风险</span><b>{row.risk}</b></div>
                </div>
                <div className="live-block">
                  <h4>Selection</h4>
                  <div className="kv"><span>策略</span><b>{row.strategy}</b></div>
                  <div className="kv"><span>动作</span><b>{row.action}</b></div>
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
        <p className="desc">对接 QuantSvr 当前运行策略列表接口。</p>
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
                <th>今日PnL</th>
              </tr>
            </thead>
            <tbody>
              {liveRunning.map((row) => (
                <tr key={row.quantId}>
                  <td>{row.quantId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.strategyVersion}</td>
                  <td>{row.symbol}</td>
                  <td>{row.text}</td>
                  <td>{row.scene}</td>
                  <td><span className={`tag ${row.runtimeStatus === "RUNNING" ? "green" : "orange"}`}>{row.runtimeStatus}</span></td>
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
    </section>
  );
}
