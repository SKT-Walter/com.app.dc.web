import { generateMetrics, generationTasks } from "../../lib/workbenchMockData";

export function WorkbenchGeneratePage() {
  return (
    <section className="section active">
      <div className="grid">
        {generateMetrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>策略生成并回测</h2>
        <p className="desc">先按 v20 完成页面壳，后续切换到 INDSvr WorkbenchService 真实接口。</p>
        <div className="guide">当前阶段使用 mock 数据展示页面结构。后端接口和单元测试完成后，再切换到真实 GW method。</div>
        <div className="form">
          <div className="field">
            <label>策略名称</label>
            <input defaultValue="ema_pullback_v1" />
          </div>
          <div className="field">
            <label>策略场景</label>
            <select defaultValue="trend">
              <option value="trend">趋势 trend</option>
              <option value="range">震荡 range</option>
              <option value="channel">通道 channel</option>
            </select>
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
              <option>SOLUSDT</option>
            </select>
          </div>
          <div className="field wide">
            <label>策略逻辑描述</label>
            <textarea defaultValue="EMA20 大于 EMA60 时只做多，价格回踩 EMA20 后重新收阳，产生开多信号；EMA20 小于 EMA60 时只做空。" />
          </div>
        </div>
        <div className="actions">
          <button className="btn success">策略生成并回测</button>
          <button className="btn light">清空</button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <div className="tab active">当天提交的生成任务</div>
        </div>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>提交时间</th>
                <th>任务ID</th>
                <th>策略名称</th>
                <th>场景</th>
                <th>频率</th>
                <th>品种</th>
                <th>大模型</th>
                <th>耗时</th>
                <th>Token</th>
                <th>状态</th>
                <th>回测任务</th>
                <th>Prompt/响应</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {generationTasks.map((row) => (
                <tr key={row.taskId}>
                  <td>{row.submitTime}</td>
                  <td>{row.taskId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.scene}</td>
                  <td>{row.text}</td>
                  <td>{row.symbol}</td>
                  <td>
                    <span className={`tag ${row.status === "成功" ? "green" : "red"}`}>{row.provider}</span>
                  </td>
                  <td>{row.duration}</td>
                  <td>{row.tokens}</td>
                  <td>
                    <span className={`tag ${row.status === "成功" ? "green" : "red"}`}>{row.status}</span>
                  </td>
                  <td>{row.backtestTaskId}</td>
                  <td>
                    <button className="btn light">查看 Prompt</button>{" "}
                    <button className="btn light">查看响应</button>
                  </td>
                  <td>
                    <button className="btn primary">查看回测结果</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
