import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { WorkbenchModal } from "../components/WorkbenchModal";
import { strategyGenerateFormSchema, type StrategyGenerateForm } from "../lib/zodSchemas";
import { postGateway } from "../lib/gatewayClient";
import { useI18n } from "../lib/i18n";
import { NeonSelect } from "../components/NeonSelect";

interface GenerateResult {
  generationTaskId?: string;
  candidateId?: string;
  strategyName?: string;
  strategyVersion?: string;
  compileStatus?: string;
  artifactUri?: string;
  entryClass?: string;
  backtestTaskId?: string;
  message?: string;
}

interface RuntimeSummary {
  generationStatus: string;
  candidateStatus: string;
  backtestTaskStatus: string;
  backtestResultCount: number;
  finished: boolean;
}

interface BacktestResultRow {
  sid?: string;
  run_time?: string;
  symbol?: string;
  text?: string;
  trade_count?: number | string;
  win_rate?: number | string;
  total_pnl?: number | string;
  max_drawdown_pct?: number | string;
  payload?: string;
  fit_payload?: string;
}

const SCENE_CODES = ["range", "trend", "channel"] as const;
const PROVIDER_CODES = ["deepseek", "chatgpt"] as const;

const STORAGE_FORM_KEY = "strategy.generate.form.v1";
const STORAGE_RESP_KEY = "strategy.generate.response.v1";

const defaults: StrategyGenerateForm = {
  sourceType: "MANUAL",
  scene: "range",
  provider: "deepseek",
  description: "",
};

