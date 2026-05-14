import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { fetchSystemErrorDetail, fetchSystemErrorList, fetchSystemOverview } from "../../lib/workbenchApi";

const today = new Date().toISOString().slice(0, 10);
const pageSize = 20;

type ErrorRow = {
  index?: number;
  time?: string;
  level?: string;
  service?: string;
  module?: string;
  summary?: string;
  detail?: string;
  rawLine?: string;
  file?: string;
  tags?: string[];
};

function formatModuleName(name: string) {
  const map: Record<string, string> = {
    strategy_generation: "策略生成",
    generation: "策略生成",
    backtest: "回测验证",
    live: "实盘运行",
    runtime: "实盘运行",
    llm: "大模型调用",
    report: "报告生成",
    mdsvr: "行情数据",
    apssvr: "交易接入",
    system: "系统服务",
  };
  return map[name] ?? name;
}

function buildModuleRows(data: any) {
  if (Array.isArray(data?.moduleRows) && data.moduleRows.length > 0) {
    return data.moduleRows.map((row: any) => ({
      module: String(row?.module ?? "-"),
      status: String(row?.status ?? "-"),
      detail: String(row?.detail ?? "-"),
    }));
  }

  const overview = data?.overview ?? {};
  const generation = data?.generation ?? {};
  const backtest = data?.backtest ?? {};
  const latestDailyReport = data?.latestDailyReport ?? {};

  return [
    {
      module: "strategy_generation",
      status: Number(generation.running ?? 0) > 0 ? "运行中" : "正常",
      detail: `今日任务 ${generation.total ?? 0}，运行中 ${generation.running ?? 0}，失败 ${generation.failed ?? 0}`,
    },
    {
      module: "llm",
      status: String(data?.llmOverview?.status ?? "待接入") === "NORMAL" ? "正常" : String(data?.llmOverview?.status ?? "待接入"),
      detail: data?.llmOverview
        ? `策略生成 ${data.llmOverview.strategyGenerationCount ?? 0}，场景选择 ${data.llmOverview.sceneSelectionCount ?? 0}，策略选择 ${data.llmOverview.strategySelectionCount ?? 0}`
        : "当前还没有接入单独的大模型调用统计。",
    },
    {
      module: "backtest",
      status: Number(backtest.running ?? 0) > 0 ? "运行中" : "正常",
      detail: `今日任务 ${backtest.total ?? 0}，运行中 ${backtest.running ?? 0}，失败 ${backtest.failed ?? 0}`,
    },
    {
      module: "live",
      status: Number(overview.activeLiveTotal ?? 0) > 0 ? "正常" : "待检查",
      detail: `当前运行 ${overview.activeLiveTotal ?? 0}，今日信号 ${overview.runtimeSignalTotal ?? 0}，订单 ${overview.runtimeOrderTotal ?? 0}，成交 ${overview.runtimeTradeTotal ?? 0}，盈亏 ${overview.runtimePnlTotal ?? 0}`,
    },
    {
      module: "report",
      status: latestDailyReport?.htmlExists ? "正常" : "待检查",
      detail: latestDailyReport?.reportDate ? `最新日报 ${latestDailyReport.reportDate} 已生成` : "今天还没有可查看的日报。",
    },
    {
      module: "mdsvr",
      status: "待接入",
      detail: "当前页面还没有接入单独的行情健康度接口，先保留占位。",
    },
  ];
}

