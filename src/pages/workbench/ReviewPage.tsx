import { reviewCards } from "../../lib/workbenchMockData";

export function WorkbenchReviewPage() {
  return (
    <section className="section active">
      <div className="report-grid">
        {reviewCards.map((card) => (
          <article key={card.title} className="report-card">
            <h3>{card.title}</h3>
            <p>{card.desc}</p>
            <div className="quick">
              {card.values.map((value) => (
                <span key={value} className="tag blue">{value}</span>
              ))}
            </div>
            <div className="actions">
              <button className="btn primary">查看</button>
              <button className="btn light">下载</button>
            </div>
          </article>
        ))}
      </div>

      <div className="card">
        <h2>复盘报告能力说明</h2>
        <p className="desc">该页后续对接 BatchSvr WorkbenchService，支持最近 10 天日末复盘、前一日系统报告、当前系统运行报告。</p>
        <div className="llm-note">
          <strong>当前阶段：</strong> 前端先按 v20 页面完成结构与视觉；后端接口与单元测试完成后，再切换到真实 `dc.batch.workbench.review.*` 方法。
        </div>
      </div>
    </section>
  );
}
