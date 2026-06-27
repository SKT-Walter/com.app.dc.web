import { useEffect, useMemo, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useDocumentVisible } from "../../lib/useDocumentVisible";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  fetchQuantDailyReview,
  fetchQuantDailyReviewList,
  fetchReviewRuntime,
  fetchReviewYesterday,
} from "../../lib/workbenchApi";

type QuantReviewRow = {
  tradeDate: string;
  quantId: string;
  strategySummary: string;
  generatedAt: string;
  realizedPnl: string;
  fee: string;
  floatingPnl: string;
  tradeCount: string;
  htmlExists: boolean;
};

type ReportCard = {
  title: string;
  desc: string;
  values: string[];
};

const REVIEW_POLL_INTERVAL_MS = 15000;

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function readHtmlPayload(data: any): { html: string; path: string } {
  return {
    html: String(data?.htmlContent ?? data?.report?.htmlContent ?? ""),
    path: String(data?.htmlPath ?? data?.report?.htmlPath ?? ""),
  };
}

export function WorkbenchReviewPage() {
  const documentVisible = useDocumentVisible();
  const reviewColumns = useResizableColumns([112, 156, 300, 168, 108, 108, 108, 96, 132], 88);
  const [dailyRows, setDailyRows] = useState<QuantReviewRow[]>([]);
  const [cards, setCards] = useState<ReportCard[]>([
    {
      title: "最近 10 天日末复盘报告",
      desc: "列表先展示摘要信息，点击查看或下载时再读取完整 HTML 报告。",
      values: [],
    },
    {
      title: "前一日系统运行报告",
      desc: "查看昨天的系统运行报告。",
      values: [],
    },
    {
      title: "当前系统运行报告",
      desc: "查看当前系统运行报告。",
      values: [],
    },
  ]);
  const [message, setMessage] = useState("复盘页会先加载摘要信息，查看或下载时再请求对应的 HTML 报告。");
  const [viewerTitle, setViewerTitle] = useState("");
  const [viewerHtml, setViewerHtml] = useState("");
  const [viewerLoading, setViewerLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadDailyRows() {
      try {
        const aggregated = await fetchQuantDailyReviewList({ days: 10, limit: 200 });
        const items = Array.isArray(aggregated?.items) ? aggregated.items : [];
        const rows: QuantReviewRow[] = items.map((item: any) => ({
          tradeDate: String(item.tradeDate ?? "-"),
          quantId: String(item.quantId ?? "-"),
          strategySummary: String(item.strategySummary ?? "-"),
          generatedAt: String(item.generatedAt ?? "-"),
          realizedPnl: String(item.realizedPnl ?? "-"),
          fee: String(item.fee ?? "-"),
          floatingPnl: String(item.floatingPnl ?? "-"),
          tradeCount: String(item.tradeCount ?? "-"),
          htmlExists: Boolean(item.htmlExists),
        }));
        if (!cancelled) {
          setDailyRows(rows);
          setCards([
            {
              title: "最近 10 天日末复盘报告",
              desc: "列表先展示摘要信息，点击查看或下载时再读取完整 HTML 报告。",
              values: [
                `报告数量：${rows.length}`,
                rows[0]?.generatedAt ? `最近生成：${rows[0].generatedAt}` : "最近生成：-",
              ],
            },
            {
              title: "前一日系统运行报告",
              desc: "查看昨天的系统运行报告。",
              values: [new Date(Date.now() - 86400000).toISOString().slice(0, 10)],
            },
            {
              title: "当前系统运行报告",
              desc: "查看当前系统运行报告。",
              values: ["runtime"],
            },
          ]);
        }
      } catch (error: any) {
        if (!cancelled) {
          setMessage(`日末复盘获取失败：${error?.message || "unknown error"}`);
        }
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
        }
      }
    }

    loadDailyRows();
    const timer = documentVisible ? window.setInterval(loadDailyRows, REVIEW_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [documentVisible]);

  const summary = useMemo(() => {
    const pnlTotal = dailyRows.reduce((sum, row) => sum + Number(row.realizedPnl || 0), 0);
    const feeTotal = dailyRows.reduce((sum, row) => sum + Number(row.fee || 0), 0);
    const floatingPnlTotal = dailyRows.reduce((sum, row) => sum + Number(row.floatingPnl || 0), 0);
    const tradeTotal = dailyRows.reduce((sum, row) => sum + Number(row.tradeCount || 0), 0);
    return {
      reportCount: dailyRows.length,
      pnlTotal: pnlTotal.toFixed(2),
      feeTotal: feeTotal.toFixed(2),
      floatingPnlTotal: floatingPnlTotal.toFixed(2),
      tradeTotal: String(tradeTotal),
    };
  }, [dailyRows]);

  async function openDailyReview(row: QuantReviewRow) {
    setViewerTitle(`日末复盘报告 - ${row.tradeDate} / ${row.quantId}`);
    setViewerHtml("");
    setViewerLoading(true);
    try {
      const data = await fetchQuantDailyReview({ quantId: row.quantId, tradeDate: row.tradeDate });
      const payload = readHtmlPayload(data);
      setViewerHtml(payload.html);
      if (!payload.html) {
        setMessage("这条复盘记录当前没有可展示的报告内容。");
      }
    } catch (error: any) {
      setMessage(`复盘报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setViewerLoading(false);
    }
  }

  async function downloadDailyReview(row: QuantReviewRow) {
    try {
      const data = await fetchQuantDailyReview({ quantId: row.quantId, tradeDate: row.tradeDate });
      const payload = readHtmlPayload(data);
      if (!payload.html) {
        setMessage("这条复盘记录当前没有可下载的报告内容。");
        return;
      }
      downloadHtml(`quant-review-${row.tradeDate}-${row.quantId}.html`, payload.html);
    } catch (error: any) {
      setMessage(`复盘报告下载失败：${error?.message || "unknown error"}`);
    }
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
        setMessage("前一日系统运行报告当前没有可展示的内容。");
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
        setMessage("前一日系统运行报告当前没有可下载的内容。");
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
        setMessage("当前系统运行报告没有可展示的内容。");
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
        setMessage("当前系统运行报告没有可下载的内容。");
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
      <PageLoadingOverlay visible={initialLoading} text="正在加载复盘报告..." />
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
                  <button className="btn primary" onClick={() => (dailyRows[0] ? openDailyReview(dailyRows[0]) : undefined)}>
                    查看
                  </button>
                  <button className="btn light" onClick={() => (dailyRows[0] ? downloadDailyReview(dailyRows[0]) : undefined)}>
                    下载
                  </button>
                </>
              ) : index === 1 ? (
                <>
                  <button className="btn primary" onClick={openYesterday}>查看</button>
                  <button className="btn light" onClick={downloadYesterday}>下载</button>
                </>
              ) : (
                <>
                  <button className="btn primary" onClick={openRuntime}>查看</button>
                  <button className="btn light" onClick={downloadRuntime}>下载</button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="grid">
        <div className="metric">
          <div className="label">复盘报告数</div>
          <div className="num">{summary.reportCount}</div>
        </div>
        <div className="metric">
          <div className="label">累计实现盈亏</div>
          <div className="num">{summary.pnlTotal}</div>
        </div>
        <div className="metric">
          <div className="label">累计成交笔数</div>
          <div className="num">{summary.tradeTotal}</div>
        </div>
      </div>

      <div className="card">
        <h2>最近 10 天日末复盘报告</h2>
        <div className="table">
          <table className="resizable-table">
            <colgroup>
              {Array.from({ length: 9 }).map((_, index) => (
                <col key={index} style={reviewColumns.colStyle(index)} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {["日期", "QuantId", "策略摘要", "生成时间", "实现盈亏", "手续费", "浮动盈亏", "成交笔数", "操作"].map((title, index, all) => (
                  <th key={title}>
                    <div className="th-content">
                      <span>{title}</span>
                      {index < all.length - 1 ? (
                        <span className="col-resize-handle" onMouseDown={(event) => reviewColumns.startResize(index, event)} />
                      ) : null}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dailyRows.length > 0 ? (
                dailyRows.map((row) => (
                  <tr key={`${row.tradeDate}-${row.quantId}`}>
                    <td>{row.tradeDate}</td>
                    <td>{row.quantId}</td>
                    <td title={row.strategySummary}>{row.strategySummary}</td>
                    <td>{row.generatedAt}</td>
                    <td>{row.realizedPnl}</td>
                    <td>{row.fee}</td>
                    <td>{row.floatingPnl}</td>
                    <td>{row.tradeCount}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn light" onClick={() => openDailyReview(row)}>查看</button>
                        <button className="btn light" onClick={() => downloadDailyReview(row)}>下载</button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9}>最近 10 天暂无可展示的复盘报告。</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WorkbenchModal open={Boolean(viewerTitle)} title={viewerTitle} width="xlarge" onClose={closeModal}>
        {viewerLoading ? (
          <div className="reason">内容加载中...</div>
        ) : viewerHtml ? (
          <iframe
            title={viewerTitle}
            srcDoc={viewerHtml}
            style={{ width: "100%", minHeight: "72vh", border: 0, borderRadius: 12, background: "#fff" }}
          />
        ) : (
          <div className="reason">{message}</div>
        )}
      </WorkbenchModal>
    </section>
  );
}
