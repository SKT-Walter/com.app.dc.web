import { useEffect, useState } from "react";
import { fetchSystemErrorDetail, fetchSystemErrorList, fetchSystemOverview } from "../../lib/workbenchApi";

const today = new Date().toISOString().slice(0, 10);

export function WorkbenchSystemPage() {
  const [metrics, setMetrics] = useState([
    { label: "ACTIVE 策略", value: "0", hint: "当前 live 总数" },
    { label: "今日信号", value: "0", hint: "signal 统计" },
    { label: "今日订单", value: "0", hint: "order 统计" },
    { label: "今日成交", value: "0", hint: "trade 统计" },
  ]);
  const [modules, setModules] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [message, setMessage] = useState("系统总览和错误日志统一走 BatchSvr 工作台接口。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");

  useEffect(() => {
    fetchSystemOverview({ date: today })
      .then((data) => {
        const overview = data?.overview ?? {};
        setMetrics([
          { label: "ACTIVE 策略", value: String(overview.activeLiveTotal ?? 0), hint: "当前 live 总数" },
          { label: "今日信号", value: String(overview.runtimeSignalTotal ?? 0), hint: "signal 统计" },
          { label: "今日订单", value: String(overview.runtimeOrderTotal ?? 0), hint: "order 统计" },
          { label: "今日成交", value: String(overview.runtimeTradeTotal ?? 0), hint: "trade 统计" },
        ]);
        const moduleStatus = data?.moduleStatus ?? {};
        setModules(
          Object.keys(moduleStatus).map((key) => ({
            service: key,
            status: moduleStatus[key]?.status ?? "",
            detail: moduleStatus[key]?.detail ?? "",
          })),
        );
      })
      .catch((error: any) => setMessage(`系统总览获取失败：${error?.message || "unknown error"}`));

    fetchSystemErrorList({ date: today, limit: 50 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setErrors(items);
      })
      .catch(() => undefined);
  }, []);

  async function openErrorDetail(row: any) {
    try {
      const data = await fetchSystemErrorDetail({ date: today, service: row.service, index: row.index ?? 0 });
      setDetailTitle(`错误日志详情 - ${row.service}`);
      setDetailContent(JSON.stringify(data, null, 2));
    } catch (error: any) {
      setMessage(`错误详情获取失败：${error?.message || "unknown error"}`);
    }
  }

  return (
    <section className="section active">
      <div className="grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>模块运行情况</h2>
        <p className="desc">{message}</p>
        <div className="three">
          {modules.map((row) => (
            <div key={row.service} className="box">
              <div className="kv"><span>服务</span><b>{row.service}</b></div>
              <div className="kv"><span>状态</span><b>{row.status}</b></div>
              <div className="reason">{row.detail || "-"}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>错误日志</h2>
        <p className="desc">BatchSvr 会定时扫描当天固定文件名的服务日志，例如 `INDSvr.log / QuantSvr.log / SIMSvr.log / BatchSvr.log`。</p>
        <div className="log">
          <div className="log-row head">
            <div>时间</div>
            <div>级别</div>
            <div>服务</div>
            <div>摘要</div>
            <div>文件</div>
          </div>
          {errors.map((row, index) => (
            <button
              key={`${row.time || ""}-${row.service || ""}-${index}`}
              type="button"
              className="log-row"
              onClick={() => openErrorDetail(row)}
              style={{ textAlign: "left", width: "100%", background: "transparent", border: 0 }}
            >
              <div>{String(row.time ?? "-")}</div>
              <div><span className={`tag ${String(row.level ?? "").toUpperCase() === "ERROR" ? "red" : "orange"}`}>{String(row.level ?? "-")}</span></div>
              <div>{String(row.service ?? "-")}</div>
              <div>{String(row.summary ?? "-")}</div>
              <div className="mono">{String(row.file ?? "-")}</div>
            </button>
          ))}
        </div>
      </div>

      {detailTitle ? (
        <div className="card">
          <h2>{detailTitle}</h2>
          <pre className="reason" style={{ whiteSpace: "pre-wrap" }}>{detailContent}</pre>
          <div className="actions">
            <button className="btn light" onClick={() => { setDetailTitle(""); setDetailContent(""); }}>关闭</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
