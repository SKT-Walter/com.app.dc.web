import { backtestMetrics, backtestTasks, publishRecords } from "../../lib/workbenchMockData";

export function WorkbenchBacktestPage() {
  return (
    <section className="section active">
      <div className="grid">
        {backtestMetrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>回测条件</h2>
        <p className="desc">这里先实现 v20 的操作壳。后续切换到 `dc.sim.workbench.backtest.*` 方法。</p>
        <div className="form">
          <div className="field">
            <label>K 线开始日期</label>
            <input type="date" defaultValue="2026-04-01" />
          </div>
          <div className="field">
            <label>K 线结束日期</label>
            <input type="date" defaultValue="2026-05-11" />
          </div>
          <div className="field">
            <label>K 线频率</label>
            <select defaultValue="15m">
              <option>15m</option>
              <option>5m</option>
              <option>1h</option>
            </select>
          </div>
          <div className="field">
            <label>交易品种</label>
            <select defaultValue="BTCUSDT">
              <option>BTCUSDT</option>
              <option>ETHUSDT</option>
            </select>
          </div>
          <div className="field wide">
            <label>具体策略（今日回测任务，最新优先）</label>
            <select defaultValue="BT-001">
              <option>10:25 | ema_pullback_v1 | BT-001 | BTCUSDT 15m</option>
              <option>10:19 | range_box_v2 | BT-002 | ETHUSDT 15m</option>
            </select>
          </div>
        </div>
        <div className="actions">
          <button className="btn primary">开始回测</button>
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
                <th>收益率</th>
                <th>最大回撤</th>
                <th>胜率</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {backtestTasks.map((row) => (
                <tr key={row.taskId}>
                  <td>{row.time}</td>
                  <td>{row.taskId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.symbol}</td>
                  <td>{row.text}</td>
                  <td><span className="tag green">{row.status}</span></td>
                  <td>{row.returnPct}</td>
                  <td>{row.drawdown}</td>
                  <td>{row.winRate}</td>
                  <td>
                    <button className="btn primary">查看报告</button>{" "}
                    <button className="btn light">下载报告</button>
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
                <th>发布ID</th>
                <th>策略</th>
                <th>版本</th>
                <th>品种</th>
                <th>频率</th>
                <th>操作人</th>
              </tr>
            </thead>
            <tbody>
              {publishRecords.map((row) => (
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
    </section>
  );
}