function loadForm(): StrategyGenerateForm {
  try {
    const raw = sessionStorage.getItem(STORAGE_FORM_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<StrategyGenerateForm>;
    return { ...defaults, ...parsed, sourceType: "MANUAL" };
  } catch {
    return defaults;
  }
}

function loadResponse(): unknown {
  try {
    const raw = sessionStorage.getItem(STORAGE_RESP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function toResult(data: unknown): GenerateResult {
  if (!data || typeof data !== "object") {
    return {};
  }
  const obj = data as Record<string, unknown>;
  return {
    generationTaskId: String(obj.generationTaskId ?? ""),
    candidateId: String(obj.candidateId ?? ""),
    strategyName: String(obj.strategyName ?? ""),
    strategyVersion: String(obj.strategyVersion ?? ""),
    compileStatus: String(obj.compileStatus ?? ""),
    artifactUri: String(obj.artifactUri ?? ""),
    entryClass: String(obj.entryClass ?? ""),
    backtestTaskId: String(obj.backtestTaskId ?? ""),
    message: String(obj.message ?? ""),
  };
}

function toStatusTone(status?: string): "ok" | "warn" | "bad" {
  const s = (status ?? "").toLowerCase();
  if (s.includes("success") || s.includes("ok") || s.includes("pass") || s.includes("compiled") || s.includes("done") || s.includes("finished")) {
    return "ok";
  }
  if (s.includes("pending") || s.includes("running") || s.includes("queue") || s.includes("building")) {
    return "warn";
  }
  return "bad";
}

function toStatusI18nKey(status?: string): "strategy.status.success" | "strategy.status.pending" | "strategy.status.failed" | "strategy.status.unknown" {
  const s = (status ?? "").toLowerCase();
  if (!s) {
    return "strategy.status.unknown";
  }
  if (s.includes("success") || s.includes("ok") || s.includes("pass") || s.includes("compiled")) {
    return "strategy.status.success";
  }
  if (s.includes("pending") || s.includes("running") || s.includes("queue") || s.includes("building")) {
    return "strategy.status.pending";
  }
  if (s.includes("fail") || s.includes("error")) {
    return "strategy.status.failed";
  }
  return "strategy.status.unknown";
}

function toNum(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function fmt(value: unknown, digits = 4): string {
  return toNum(value).toFixed(digits);
}

function parseJsonObj(text: unknown): Record<string, unknown> | null {
  if (!text || typeof text !== "string") {
    return null;
  }
  const raw = text.trim();
  if (!raw) {
    return null;
  }
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? (obj as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function toParamsObj(row: BacktestResultRow): Record<string, unknown> | null {
  return parseJsonObj(row.payload) || parseJsonObj(row.fit_payload);
}

function paramsPreview(row: BacktestResultRow): string {
  const obj = toParamsObj(row);
  if (!obj) {
    return "";
  }
  const entries = Object.entries(obj).slice(0, 4);
  return entries.map(([k, v]) => `${k}=${String(v)}`).join(", ");
}

export function StrategyGeneratePage() {
  const { t } = useI18n();
  const [form, setForm] = useState<StrategyGenerateForm>(() => loadForm());
  const [error, setError] = useState<string>("");
  const [rawOpen, setRawOpen] = useState(false);
  const [copyHint, setCopyHint] = useState("");
  const [savedResponse, setSavedResponse] = useState<unknown>(() => loadResponse());
  const [backtestTaskStatus, setBacktestTaskStatus] = useState("");
  const [statusChangeText, setStatusChangeText] = useState("");
  const [runtimeSummary, setRuntimeSummary] = useState<RuntimeSummary | null>(null);
  const [runtimeResults, setRuntimeResults] = useState<BacktestResultRow[]>([]);
  const prevBacktestTaskStatusRef = useRef("");
  const navigate = useNavigate();

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_FORM_KEY, JSON.stringify(form));
    } catch {
      // ignore
    }
  }, [form]);

  useEffect(() => {
    try {
      if (savedResponse == null) {
        sessionStorage.removeItem(STORAGE_RESP_KEY);
      } else {
        sessionStorage.setItem(STORAGE_RESP_KEY, JSON.stringify(savedResponse));
      }
    } catch {
      // ignore
    }
  }, [savedResponse]);

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = strategyGenerateFormSchema.parse(form);
      return postGateway({
        serverName: "INDSvr",
        method: "dc.ind.strategy.candidate.generate",
        content: {
          sourceType: parsed.sourceType,
          scene: parsed.scene,
          provider: parsed.provider,
          description: parsed.description,
        },
      });
    },
    onMutate: () => {
      setSavedResponse(null);
      setRawOpen(false);
      setCopyHint("");
      setError("");
      setRuntimeSummary(null);
      setRuntimeResults([]);
      setBacktestTaskStatus("");
      setStatusChangeText("");
      prevBacktestTaskStatusRef.current = "";
    },
    onError: (e: unknown) => {
      setError(e instanceof Error ? e.message : t("strategy.submitFail"));
      setRawOpen(true);
    },
    onSuccess: (resp) => {
      setError("");
      setCopyHint("");
      setRawOpen(false);
      setSavedResponse(resp);
      setRuntimeSummary(null);
      setRuntimeResults([]);
    },
  });

  const isPending = mutation.isPending;

  const setField = <K extends keyof StrategyGenerateForm>(key: K, value: StrategyGenerateForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const displayResponse = mutation.data ?? savedResponse;
  const responseData =
    displayResponse && typeof displayResponse === "object"
      ? (displayResponse as { data?: unknown }).data
      : undefined;

  const result = useMemo(() => toResult(responseData), [responseData]);
  const statusTone = toStatusTone(result.compileStatus);
  const statusText = t(toStatusI18nKey(result.compileStatus));
  const backtestTone = toStatusTone(backtestTaskStatus);

  useEffect(() => {
    const taskId = result.backtestTaskId?.trim() || "";
    if (!taskId) {
      setBacktestTaskStatus("");
      setStatusChangeText("");
      setRuntimeSummary(null);
      setRuntimeResults([]);
      prevBacktestTaskStatusRef.current = "";
      return;
    }

    let stopped = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let rounds = 0;

    const isFinal = (status: string) => {
      const s = status.toUpperCase();
      return s === "DONE" || s === "SUCCESS" || s === "FAILED" || s === "FINISHED" || s === "CANCELLED";
    };

    const pullStatus = async () => {
      rounds += 1;
      try {
        const resp = await postGateway({
          serverName: "INDSvr",
          method: "dc.ind.strategy.candidate.status.query",
          content: {
            backtestTaskId: taskId,
            strategyName: result.strategyName || undefined,
            strategyVersion: result.strategyVersion || undefined,
            backtestResultLimit: 100,
          },
        });
        if (stopped) {
          return;
        }
        const data = (resp?.data ?? {}) as Record<string, unknown>;
        const summary = (data.summary ?? {}) as Record<string, unknown>;
        const backtestTask = (data.backtestTask ?? {}) as Record<string, unknown>;
        const rows = Array.isArray(data.backtestResults) ? (data.backtestResults as BacktestResultRow[]) : [];

        const nextStatus = String(backtestTask.status ?? summary.backtestTaskStatus ?? "").trim().toUpperCase();
        if (!nextStatus) {
          return;
        }

        setRuntimeSummary({
          generationStatus: String(summary.generationStatus ?? "-"),
          candidateStatus: String(summary.candidateStatus ?? "-"),
          backtestTaskStatus: String(summary.backtestTaskStatus ?? nextStatus),
          backtestResultCount: Number(summary.backtestResultCount ?? 0),
          finished: Boolean(summary.finished),
        });
        setRuntimeResults(rows);
        setBacktestTaskStatus(nextStatus);

        const prev = prevBacktestTaskStatusRef.current;
        if (prev && prev !== nextStatus) {
          const now = new Date();
          const hh = String(now.getHours()).padStart(2, "0");
          const mm = String(now.getMinutes()).padStart(2, "0");
          const ss = String(now.getSeconds()).padStart(2, "0");
          setStatusChangeText(`${prev} -> ${nextStatus} (${hh}:${mm}:${ss})`);
        }
        prevBacktestTaskStatusRef.current = nextStatus;

        if (isFinal(nextStatus) || rounds >= 30) {
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
        }
      } catch {
        // 状态拉取失败时保持静默，不影响主流程。
      }
    };

    pullStatus();
    timer = setInterval(pullStatus, 6000);

    return () => {
      stopped = true;
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [result.backtestTaskId, result.strategyName, result.strategyVersion]);

  const copyText = async (text: string) => {
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopyHint(t("strategy.copy.ok"));
      setTimeout(() => setCopyHint(""), 1200);
    } catch {
      setCopyHint(t("strategy.copy.fail"));
      setTimeout(() => setCopyHint(""), 1200);
    }
  };

  return (
    <section className="panel">
      {isPending ? <div className="panel-progress" /> : null}
      <h2>{t("strategy.title")}</h2>
      <p className="lead">{t("strategy.lead")}</p>

      <div className="form-grid">
        <label>
          {t("strategy.sourceType")}
          <input value={t("strategy.sourceType.manual")} disabled />
        </label>

        <label>
          {t("strategy.scene")}
          <NeonSelect
            value={form.scene}
            onChange={(v) => setField("scene", v as StrategyGenerateForm["scene"])}
            options={[
              { value: SCENE_CODES[0], label: t("strategy.scene.range"), tone: "range" },
              { value: SCENE_CODES[1], label: t("strategy.scene.trend"), tone: "trend" },
              { value: SCENE_CODES[2], label: t("strategy.scene.channel"), tone: "channel" },
            ]}
          />
        </label>

        <label>
          {t("strategy.provider")}
          <NeonSelect
            value={form.provider}
            onChange={(v) => setField("provider", v)}
            options={[
              { value: PROVIDER_CODES[0], label: "deepseek", tone: "provider" },
              { value: PROVIDER_CODES[1], label: "chatgpt", tone: "provider" },
            ]}
          />
        </label>
      </div>

      <label>
        {t("strategy.manualContent")}
        <textarea
          value={form.description}
          onChange={(e) => setField("description", e.target.value)}
          rows={8}
          placeholder={t("strategy.placeholder")}
        />
      </label>

      <div className="actions">
        <button className="btn-primary" onClick={() => mutation.mutate()} disabled={isPending}>
          <span className="btn-inline">
            {isPending ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {isPending ? t("strategy.processing") : t("strategy.submit")}
          </span>
        </button>
        <button onClick={() => setForm(defaults)} type="button" disabled={isPending}>
          {t("strategy.reset")}
        </button>
      </div>

      {isPending ? <p className="lead request-state">{t("strategy.inProgress")}</p> : null}
      {displayResponse ? (
        <>
          {result.message ? <p className="result-message">{result.message}</p> : null}

          <div className="runtime-panel">
            <h3>{t("strategy.runtime.title")}</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("strategy.runtime.source")}</th>
                    <th>ID / Version</th>
                    <th>{t("strategy.runtime.status")}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t("strategy.runtime.generationTask")}</td>
                    <td className="source-id">{result.generationTaskId || "-"}</td>
                    <td>
                      <span className={`status-chip ${toStatusTone(runtimeSummary?.generationStatus || "")}`}>
                        {runtimeSummary?.generationStatus || "-"}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td>{t("strategy.runtime.candidate")}</td>
                    <td className="source-id">{result.candidateId || "-"}</td>
                    <td>
                      <span className={`status-chip ${toStatusTone(runtimeSummary?.candidateStatus || "")}`}>
                        {runtimeSummary?.candidateStatus || "-"}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td>{t("strategy.runtime.backtestTask")}</td>
                    <td className="source-id">{result.backtestTaskId || "-"}</td>
                    <td>
                      <span className={`status-chip ${backtestTone}`}>
                        <span className={`task-dot ${backtestTone}`} />
                        {backtestTaskStatus || runtimeSummary?.backtestTaskStatus || "-"}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td>{t("strategy.field.strategyVersion")}</td>
                    <td className="source-id">{result.strategyVersion || "-"}</td>
                    <td>
                      <span className={`status-chip ${statusTone}`} title={`${statusText} (${result.compileStatus || "-"})`}>
                        {result.compileStatus || "-"}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td>{t("strategy.runtime.finished")}</td>
                    <td className="source-id">-</td>
                    <td>{runtimeSummary ? String(runtimeSummary.finished) : "-"}</td>
                  </tr>
                  <tr>
                    <td>{t("strategy.runtime.resultCount")}</td>
                    <td className="source-id">-</td>
                    <td>{runtimeSummary ? runtimeSummary.backtestResultCount : 0}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {runtimeResults.length > 0 ? (
            <div className="runtime-panel">
              <h3>{t("strategy.runtime.resultTable.title")}</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("strategy.runtime.col.sid")}</th>
                      <th>{t("strategy.runtime.col.runTime")}</th>
                      <th>{t("strategy.runtime.col.symbol")}</th>
                      <th>{t("strategy.runtime.col.text")}</th>
                      <th>{t("strategy.runtime.col.trades")}</th>
                      <th>{t("strategy.runtime.col.winRate")}</th>
                      <th>{t("strategy.runtime.col.pnl")}</th>
                      <th>{t("strategy.runtime.col.drawdown")}</th>
                      <th>{t("strategy.runtime.col.params")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runtimeResults.map((row, idx) => (
                      <tr key={`${row.sid || "sid"}-${idx}`}>
                        <td>{row.sid || "-"}</td>
                        <td>{row.run_time || "-"}</td>
                        <td>{row.symbol || "-"}</td>
                        <td>{row.text || "-"}</td>
                        <td>{toNum(row.trade_count)}</td>
                        <td>{fmt(row.win_rate, 4)}</td>
                        <td>{fmt(row.total_pnl, 2)}</td>
                        <td>{fmt(row.max_drawdown_pct, 4)}</td>
                        <td>
                          {toParamsObj(row) ? (
                            <details>
                              <summary>{t("strategy.runtime.params.view")}</summary>
                              <div className="params-preview">{paramsPreview(row)}</div>
                              <pre>{JSON.stringify(toParamsObj(row), null, 2)}</pre>
                            </details>
                          ) : (
                            t("strategy.runtime.params.none")
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : runtimeSummary ? (
            <p className="lead">{t("strategy.runtime.resultTable.empty")}</p>
          ) : null}

          <div className="result-actions">
            <button
              type="button"
              disabled={!result.backtestTaskId}
              onClick={() => result.backtestTaskId && navigate(`/backtest/${result.backtestTaskId}`)}
            >
              {t("strategy.jumpBacktest")}
            </button>
            {statusChangeText ? <span className="status-change-hint">{statusChangeText}</span> : null}
            {copyHint ? <span className="copy-hint">{copyHint}</span> : null}
          </div>

          <details className="raw-panel" open={rawOpen}>
            <summary>{t("strategy.rawResponse")}</summary>
            <pre>{JSON.stringify(displayResponse, null, 2)}</pre>
          </details>
        </>
      ) : null}

      <WorkbenchModal open={Boolean(error)} title="错误提示" width="medium" onClose={() => setError("")}>
        <div className="reason" style={{ marginTop: 0 }}>{error}</div>
      </WorkbenchModal>
    </section>
  );
}
