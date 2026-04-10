import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { postGateway } from "../lib/gatewayClient";

interface BacktestResultRow {
  strategyName?: string;
  symbol?: string;
  totalBars?: number;
  tradeCount?: number;
  winCount?: number;
  lossCount?: number;
  winRate?: number;
  totalReturnPct?: number;
  totalPnl?: number;
  maxDrawdownPct?: number;
}

interface BacktestResponseData {
  results?: BacktestResultRow[];
  fitPnl?: number;
  validatePnl?: number;
  forwardPnl?: number;
  totalPnl?: number;
  trialCount?: number;
  bestRank?: number;
  bestParamSetJson?: string;
}

function asNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function fmtNum(value: unknown, digits = 4): string {
  return asNumber(value).toFixed(digits);
}

export function BacktestPage() {
  const today = new Date();
  const end = today.toISOString().slice(0, 10);
  const beginDate = new Date(today.getTime() - 1000 * 60 * 60 * 24 * 30).toISOString().slice(0, 10);

  const [strategyName, setStrategyName] = useState("binanceRange");
  const [strategyVersion, setStrategyVersion] = useState("");
  const [symbols, setSymbols] = useState("ETHUSDT");
  const [text, setText] = useState("15m");
  const [begin, setBegin] = useState(beginDate);
  const [endDate, setEndDate] = useState(end);
  const [initialCapital, setInitialCapital] = useState("10000");
  const [msg, setMsg] = useState("");

  const backtestMutation = useMutation({
    mutationFn: () => {
      if (!strategyName.trim()) {
        throw new Error("strategyName 不能为空");
      }
      if (!strategyVersion.trim()) {
        throw new Error("strategyVersion 不能为空");
      }
      return postGateway({
        serverName: "SIMSvr",
        method: "dc.ind.backtest",
        content: {
          strategyName: strategyName.trim(),
          strategyVersion: strategyVersion.trim(),
          symbols: symbols.trim(),
          symbol: symbols.trim().split(",")[0]?.trim(),
          text: text.trim() || "15m",
          beginDate: begin,
          endDate,
          initialCapital: Number(initialCapital || "10000"),
          ignoreSentimentGuard: true,
          allowMissingStageAnalysis: true,
        },
      });
    },
    onSuccess: (resp) => setMsg(resp.msg || "回测执行成功"),
    onError: (e: unknown) => setMsg(e instanceof Error ? e.message : "回测失败"),
  });

  const responseData = (backtestMutation.data?.data || {}) as BacktestResponseData;
  const results = Array.isArray(responseData.results) ? responseData.results : [];
  const profitable = useMemo(() => results.filter((r) => asNumber(r.totalPnl) > 0), [results]);

  return (
    <section className="panel">
      <h2>回测中心</h2>
      <p className="lead">调用 SIMSvr `dc.ind.backtest` 直接执行并返回回测结果。</p>

      <div className="form-grid">
        <label>
          strategyName
          <input value={strategyName} onChange={(e) => setStrategyName(e.target.value)} />
        </label>
        <label>
          strategyVersion
          <input value={strategyVersion} onChange={(e) => setStrategyVersion(e.target.value)} placeholder="如 v20260410..." />
        </label>
        <label>
          symbols
          <input value={symbols} onChange={(e) => setSymbols(e.target.value.toUpperCase())} placeholder="ETHUSDT,BTCUSDT" />
        </label>
        <label>
          text
          <input value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label>
          beginDate
          <input type="date" value={begin} onChange={(e) => setBegin(e.target.value)} />
        </label>
        <label>
          endDate
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
        <label>
          initialCapital
          <input value={initialCapital} onChange={(e) => setInitialCapital(e.target.value)} />
        </label>
      </div>

      <div className="actions">
        <button className="btn-primary" onClick={() => backtestMutation.mutate()} disabled={backtestMutation.isPending}>
          执行回测
        </button>
      </div>

      {msg ? <p className="lead">状态：{msg}</p> : null}

      {backtestMutation.data ? (
        <div className="kpi-grid">
          <article className="kpi-card">
            <h3>fitPnl</h3>
            <strong>{fmtNum(responseData.fitPnl, 2)}</strong>
          </article>
          <article className="kpi-card">
            <h3>validatePnl</h3>
            <strong>{fmtNum(responseData.validatePnl, 2)}</strong>
          </article>
          <article className="kpi-card">
            <h3>forwardPnl</h3>
            <strong>{fmtNum(responseData.forwardPnl, 2)}</strong>
          </article>
          <article className="kpi-card">
            <h3>totalPnl</h3>
            <strong>{fmtNum(responseData.totalPnl, 2)}</strong>
          </article>
          <article className="kpi-card">
            <h3>trialCount</h3>
            <strong>{asNumber(responseData.trialCount)}</strong>
          </article>
        </div>
      ) : null}

      <h3>Summary</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>strategy</th>
              <th>symbol</th>
              <th>trades</th>
              <th>win</th>
              <th>loss</th>
              <th>winRate</th>
              <th>returnPct</th>
              <th>pnl</th>
              <th>drawdown</th>
            </tr>
          </thead>
          <tbody>
            {results.length === 0 ? (
              <tr>
                <td colSpan={9}>暂无结果</td>
              </tr>
            ) : (
              results.map((row, idx) => (
                <tr key={`${row.symbol}-${idx}`}>
                  <td>{row.strategyName}</td>
                  <td>{row.symbol}</td>
                  <td>{asNumber(row.tradeCount)}</td>
                  <td>{asNumber(row.winCount)}</td>
                  <td>{asNumber(row.lossCount)}</td>
                  <td>{fmtNum(row.winRate, 4)}</td>
                  <td>{fmtNum(row.totalReturnPct, 4)}</td>
                  <td>{fmtNum(row.totalPnl, 2)}</td>
                  <td>{fmtNum(row.maxDrawdownPct, 4)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h3>盈利子表</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>strategy</th>
              <th>symbol</th>
              <th>pnl</th>
              <th>returnPct</th>
            </tr>
          </thead>
          <tbody>
            {profitable.length === 0 ? (
              <tr>
                <td colSpan={4}>暂无盈利策略</td>
              </tr>
            ) : (
              profitable.map((row, idx) => (
                <tr key={`${row.symbol}-profit-${idx}`}>
                  <td>{row.strategyName}</td>
                  <td>{row.symbol}</td>
                  <td>{fmtNum(row.totalPnl, 2)}</td>
                  <td>{fmtNum(row.totalReturnPct, 4)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {backtestMutation.data ? <pre>{JSON.stringify(backtestMutation.data, null, 2)}</pre> : null}
    </section>
  );
}