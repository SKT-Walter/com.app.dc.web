import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { postGateway } from "../lib/gatewayClient";

interface CountRow {
  key1?: string;
  key2?: string;
  total?: number | string;
}

interface RuntimeRow {
  strategyName?: string;
  strategyVersion?: string;
  signalCount?: number | string;
  orderCount?: number | string;
  tradeCount?: number | string;
  realizedPnl?: number | string;
  errorCount?: number | string;
}

interface ReportSummary {
  headline?: Record<string, unknown>;
  generationCounts?: CountRow[];
  backtestCounts?: CountRow[];
  runtimeRows?: RuntimeRow[];
}

interface ReportData {
  id?: string;
  reportDate?: string;
  generatedAt?: string;
  htmlPath?: string;
  jsonPath?: string;
  summary?: ReportSummary;
}

interface RecentReport {
  id?: string;
  reportDate?: string;
  generatedAt?: string;
  htmlPath?: string;
  jsonPath?: string;
}

interface DashboardResponseData {
  requestedDate?: string;
  found?: boolean;
  report?: ReportData;
  recentReports?: RecentReport[];
}

const DEFAULT_RECENT_LIMIT = 10;

function toNum(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function findStatusTotal(rows: CountRow[] | undefined, status: string): number {
  if (!rows || rows.length === 0) {
    return 0;
  }
  const target = status.toUpperCase();
  return rows.reduce((sum, row) => {
    const key2 = String(row.key2 ?? "").toUpperCase();
    if (key2 !== target) {
      return sum;
    }
    return sum + toNum(row.total);
  }, 0);
}

export function DashboardPage() {
  const [reportDate, setReportDate] = useState("");
  const [recentLimit, setRecentLimit] = useState(DEFAULT_RECENT_LIMIT);
  const [actionMsg, setActionMsg] = useState("");

  const queryMutation = useMutation({
    mutationFn: (params: { reportDate?: string; recentLimit: number }) =>
      postGateway<{ reportDate?: string; recentLimit: number }, DashboardResponseData>({
        serverName: "BatchSvr",
        method: "dc.batch.system.report.query",
        content: {
          reportDate: params.reportDate,
          recentLimit: params.recentLimit,
        },
      }),
    onSuccess: (resp) => {
      setActionMsg(resp.msg || "查询成功");
    },
    onError: (e: unknown) => {
      setActionMsg(e instanceof Error ? e.message : "查询失败");
    },
  });

  useEffect(() => {
    queryMutation.mutate({ recentLimit: DEFAULT_RECENT_LIMIT });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const respData = queryMutation.data?.data;
  const report = respData?.report;
  const summary = report?.summary;
  const headline = summary?.headline ?? {};
  const recentReports = respData?.recentReports ?? [];
  const runtimeRows = summary?.runtimeRows ?? [];
  const generationCounts = summary?.generationCounts ?? [];
  const backtestCounts = summary?.backtestCounts ?? [];

  const kpis = useMemo(
    () => [
      { label: "报告日期", value: String(report?.reportDate ?? "-") },
      { label: "生成时间", value: String(report?.generatedAt ?? "-") },
      { label: "生成成功", value: String(toNum(headline.generatedSuccessTotal)) },
      { label: "回测成功", value: String(toNum(headline.backtestSuccessTotal)) },
      { label: "实盘信号", value: String(toNum(headline.runtimeSignalTotal)) },
      { label: "实盘PnL", value: String(toNum(headline.runtimePnlTotal).toFixed(4)) },
    ],
    [headline, report?.generatedAt, report?.reportDate],
  );

  const queryNow = () => {
    const nextDate = reportDate.trim();
    queryMutation.mutate({
      reportDate: nextDate || undefined,
      recentLimit: Math.max(1, Math.min(60, recentLimit)),
    });
  };

  return (
    <section className="panel">
      {queryMutation.isPending ? <div className="panel-progress" /> : null}
      <h2>策略驾驶舱</h2>
      <p className="lead">对接 BatchSvr 系统日报汇总接口，展示最新概览和最近日报。</p>

      <div className="form-grid">
        <label>
          reportDate（可选）
          <input
            className="review-date-input"
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
          />
        </label>
        <label>
          recentLimit
          <input
            type="number"
            min={1}
            max={60}
            value={recentLimit}
            onChange={(e) => setRecentLimit(Number(e.target.value || DEFAULT_RECENT_LIMIT))}
          />
        </label>
      </div>

      <div className="actions">
        <button className="btn-primary btn-inline" onClick={queryNow} disabled={queryMutation.isPending}>
          {queryMutation.isPending ? <span className="btn-spinner" /> : null}
          {queryMutation.isPending ? "查询中..." : "查询系统日报"}
        </button>
      </div>

      {actionMsg ? <p className="lead">状态：{actionMsg}</p> : null}
      {respData?.found === false ? (
        <p className="lead">未查到指定日期日报，当前仅展示最近记录列表。</p>
      ) : null}

      <div className="kpi-grid">
        {kpis.map((kpi) => (
          <article className="kpi-card" key={kpi.label}>
            <h3>{kpi.label}</h3>
            <strong title={kpi.value}>{kpi.value}</strong>
          </article>
        ))}
      </div>

      <h3>最近日报</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>reportDate</th>
              <th>generatedAt</th>
              <th>id</th>
              <th>htmlPath</th>
              <th>jsonPath</th>
            </tr>
          </thead>
          <tbody>
            {recentReports.length === 0 ? (
              <tr>
                <td colSpan={5}>暂无数据</td>
              </tr>
            ) : (
              recentReports.map((item, idx) => (
                <tr key={`${item.id ?? "row"}-${idx}`}>
                  <td>{item.reportDate || "-"}</td>
                  <td>{item.generatedAt || "-"}</td>
                  <td className="source-id" title={item.id || ""}>{item.id || "-"}</td>
                  <td className="source-id" title={item.htmlPath || ""}>{item.htmlPath || "-"}</td>
                  <td className="source-id" title={item.jsonPath || ""}>{item.jsonPath || "-"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h3>生成/回测状态统计</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>维度</th>
              <th>SUCCESS</th>
              <th>RUNNING</th>
              <th>FAILED</th>
              <th>总量</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>strategy_generation_task</td>
              <td>{findStatusTotal(generationCounts, "SUCCESS")}</td>
              <td>{findStatusTotal(generationCounts, "RUNNING")}</td>
              <td>{findStatusTotal(generationCounts, "FAILED")}</td>
              <td>{generationCounts.reduce((s, r) => s + toNum(r.total), 0)}</td>
            </tr>
            <tr>
              <td>strategy_backtest_task</td>
              <td>{findStatusTotal(backtestCounts, "SUCCESS")}</td>
              <td>{findStatusTotal(backtestCounts, "RUNNING")}</td>
              <td>{findStatusTotal(backtestCounts, "FAILED")}</td>
              <td>{backtestCounts.reduce((s, r) => s + toNum(r.total), 0)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>实盘策略运行（Top）</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>strategy</th>
              <th>version</th>
              <th>signal</th>
              <th>order</th>
              <th>trade</th>
              <th>realizedPnl</th>
              <th>error</th>
            </tr>
          </thead>
          <tbody>
            {runtimeRows.length === 0 ? (
              <tr>
                <td colSpan={7}>暂无数据</td>
              </tr>
            ) : (
              runtimeRows.slice(0, 20).map((row, idx) => (
                <tr key={`${row.strategyName ?? "s"}-${row.strategyVersion ?? "v"}-${idx}`}>
                  <td>{row.strategyName || "-"}</td>
                  <td>{row.strategyVersion || "-"}</td>
                  <td>{toNum(row.signalCount)}</td>
                  <td>{toNum(row.orderCount)}</td>
                  <td>{toNum(row.tradeCount)}</td>
                  <td>{toNum(row.realizedPnl).toFixed(4)}</td>
                  <td>{toNum(row.errorCount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

