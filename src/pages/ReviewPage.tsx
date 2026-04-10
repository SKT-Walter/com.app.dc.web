import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { postGateway } from "../lib/gatewayClient";
import { NeonSelect } from "../components/NeonSelect";

interface DailyReviewData {
  quantId?: string;
  tradeDate?: string;
  syncBeforeGenerate?: boolean;
  dailyReviewPath?: string;
  jsonFile?: string;
  htmlFile?: string;
  jsonExists?: boolean;
  htmlExists?: boolean;
  jsonContent?: string;
  htmlContent?: string;
}

function pickData(data: unknown): DailyReviewData {
  if (!data || typeof data !== "object") {
    return {};
  }
  const row = data as Record<string, unknown>;
  return {
    quantId: String(row.quantId ?? ""),
    tradeDate: String(row.tradeDate ?? ""),
    syncBeforeGenerate: Boolean(row.syncBeforeGenerate),
    dailyReviewPath: String(row.dailyReviewPath ?? ""),
    jsonFile: String(row.jsonFile ?? ""),
    htmlFile: String(row.htmlFile ?? ""),
    jsonExists: Boolean(row.jsonExists),
    htmlExists: Boolean(row.htmlExists),
    jsonContent: String(row.jsonContent ?? ""),
    htmlContent: String(row.htmlContent ?? ""),
  };
}

function parseJsonSummary(raw: string | undefined): Record<string, unknown> | null {
  if (!raw || !raw.trim()) {
    return null;
  }
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object") {
      return obj as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function ReviewPage() {
  const [quantId, setQuantId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [syncBeforeGenerate, setSyncBeforeGenerate] = useState(true);
  const [msg, setMsg] = useState("");

  const generateMutation = useMutation({
    mutationFn: () => {
      if (!quantId.trim()) {
        throw new Error("quantId 不能为空");
      }
      if (!date) {
        throw new Error("tradeDate 不能为空");
      }
      return postGateway({
        serverName: "QuantSvr",
        method: "dc.quant.daily.review.generate",
        content: {
          quantId: quantId.trim(),
          tradeDate: date,
          syncBeforeGenerate,
        },
      });
    },
    onSuccess: (resp) => setMsg(resp.msg || "生成成功"),
    onError: (e: unknown) => setMsg(e instanceof Error ? e.message : "生成失败"),
  });

  const queryMutation = useMutation({
    mutationFn: () => {
      if (!quantId.trim()) {
        throw new Error("quantId 不能为空");
      }
      if (!date) {
        throw new Error("tradeDate 不能为空");
      }
      return postGateway({
        serverName: "QuantSvr",
        method: "dc.quant.daily.review.query",
        content: {
          quantId: quantId.trim(),
          tradeDate: date,
        },
      });
    },
    onSuccess: (resp) => setMsg(resp.msg || "查询成功"),
    onError: (e: unknown) => setMsg(e instanceof Error ? e.message : "查询失败"),
  });

  const review = useMemo(() => pickData(queryMutation.data?.data || generateMutation.data?.data), [queryMutation.data, generateMutation.data]);
  const parsedSummary = useMemo(() => parseJsonSummary(review.jsonContent), [review.jsonContent]);

  return (
    <section className="panel">
      <h2>复盘中心</h2>
      <p className="lead">支持生成复盘，并下载显示 JSON/HTML 复盘文件内容。</p>

      <div className="form-grid">
        <label>
          quantId
          <input value={quantId} onChange={(e) => setQuantId(e.target.value)} placeholder="你的量化实例ID" />
        </label>
        <label>
          tradeDate
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          syncBeforeGenerate
          <NeonSelect
            value={String(syncBeforeGenerate)}
            onChange={(v) => setSyncBeforeGenerate(v === "true")}
            options={[
              { value: "true", label: "true", tone: "provider" },
              { value: "false", label: "false", tone: "default" },
            ]}
          />
        </label>
      </div>

      <div className="actions">
        <button className="btn-primary" onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
          生成复盘
        </button>
        <button onClick={() => queryMutation.mutate()} disabled={queryMutation.isPending}>
          下载并显示复盘
        </button>
      </div>

      {msg ? <p className="lead">状态：{msg}</p> : null}

      {(review.quantId || review.tradeDate) ? (
        <div className="kpi-grid">
          <article className="kpi-card">
            <h3>quantId</h3>
            <strong>{review.quantId || "-"}</strong>
          </article>
          <article className="kpi-card">
            <h3>tradeDate</h3>
            <strong>{review.tradeDate || "-"}</strong>
          </article>
          <article className="kpi-card">
            <h3>jsonExists</h3>
            <strong>{String(review.jsonExists ?? false)}</strong>
          </article>
          <article className="kpi-card">
            <h3>htmlExists</h3>
            <strong>{String(review.htmlExists ?? false)}</strong>
          </article>
        </div>
      ) : null}

      {review.dailyReviewPath ? (
        <div className="panel" style={{ marginTop: 12 }}>
          <h3>文件路径</h3>
          <p className="lead">{review.dailyReviewPath}</p>
          <p className="lead">JSON：{review.jsonFile || "-"}</p>
          <p className="lead">HTML：{review.htmlFile || "-"}</p>
        </div>
      ) : null}

      {parsedSummary ? (
        <div className="panel" style={{ marginTop: 12 }}>
          <h3>JSON 总结</h3>
          <pre>{JSON.stringify(parsedSummary, null, 2)}</pre>
        </div>
      ) : null}

      {review.htmlContent ? (
        <div className="panel" style={{ marginTop: 12 }}>
          <h3>HTML 预览</h3>
          <iframe title="daily-review-html" srcDoc={review.htmlContent} style={{ width: "100%", minHeight: 420, border: "1px solid rgba(124, 199, 255, 0.2)", borderRadius: 10, background: "#05070a" }} />
        </div>
      ) : null}

      {queryMutation.data ? <pre>{JSON.stringify(queryMutation.data, null, 2)}</pre> : null}
    </section>
  );
}