import { useEffect, useState } from "react";
import { fetchReviewDailyDetail, fetchReviewDailyList, fetchReviewRuntime, fetchReviewYesterday } from "../../lib/workbenchApi";
import { reviewCards } from "../../lib/workbenchMockData";

export function WorkbenchReviewPage() {
  const [cards, setCards] = useState(reviewCards);
  const [message, setMessage] = useState("复盘页优先对接 BatchSvr 工作台接口。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");

  useEffect(() => {
    fetchReviewDailyList({ days: 10, limit: 100 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length > 0) {
          setCards((prev) => {
            const next = [...prev];
            next[0] = {
              ...next[0],
              values: items.slice(0, 3).map((item: any) => item.date || item.tradeDate || item.quantId || "-"),
            };
            return next;
          });
          setMessage("已切换到真实复盘列表接口。");
        }
      })
      .catch(() => undefined);
  }, []);

  async function openCard(index: number) {
    try {
      if (index === 0) {
        const data = await fetchReviewDailyDetail({ date: "2026-05-12", quantId: "Q-BTC-001" });
        setDetailTitle("日末复盘详情");
        setDetailContent(JSON.stringify(data, null, 2));
        return;
      }
      if (index === 1) {
        const data = await fetchReviewYesterday({ date: "2026-05-12" });
        setDetailTitle("前一日系统运行报告");
        setDetailContent(JSON.stringify(data, null, 2));
        return;
      }
      const data = await fetchReviewRuntime({});
      setDetailTitle("当前系统运行报告");
      setDetailContent(JSON.stringify(data, null, 2));
    } catch {
      setDetailTitle(cards[index]?.title || "复盘详情");
      setDetailContent("暂时拿不到真实报告内容，当前保留前端展示骨架。");
    }
  }

  return (
    <section className="section active">
      <div className="report-grid">
        {cards.map((card, index) => (
          <article key={card.title} className="report-card">
            <h3>{card.title}</h3>
            <p>{card.desc}</p>
            <div className="quick">
              {card.values.map((value) => (
                <span key={value} className="tag blue">
                  {value}
                </span>
              ))}
            </div>
            <div className="actions">
              <button className="btn primary" onClick={() => openCard(index)}>
                查看
              </button>
              <button className="btn light" onClick={() => openCard(index)}>
                下载
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="card">
        <h2>复盘报告说明</h2>
        <p className="desc">{message}</p>
        <div className="llm-note">
          <strong>当前阶段：</strong> 页面先稳定到 v20 风格，后端工作台接口发布后，再把查看/下载动作切到真实结果文件。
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
