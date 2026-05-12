import { useEffect, useMemo, useState } from "react";
import { fetchSystemErrorDetail, fetchSystemErrorList, fetchSystemOverview } from "../../lib/workbenchApi";
import { errorLogs, moduleStatus, systemMetrics } from "../../lib/workbenchMockData";

const today = new Date().toISOString().slice(0, 10);

export function WorkbenchSystemPage() {
  const [metrics, setMetrics] = useState(systemMetrics);
  const [modules, setModules] = useState(moduleStatus as any[]);
  const [errors, setErrors] = useState(errorLogs as any[]);
  const [message, setMessage] = useState("系统总览和错误日志优先走 BatchSvr 工作台接口。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");

  useEffect(() => {
    fetchSystemOverview({ date: today })
      .then((data) => {
        const nextMetrics = [
          { label: "ACTIVE 策略", value: String(data?.activeStrategyCount ?? 0), hint: "当前运行中的策略" },
          { label: "今日信号", value: String(data?.todaySignalCount ?? 0), hint: "signal 统计" },
          { label: "今日订单", value: String(data?.todayOrderCount ?? 0), hint: "order 统计" },
          { label: "今日成交", value: String(data?.todayTradeCount ?? 0), hint: "trade 统计" },
        ];
        setMetrics(nextMetrics);
        if (Array.isArray(data?.serviceItems) && data.serviceItems.length > 0) {
          setModules(
            data.serviceItems.map((item: any) => ({
              service: item.service || "",
              status: item.status || "",
              detail: item.detail || "",
            })),
          );
        }
        setMessage("已切换到真实系统总览接口。");
      })
      .catch(() => undefined);

    fetchSystemErrorList({ date: today, limit: 50 })
      .then((data) => {
        if (!Array.isArray(data?.items) || data.items.length <= 0) {
          return;
        }
        setErrors(
          data.items.map((item: any) => ({
            time: item.time || "",
            level: item.level || "",
            service: item.service || "",
            summary: item.summary || "",
            file: item.file || "",
            index: item.index ?? 0,
          })),
        );
      })
      .catch(() => undefined);
  }, []);

  const moduleBoxes = useMemo(() => modules, [modules]);

  async function openErrorDetail(row: any) {
    try {
      const data = await fetchSystemErrorDetail({
        date: today,
        service: row.service,
        index: row.index ?? 0,
      });
      setDetailTitle(`Error Detail - ${row.service}`);
      setDetailContent(JSON.stringify(data, null, 2));
    } catch {
      setDetailTitle(`Error Detail - ${row.service}`);
      setDetailContent("暂时拿不到真实错误日志详情。");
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
        <p className="desc">系统聚合统一收敛到 BatchSvr。</p>
        <div className="guide">{message}</div>
        <div className="three">
          {moduleBoxes.map((row) => (
            <div key={row.service} className="box">
              <div className="kv">
                <span>服务</span>
                <b>{row.service}</b>
              </div>
              <div className="kv">
                <span>状态</span>
                <b>{row.status}</b>
              </div>
              <div className="reason">{row.detail}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>错误日志</h2>
        <p className="desc">BatchSvr 会定时扫描当天的 `xx.log`，落到 data 后再通过工作台接口查询。</p>
        <div className="log">
          <div className="log-row head">
            <div>时间</div>
            <div>级别</div>
            <div>服务</div>
            <div>摘要</div>
            <div>文件</div>
          </div>
          {errors.map((row) => (
            <button
              type="button"
              key={`${row.time}-${row.service}-${row.summary}`}
              className="log-row"
              onClick={() => openErrorDetail(row)}
              style={{ textAlign: "left", width: "100%", background: "transparent", border: 0 }}
            >
              <div>{row.time}</div>
              <div>
                <span className={`tag ${row.level === "ERROR" ? "red" : "orange"}`}>{row.level}</span>
              </div>
              <div>{row.service}</div>
              <div>{row.summary}</div>
              <div className="mono">{row.file}</div>
            </button>
          ))}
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
