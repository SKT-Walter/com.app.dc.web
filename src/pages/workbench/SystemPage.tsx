import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { fetchSystemErrorDetail, fetchSystemErrorList, fetchSystemOverview } from "../../lib/workbenchApi";

const today = new Date().toISOString().slice(0, 10);

function formatModuleName(service: string) {
  const map: Record<string, string> = {
    strategy_generation: "策略生产",
    generation: "策略生产",
    backtest: "回测验证",
    live: "实盘运行",
    runtime: "实盘运行",
    llm: "大模型调用",
    report: "报告生成",
    mdsvr: "行情数据",
    apssvr: "交易接入",
  };
  return map[service] ?? service;
}

function buildModuleRows(data: any) {
  const overview = data?.overview ?? {};
  const generation = data?.generation ?? {};
  const backtest = data?.backtest ?? {};
  const runtimeReport = data?.runtimeReport ?? {};
  const latestDailyReport = data?.latestDailyReport ?? {};

  return [
    {
      module: "策略生产",
      status: Number(generation.runningTotal ?? overview.generationRunningTotal ?? 0) > 0 ? "运行中" : "正常",
      detail: `今日任务 ${generation.todayTotal ?? 0}，运行中 ${generation.runningTotal ?? 0}，失败 ${generation.failedTotal ?? 0}`,
    },
    {
      module: "大模型调用",
      status: Number(overview.errorCount ?? 0) > 0 ? "关注" : "正常",
      detail: `今日生成中 ${overview.generationRunningTotal ?? 0}，回测中 ${overview.backtestRunningTotal ?? 0}`,
    },
    {
      module: "回测验证",
      status: Number(backtest.runningTotal ?? 0) > 0 ? "运行中" : "正常",
      detail: `今日回测 ${backtest.todayTotal ?? 0}，运行中 ${backtest.runningTotal ?? 0}，失败 ${backtest.failedTotal ?? 0}`,
    },
    {
      module: "实盘运行",
      status: Number(overview.activeLiveTotal ?? 0) > 0 ? "正常" : "待检查",
      detail: `ACTIVE ${overview.activeLiveTotal ?? 0}，信号 ${overview.runtimeSignalTotal ?? 0}，订单 ${overview.runtimeOrderTotal ?? 0}，成交 ${overview.runtimeTradeTotal ?? 0}`,
    },
    {
      module: "报告生成",
      status: latestDailyReport?.htmlExists ? "正常" : "待检查",
      detail: `最新日报 ${latestDailyReport?.tradeDate ?? "-"}，HTML ${latestDailyReport?.htmlExists ? "已生成" : "未生成"}`,
    },
    {
      module: "行情数据",
      status: runtimeReport?.status ? String(runtimeReport.status) : "待接入",
      detail: runtimeReport?.detail ? String(runtimeReport.detail) : "当前页面未接入单独行情健康度接口，先保留占位。",
    },
  ];
}

