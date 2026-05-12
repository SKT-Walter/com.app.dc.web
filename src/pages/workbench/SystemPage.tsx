import { errorLogs, moduleStatus, systemMetrics } from "../../lib/workbenchMockData";

export function WorkbenchSystemPage() {
  return (
    <section className="section active">
      <div className="grid">
        {systemMetrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>模块运行情况</h2>
        <p className="desc">系统聚合统一放 BatchSvr，页面后续对接 `dc.batch.workbench.system.overview.query`。</p>
        <div className="three">
          {moduleStatus.map((row) => (
            <div key={row.service} className="box">
              <div className="kv"><span>服务</span><b>{row.service}</b></div>
              <div className="kv"><span>状态</span><b>{row.status}</b></div>
              <div className="reason">{row.detail}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>错误日志</h2>
        <p className="desc">后续由 BatchSvr 定时扫描当天日志，写入 data 目录，再通过 `system.error.*` 接口查询。</p>
        <div className="log">
          <div className="log-row head">
            <div>时间</div>
            <div>级别</div>
            <div>服务</div>
            <div>摘要</div>
            <div>文件</div>
          </div>
          {errorLogs.map((row) => (
            <div key={`${row.time}-${row.service}`} className="log-row">
              <div>{row.time}</div>
              <div><span className={`tag ${row.level === "ERROR" ? "red" : "orange"}`}>{row.level}</span></div>
              <div>{row.service}</div>
              <div>{row.summary}</div>
              <div className="mono">{row.file}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
