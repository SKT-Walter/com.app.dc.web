import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import {
  fetchQuantDailyReview,
  fetchQuantDailyReviewList,
  fetchQuantDailyReviewQuantIds,
  fetchReviewRuntime,
  fetchReviewYesterday,
} from "../../lib/workbenchApi";

type QuantReviewRow = {
  tradeDate: string;
  quantId: string;
  strategySummary: string;
  generatedAt: string;
  realizedPnl: string;
  tradeCount: string;
  htmlContent: string;
};

type ReportCard = {
  title: string;
  desc: string;
  values: string[];
};

function recentDates(days: number) {
  const items: string[] = [];
  for (let i = 0; i < days; i += 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    items.push(date.toISOString().slice(0, 10));
  }
  return items;
}

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function parseJsonContent(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readHtmlPayload(data: any): { html: string; path: string } {
  return {
    html: String(data?.htmlContent ?? data?.report?.htmlContent ?? ""),
    path: String(data?.htmlPath ?? data?.report?.htmlPath ?? ""),
  };
}

export function WorkbenchReviewPage() {
  const [dailyRows, setDailyRows] = useState<QuantReviewRow[]>([]);
  const [cards, setCards] = useState<ReportCard[]>([
    {
      title: "最近 10 天日末复盘报告",
      desc: "统一展示 QuantSvr 生成的真实日末复盘 HTML 报告。",
      values: [],
    },
    {
      title: "前一日系统运行报告",
      desc: "统一通过 BatchSvr 查看昨日系统运行 HTML 报告。",
      values: [],
    },
    {
      title: "当前系统运行报告",
      desc: "统一通过 BatchSvr 查看当前系统运行 HTML 报告。",
      values: [],
    },
  ]);
  const [message, setMessage] = useState(
    "复盘页优先展示 QuantSvr 日末复盘，并统一通过弹窗查看 HTML 报告。",
  );
  const [viewerTitle, setViewerTitle] = useState("");
  const [viewerHtml, setViewerHtml] = useState("");
  const [viewerLoading, setViewerLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadDailyRows() {
      try {
        try {
          const aggregated = await fetchQuantDailyReviewList({ days: 10, limit: 200 });
          const items = Array.isArray(aggregated?.items) ? aggregated.items : [];
          const rows: QuantReviewRow[] = items.map((item: any) => ({
            tradeDate: String(item.tradeDate ?? "-"),
            quantId: String(item.quantId ?? "-"),
            strategySummary: String(item.strategySummary ?? "- / -"),
            generatedAt: String(item.generatedAt ?? "-"),
            realizedPnl: String(item.realizedPnl ?? "-"),
            tradeCount: String(item.tradeCount ?? "-"),
            htmlContent: String(item.htmlContent ?? ""),
          }));
          if (!cancelled) {
            setDailyRows(rows);
            setCards([
              {
                title: "最近 10 天日末复盘报告",
                desc: "统一展示 QuantSvr 生成的真实日末复盘 HTML 报告。",
                values: [
                  `报告数量：${rows.length}`,
                  rows[0]?.generatedAt ? `最近生成：${rows[0].generatedAt}` : "最近生成：-",
                ],
              },
              {
                title: "前一日系统运行报告",
                desc: "统一通过 BatchSvr 查看昨日系统运行 HTML 报告。",
                values: [new Date(Date.now() - 86400000).toISOString().slice(0, 10)],
              },
              {
                title: "当前系统运行报告",
                desc: "统一通过 BatchSvr 查看当前系统运行 HTML 报告。",
                values: ["runtime"],
              },
            ]);
          }
          return;
        } catch {
          // fallback when aggregated method is not yet deployed
        }

        const quantData = await fetchQuantDailyReviewQuantIds({ limit: 20 });
        const quantIds = Array.isArray(quantData?.items)
          ? quantData.items.map((item: any) => String(item.quantId ?? item ?? "")).filter(Boolean)
          : [];
        const dates = recentDates(10);
        const rows: QuantReviewRow[] = [];

        for (const tradeDate of dates) {
          const results = await Promise.all(
            quantIds.map(async (quantId: string) => {
              try {
                const data = await fetchQuantDailyReview({ quantId, tradeDate });
                if (!data?.htmlExists || !data?.htmlContent) {
                  return null;
                }
                const parsed = parseJsonContent(String(data?.jsonContent ?? ""));
                const firstStrategy = Array.isArray(parsed?.strategies) ? parsed.strategies[0] : null;
                return {
                  tradeDate,
                  quantId,
                  strategySummary: firstStrategy
                    ? `${String(firstStrategy.strategyName ?? "-")} / ${String(firstStrategy.text ?? "-")}`
                    : "- / -",
                  generatedAt: String(parsed?.generatedAt ?? data?.generatedAt ?? "-"),
                  realizedPnl: String(parsed?.overview?.realizedPnl ?? "-"),
                  tradeCount: String(parsed?.overview?.tradeCount ?? "-"),
                  htmlContent: String(data.htmlContent),
                } satisfies QuantReviewRow;
              } catch {
                return null;
              }
            }),
          );
          for (const row of results) {
            if (row) {
              rows.push(row);
            }
          }
        }

        rows.sort((a, b) => `${b.tradeDate} ${b.generatedAt}`.localeCompare(`${a.tradeDate} ${a.generatedAt}`));

        if (!cancelled) {
          setDailyRows(rows);
          setCards([
            {
              title: "最近 10 天日末复盘报告",
              desc: "展示 QuantSvr 生成的真实复盘 HTML 报告，可直接查看和下载。",
              values: [
                `QuantId 数量：${quantIds.length}`,
                `报告数量：${rows.length}`,
                rows[0]?.generatedAt ? `最近报告：${rows[0].generatedAt}` : "最近报告：-",
              ],
            },
            {
              title: "前一日系统运行报告",
              desc: "展示昨日系统运行报告 HTML 页面。",
              values: [new Date(Date.now() - 86400000).toISOString().slice(0, 10)],
            },
            {
              title: "当前系统运行报告",
              desc: "展示当前系统运行报告 HTML 页面。",
              values: ["runtime"],
            },
          ]);
        }
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`日末复盘获取失败：${error?.message || "unknown error"}`);
        }
      }
    }

    loadDailyRows();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => {
    const pnlTotal = dailyRows.reduce((sum, row) => sum + Number(row.realizedPnl || 0), 0);
    const tradeTotal = dailyRows.reduce((sum, row) => sum + Number(row.tradeCount || 0), 0);
    return {
      reportCount: dailyRows.length,
      pnlTotal: pnlTotal.toFixed(2),
      tradeTotal: String(tradeTotal),
    };
  }, [dailyRows]);

  function openHtml(title: string, html: string) {
    setViewerTitle(title);
    setViewerHtml("");
    setViewerLoading(true);
    window.setTimeout(() => {
      setViewerHtml(html);
      setViewerLoading(false);
    }, 120);
  }

  async function openYesterday() {
    const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    setViewerTitle(`前一日系统运行报告 - ${date}`);
    setViewerHtml("");
    setViewerLoading(true);
    try {
      const data = await fetchReviewYesterday({ date });
      const payload = readHtmlPayload(data);
      setViewerHtml(payload.html);
      if (!payload.html) {
        setMessage("前一日系统运行报告没有可展示的 HTML 内容。");
      }
    } catch (error: any) {
      setMessage(`前一日系统运行报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setViewerLoading(false);
    }
  }

  async function downloadYesterday() {
    try {
      const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const data = await fetchReviewYesterday({ date });
      const payload = readHtmlPayload(data);
      if (!payload.html) {
        setMessage("前一日系统运行报告没有可下载的 HTML 内容。");
        return;
      }
      downloadHtml(`system-yesterday-${date}.html`, payload.html);
    } catch (error: any) {
      setMessage(`前一日系统运行报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function openRuntime() {
    setViewerTitle("当前系统运行报告");
    setViewerHtml("");
    setViewerLoading(true);
    try {
      const data = await fetchReviewRuntime({});
      const payload = readHtmlPayload(data);
      setViewerHtml(payload.html);
      if (!payload.html) {
        setMessage("当前系统运行报告没有可展示的 HTML 内容。");
      }
    } catch (error: any) {
      setMessage(`当前系统运行报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setViewerLoading(false);
    }
  }

  async function downloadRuntime() {
    try {
      const data = await fetchReviewRuntime({});
      const payload = readHtmlPayload(data);
      if (!payload.html) {
        setMessage("当前系统运行报告没有可下载的 HTML 内容。");
        return;
      }
      downloadHtml("system-runtime-report.html", payload.html);
    } catch (error: any) {
      setMessage(`当前系统运行报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  function closeModal() {
    setViewerTitle("");
    setViewerHtml("");
    setViewerLoading(false);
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
              {index === 0 ? (
                <>
                  <button
                    className="btn primary"
                    onClick={() =>
                      dailyRows[0]
                        ? openHtml(`日末复盘报告 - ${dailyRows[0].tradeDate} / ${dailyRows[0].quantId}`, dailyRows[0].htmlContent)
                        : undefined
                    }
                  >
                    查看
                  </button>
                  <button
                    className="btn light"
                    onClick={() =>
                      dailyRows[0]
                        ? downloadHtml(`quant-review-${dailyRows[0].tradeDate}-${dailyRows[0].quantId}.html`, dailyRows[0].htmlContent)
                        : undefined
                    }
                  >
                    下载
                  </button>
                </>
              ) : index === 1 ? (
                <>
                  <button className="btn primary" onClick={openYesterday}>
                    查看
                  </button>
                  <button className="btn light" onClick={downloadYesterday}>
                    下载
                  </button>
                </>
              ) : (
                <>
                  <button className="btn primary" onClick={openRuntime}>
                    查看
                  </button>
                  <button className="btn light" onClick={downloadRuntime}>
                    下载
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="grid review-summary-grid">
        <div className="metric">
          <div className="label">最近 10 天复盘数</div>
          <div className="num">{summary.reportCount}</div>
          <div className="hint">按 QuantId 与交易日统计</div>
        </div>
        <div className="metric">
          <div className="label">已实现盈亏合计</div>
          <div className="num">{summary.pnlTotal}</div>
          <div className="hint">来自 QuantSvr 复盘 JSON 汇总</div>
        </div>
        <div className="metric">
          <div className="label">成交笔数合计</div>
          <div className="num">{summary.tradeTotal}</div>
          <div className="hint">最近 10 天复盘记录汇总</div>
        </div>
      </div>

      <div className="card">
        <h2>最近 10 天日末复盘报告</h2>
        <p className="desc">{message}</p>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>QuantId</th>
                <th>策略 / 周期</th>
                <th>日报时间</th>
                <th>已实现盈亏</th>
                <th>成交笔数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {dailyRows.length > 0 ? (
                dailyRows.map((row) => (
                  <tr key={`${row.tradeDate}-${row.quantId}-${row.generatedAt}`}>
                    <td>{row.tradeDate}</td>
                    <td className="mono">{row.quantId}</td>
                    <td>{row.strategySummary}</td>
                    <td>{row.generatedAt}</td>
                    <td>{row.realizedPnl}</td>
                    <td>{row.tradeCount}</td>
                    <td className="report-actions-inline">
                      <button
                        className="btn primary"
                        onClick={() => openHtml(`日末复盘报告 - ${row.tradeDate} / ${row.quantId}`, row.htmlContent)}
                      >
                        查看
                      </button>
                      <button
                        className="btn light"
                        onClick={() => downloadHtml(`quant-review-${row.tradeDate}-${row.quantId}.html`, row.htmlContent)}
                      >
                        下载
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>最近 10 天暂无可展示的 QuantSvr 复盘 HTML 报告</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WorkbenchModal open={Boolean(viewerTitle)} title={viewerTitle} width="xlarge" onClose={closeModal}>
        {viewerLoading ? (
          <div className="reason">报告加载中...</div>
        ) : viewerHtml ? (
          <iframe title={viewerTitle} className="report-frame" srcDoc={viewerHtml} />
        ) : (
          <div className="reason">当前没有可展示的 HTML 内容。</div>
        )}
      </WorkbenchModal>
    </section>
  );
}