export function WorkbenchSystemPage() {
  const [overview, setOverview] = useState<any>(null);
  const [errors, setErrors] = useState<any[]>([]);
  const [message, setMessage] = useState("系统状态页统一通过 BatchSvr 工作台接口读取聚合信息与当天错误日志。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    fetchSystemOverview({ date: today })
      .then((data) => {
        setOverview(data);
      })
      .catch((error: any) => setMessage(`系统总览获取失败：${error?.message || "unknown error"}`));

    fetchSystemErrorList({ date: today, limit: 50 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setErrors(items);
      })
      .catch((error: any) => setMessage(`错误日志获取失败：${error?.message || "unknown error"}`));
  }, []);

  const metricCards = useMemo(() => {
    const info = overview?.overview ?? {};
    const generatedAt = String(overview?.generatedAt ?? "-");
    return [
      { label: "统计截至时间", value: generatedAt === "-" ? "-" : generatedAt.slice(11, 19), hint: generatedAt },
      { label: "当前 ACTIVE", value: String(info.activeLiveTotal ?? 0), hint: "当前 live 策略总数" },
      {
        label: "今日信号",
        value: String(info.runtimeSignalTotal ?? 0),
        hint: `订单 ${info.runtimeOrderTotal ?? 0} / 成交 ${info.runtimeTradeTotal ?? 0}`,
      },
      { label: "大模型状态", value: "正常", hint: `生成中 ${info.generationRunningTotal ?? 0} / 回测中 ${info.backtestRunningTotal ?? 0}` },
      { label: "当前失败/异常", value: String(info.errorCount ?? info.errorTotal ?? 0), hint: "来自当天错误日志聚合" },
    ];
  }, [overview]);

  const summaryCards = useMemo(() => {
    const info = overview?.overview ?? {};
    const generation = overview?.generation ?? {};
    const backtest = overview?.backtest ?? {};
    return [
      {
        title: "策略生产",
        values: [
          `今日任务：${generation.todayTotal ?? 0}`,
          `运行中：${generation.runningTotal ?? info.generationRunningTotal ?? 0}`,
          `失败：${generation.failedTotal ?? 0}`,
        ],
      },
      {
        title: "回测验证",
        values: [
          `今日任务：${backtest.todayTotal ?? 0}`,
          `运行中：${backtest.runningTotal ?? info.backtestRunningTotal ?? 0}`,
          `失败：${backtest.failedTotal ?? 0}`,
        ],
      },
      {
        title: "实盘运行",
        values: [
          `ACTIVE：${info.activeLiveTotal ?? 0}`,
          `订单：${info.runtimeOrderTotal ?? 0}`,
          `成交：${info.runtimeTradeTotal ?? 0}`,
        ],
      },
    ];
  }, [overview]);

  const moduleRows = useMemo(() => buildModuleRows(overview), [overview]);

  async function openErrorDetail(row: any, index: number) {
    setDetailTitle(`错误日志详情 - ${row.service || "-"}`);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const data = await fetchSystemErrorDetail({ date: today, service: row.service, index: row.index ?? index });
      const payload = {
        time: data?.time ?? row.time ?? "-",
        level: data?.level ?? row.level ?? "-",
        service: data?.service ?? row.service ?? "-",
        module: data?.module ?? row.module ?? "-",
        summary: data?.summary ?? row.summary ?? "-",
        detail: data?.detail ?? row.detail ?? "-",
        rawLine: data?.rawLine ?? row.rawLine ?? "-",
        file: data?.file ?? row.file ?? "-",
        tags: data?.tags ?? row.tags ?? [],
      };
      setDetailContent(JSON.stringify(payload, null, 2));
    } catch (error: any) {
      setDetailContent(`错误详情获取失败：${error?.message || "unknown error"}`);
    } finally {
      setDetailLoading(false);
    }
  }

  function closeModal() {
    setDetailTitle("");
    setDetailContent("");
    setDetailLoading(false);
  }

  return (
    <section className="section active">
      <div className="grid system-metrics-grid">
        {metricCards.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="three">
        {summaryCards.map((card) => (
          <div key={card.title} className="box">
            <h3 className="box-title">{card.title}</h3>
            <div className="quick">
              {card.values.map((value) => (
                <span key={value} className="tag blue">{value}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>模块运行情况</h2>
        <p className="desc">{message}</p>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>模块</th>
                <th>状态</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {moduleRows.map((row) => (
                <tr key={row.module}>
                  <td>{formatModuleName(row.module)}</td>
                  <td>
                    <span className={`tag ${String(row.status).includes("正常") ? "green" : String(row.status).includes("运行") ? "blue" : "orange"}`}>
                      {row.status}
                    </span>
                  </td>
                  <td>{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>错误日志</h2>
        <p className="desc">错误日志以 BatchSvr 扫描当天固定名称服务日志后的结构化结果为准，点击可查看详情。</p>
        <div className="log">
          <div className="log-row head">
            <div>时间</div>
            <div>级别</div>
            <div>模块</div>
            <div>错误内容</div>
            <div>操作</div>
          </div>
          {errors.length > 0 ? errors.map((row, index) => (
            <div key={`${row.time || ""}-${row.service || ""}-${index}`} className="log-row">
              <div>{String(row.time ?? "-")}</div>
              <div>
                <span className={`tag ${String(row.level ?? "").toUpperCase() === "ERROR" ? "red" : "orange"}`}>
                  {String(row.level ?? "-")}
                </span>
              </div>
              <div>{formatModuleName(String(row.module ?? row.service ?? "-"))}</div>
              <div>{String(row.summary ?? row.detail ?? "-")}</div>
              <div>
                <button className="btn light" onClick={() => openErrorDetail(row, index)}>查看详情</button>
              </div>
            </div>
          )) : (
            <div className="log-row">
              <div>—</div>
              <div>—</div>
              <div>—</div>
              <div>当天暂无错误日志</div>
              <div>—</div>
            </div>
          )}
        </div>
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="large" onClose={closeModal}>
        {detailLoading ? (
          <div className="reason">日志详情加载中...</div>
        ) : (
          <pre className="reason" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{detailContent}</pre>
        )}
      </WorkbenchModal>
    </section>
  );
}
