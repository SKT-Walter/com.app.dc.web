import { useEffect, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { fetchReviewDailyDetail, fetchReviewDailyList, fetchReviewRuntime, fetchReviewYesterday } from "../../lib/workbenchApi";

type ReviewCard = {
  title: string;
  desc: string;
  values: string[];
};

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
  const [cards, setCards] = useState<ReviewCard[]>([
    { title: "最近 10 天日末复盘", desc: "查看最近 10 天的系统复盘入口。", values: [] },
    { title: "前一日系统运行报告", desc: "查看前一日系统运行报告 HTML 页面。", values: [] },
    { title: "当前系统运行报告", desc: "查看当前系统运行报告 HTML 页面。", values: [] },
  ]);
  const [dailyItems, setDailyItems] = useState<any[]>([]);
  const [message, setMessage] = useState("复盘页统一通过 BatchSvr 工作台接口获取 HTML 报告。");
  const [viewerTitle, setViewerTitle] = useState("");
  const [viewerHtml, setViewerHtml] = useState("");

  useEffect(() => {
    fetchReviewDailyList({ days: 10, limit: 100 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setDailyItems(items);
        setCards([
          {
            title: "最近 10 天日末复盘",
            desc: "最近 10 天日末复盘报告列表。",
            values: items.slice(0, 3).map((item: any) => String(item.reportDate ?? item.date ?? "-")),
          },
          {
            title: "前一日系统运行报告",
            desc: "点击后以弹出框方式查看对应 HTML。",
            values: [String(new Date(Date.now() - 86400000).toISOString().slice(0, 10))],
          },
          {
            title: "当前系统运行报告",
            desc: "点击后以弹出框方式查看当前系统运行 HTML。",
            values: ["runtime"],
          },
        ]);
      })
      .catch((error: any) => setMessage(`复盘列表获取失败：${error?.message || "unknown error"}`));
  }, []);

  async function openDaily(date: string) {
    try {
      const data = await fetchReviewDailyDetail({ date });
      const payload = readHtmlPayload(data);
      setViewerTitle(`日末复盘 - ${date}`);
      setViewerHtml(payload.html);
      if (!payload.html) {
        setMessage("当前复盘报告没有可展示的 HTML 内容。");
      }
    } catch (error: any) {
      setMessage(`日末复盘获取失败：${error?.message || "unknown error"}`);
    }
  }

  async function downloadDaily(date: string) {
    try {
      const data = await fetchReviewDailyDetail({ date });
      const payload = readHtmlPayload(data);
      if (!payload.html) {
        setMessage("当前复盘报告没有可下载的 HTML 内容。");
        return;
      }
      downloadHtml(`daily-review-${date}.html`, payload.html);
    } catch (error: any) {
      setMessage(`日末复盘下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function openYesterday() {
    try {
      const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const data = await fetchReviewYesterday({ date });
      const payload = readHtmlPayload(data);
      setViewerTitle(`前一日系统运行报告 - ${date}`);
      setViewerHtml(payload.html);
      if (!payload.html) {
        setMessage("前一日系统运行报告没有可展示的 HTML 内容。");
      }
    } catch (error: any) {
      setMessage(`前一日系统运行报告获取失败：${error?.message || "unknown error"}`);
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
    try {
      const data = await fetchReviewRuntime({});
      const payload = readHtmlPayload(data);
      setViewerTitle("当前系统运行报告");
      setViewerHtml(payload.html);
      if (!payload.html) {
        setMessage("当前系统运行报告没有可展示的 HTML 内容。");
      }
    } catch (error: any) {
      setMessage(`当前系统运行报告获取失败：${error?.message || "unknown error"}`);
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
                <span key={value} className="tag blue">{value}</span>
              ))}
            </div>
            <div className="actions">
              {index === 0 ? (
                <>
                  <button className="btn primary" onClick={() => dailyItems[0] && openDaily(String(dailyItems[0].reportDate ?? dailyItems[0].date ?? ""))}>查看</button>
                  <button className="btn light" onClick={() => dailyItems[0] && downloadDaily(String(dailyItems[0].reportDate ?? dailyItems[0].date ?? ""))}>下载</button>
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

      <div className="card">
        <h2>最近 10 天日末复盘报告</h2>
        <p className="desc">{message}</p>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>生成时间</th>
                <th>报告 ID</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {dailyItems.length > 0 ? dailyItems.map((item, index) => {
                const date = String(item.reportDate ?? item.date ?? "");
                return (
                  <tr key={`${date}-${index}`}>
                    <td>{date || "-"}</td>
                    <td>{String(item.generatedAt ?? "-")}</td>
                    <td>{String(item.id ?? "-")}</td>
                    <td className="report-actions-inline">
                      <button className="btn primary" onClick={() => openDaily(date)}>查看</button>
                      <button className="btn light" onClick={() => downloadDaily(date)}>下载</button>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan={4}>最近 10 天暂无复盘报告</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WorkbenchModal open={Boolean(viewerTitle)} title={viewerTitle} width="xlarge" onClose={closeModal}>
        {viewerHtml ? (
          <iframe title={viewerTitle} className="report-frame" srcDoc={viewerHtml} />
        ) : (
          <div className="reason">当前没有可展示的 HTML 内容。</div>
        )}
      </WorkbenchModal>
    </section>
  );
}