export function WorkbenchSystemPage() {
  const [overview, setOverview] = useState<any>(null);
  const [errors, setErrors] = useState<ErrorRow[]>([]);
  const [message, setMessage] = useState("这里展示今天的系统概况、模块运行状态和错误日志。");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    fetchSystemOverview({ date: today })
      .then((data) => setOverview(data))
      .catch((error: any) => setMessage(`系统总览获取失败：${error?.message || "unknown error"}`));
  }, []);

  useEffect(() => {
    fetchSystemErrorList({ date: today, page: currentPage, pageSize })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setErrors(items);
        setTotal(Number(data?.total ?? 0));
        setPageCount(Number(data?.pageCount ?? 0));
      })
      .catch((error: any) => setMessage(`错误日志获取失败：${error?.message || "unknown error"}`));
  }, [currentPage]);

  const metricCards = useMemo(() => {
    const info = overview?.overview ?? {};
    const llmOverview = overview?.llmOverview ?? {};
    const generatedAt = String(overview?.generatedAt ?? "-");
    return [
      { label: "统计时间", value: generatedAt === "-" ? "-" : generatedAt.slice(11, 19), hint: generatedAt },
      { label: "当前运行策略", value: String(info.activeLiveTotal ?? 0), hint: "当前已上线并在运行的策略数量" },
      {
        label: "今日信号",
        value: String(info.runtimeSignalTotal ?? 0),
        hint: `订单 ${info.runtimeOrderTotal ?? 0} / 成交 ${info.runtimeTradeTotal ?? 0}`,
      },
      {
        label: "大模型调用",
        value: String(llmOverview.todayCallTotal ?? 0),
        hint: `策略生成 ${llmOverview.strategyGenerationCount ?? 0} / 场景选择 ${llmOverview.sceneSelectionCount ?? 0} / 策略选择 ${llmOverview.strategySelectionCount ?? 0}`,
      },
      { label: "今日异常", value: String(info.errorCount ?? info.errorTotal ?? 0), hint: "来自今天的错误日志统计" },
    ];
  }, [overview]);

  const summaryCards = useMemo(() => {
    const info = overview?.overview ?? {};
    const generation = overview?.generation ?? {};
    const backtest = overview?.backtest ?? {};
    return [
      {
        title: "策略生成",
        values: [`今日任务：${generation.total ?? 0}`, `运行中：${generation.running ?? 0}`, `失败：${generation.failed ?? 0}`],
      },
      {
        title: "回测验证",
        values: [`今日任务：${backtest.total ?? 0}`, `运行中：${backtest.running ?? 0}`, `失败：${backtest.failed ?? 0}`],
      },
      {
        title: "实盘运行",
        values: [`当前运行：${info.activeLiveTotal ?? 0}`, `订单：${info.runtimeOrderTotal ?? 0}`, `成交：${info.runtimeTradeTotal ?? 0}`, `盈亏：${info.runtimePnlTotal ?? 0}`],
      },
    ];
  }, [overview]);

  const moduleRows = useMemo(() => buildModuleRows(overview), [overview]);

  async function openErrorDetail(row: ErrorRow, fallbackIndex: number) {
    setDetailTitle(`错误详情 - ${row.service || "-"}`);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const data = await fetchSystemErrorDetail({
        date: today,
        service: row.service,
        index: row.index ?? fallbackIndex,
      });
      const item = data?.item ?? {};
      const payload = {
        时间: item.time ?? row.time ?? "-",
        级别: item.level ?? row.level ?? "-",
        服务: item.service ?? row.service ?? "-",
        模块: formatModuleName(String(item.module ?? row.module ?? "-")),
        摘要: item.summary ?? row.summary ?? "-",
        详情: item.detail ?? row.detail ?? "-",
        日志文件: item.file ?? row.file ?? "-",
        标签: item.tags ?? row.tags ?? [],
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
                <span key={value} className="tag blue">
                  {value}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>系统运行情况</h2>
        <p className="desc">{message}</p>
        <div className="table">
          <table>
            <colgroup>
              <col className="col-m" />
              <col className="col-s" />
              <col className="col-xl" />
            </colgroup>
            <thead>
              <tr>
                <th>模块</th>
                <th>状态</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {moduleRows.map((row: any) => (
                <tr key={row.module}>
                  <td>{formatModuleName(row.module)}</td>
                  <td>
                    <span
                      className={`tag ${
                        String(row.status).includes("正常")
                          ? "green"
                          : String(row.status).includes("运行")
                            ? "blue"
                            : "orange"
                      }`}
                    >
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
        <div className="section-head">
          <div>
            <h2>错误日志</h2>
            <p className="desc">按时间倒序展示今天的错误日志，每页 20 条。</p>
          </div>
          <div className="quick">
            <span className="tag orange">共 {total} 条</span>
            <span className="tag blue">第 {currentPage} / {Math.max(pageCount, 1)} 页</span>
          </div>
        </div>
        <div className="table">
          <table>
            <colgroup>
              <col className="col-l" />
              <col className="col-s" />
              <col className="col-m" />
              <col className="col-xl" />
              <col className="col-s" />
            </colgroup>
            <thead>
              <tr>
                <th>时间</th>
                <th>级别</th>
                <th>模块</th>
                <th>问题摘要</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {errors.length > 0 ? (
                errors.map((row, idx) => (
                  <tr key={`${row.service}-${row.time}-${idx}`}>
                    <td>{row.time || "-"}</td>
                    <td>
                      <span className={`tag ${String(row.level).toUpperCase() === "ERROR" ? "red" : "orange"}`}>
                        {row.level || "-"}
                      </span>
                    </td>
                    <td>{formatModuleName(String(row.module ?? row.service ?? "-"))}</td>
                    <td>{row.summary || row.detail || "-"}</td>
                    <td>
                      <button className="btn light" onClick={() => openErrorDetail(row, row.index ?? idx)}>
                        查看
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>今天还没有可展示的错误日志</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="pagination-bar">
          <div className="pagination-summary">每页 20 条，按时间倒序显示。</div>
          <div className="pagination-actions">
            <button className="btn light" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>
              上一页
            </button>
            <span className="pagination-page">
              第 {currentPage} / {Math.max(pageCount, 1)} 页
            </span>
            <button
              className="btn light"
              disabled={pageCount <= 0 || currentPage >= pageCount}
              onClick={() => setCurrentPage((page) => Math.min(Math.max(pageCount, 1), page + 1))}
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="large" onClose={closeModal}>
        {detailLoading ? (
          <div className="reason">内容加载中...</div>
        ) : (
          <pre className="reason" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>
            {detailContent}
          </pre>
        )}
      </WorkbenchModal>
    </section>
  );
}
