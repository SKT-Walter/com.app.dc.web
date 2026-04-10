export function DashboardPage() {
  return (
    <section className="panel">
      <h2>策略驾驶舱</h2>
      <p className="lead">查看场景分布、任务状态和策略运行健康度。</p>
      <div className="kpi-grid">
        <article className="kpi-card">
          <h3>场景覆盖率</h3>
          <strong>92%</strong>
        </article>
        <article className="kpi-card">
          <h3>24h 信号量</h3>
          <strong>183</strong>
        </article>
        <article className="kpi-card">
          <h3>回测任务</h3>
          <strong>RUNNING 2</strong>
        </article>
        <article className="kpi-card">
          <h3>复盘日期</h3>
          <strong>2026-04-10</strong>
        </article>
      </div>
    </section>
  );
}