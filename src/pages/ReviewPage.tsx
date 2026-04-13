import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { postGateway } from "../lib/gatewayClient";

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

interface QuantIdItem {
  quantId?: string;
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

function resolveQuantIds(data: unknown): string[] {
  if (!data || typeof data !== "object") {
    return [];
  }
  const obj = data as Record<string, unknown>;
  const items = Array.isArray(obj.items)
    ? (obj.items as QuantIdItem[])
    : Array.isArray(obj.quantIds)
      ? (obj.quantIds as QuantIdItem[])
      : [];
  const set = new Set<string>();
  for (const item of items) {
    const id = String((item as Record<string, unknown>).quantId ?? "").trim();
    if (id) {
      set.add(id);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function ReviewPage() {
  const [quantId, setQuantId] = useState("");
  const [quantSearch, setQuantSearch] = useState("");
  const [quantOptions, setQuantOptions] = useState<string[]>([]);
  const [quantLoading, setQuantLoading] = useState(false);
  const [quantDropdownOpen, setQuantDropdownOpen] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [msg, setMsg] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  const [htmlFullscreen, setHtmlFullscreen] = useState(false);
  const quantRef = useRef<HTMLDivElement | null>(null);
  const htmlFrameRef = useRef<HTMLIFrameElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const filteredOptions = useMemo(() => {
    const keyword = quantSearch.trim().toLowerCase();
    if (!keyword) {
      return quantOptions.slice(0, 80);
    }
    return quantOptions.filter((id) => id.toLowerCase().includes(keyword)).slice(0, 80);
  }, [quantOptions, quantSearch]);

  useEffect(() => {
    const clickAway = (event: MouseEvent) => {
      if (!quantRef.current) {
        return;
      }
      if (!quantRef.current.contains(event.target as Node)) {
        setQuantDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", clickAway);
    return () => document.removeEventListener("mousedown", clickAway);
  }, []);

  useEffect(() => {
    const onChange = () => {
      setHtmlFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    let canceled = false;
    const load = async () => {
      setQuantLoading(true);
      try {
        const resp = await postGateway({
          serverName: "QuantSvr",
          method: "dc.quant.daily.review.quantid.list",
          content: {
            limit: 500,
          },
        });
        if (canceled) {
          return;
        }
        const ids = resolveQuantIds(resp?.data);
        setQuantOptions(ids);
      } catch (e) {
        if (!canceled) {
          setMsg(e instanceof Error ? e.message : "quantId 列表加载失败");
        }
      } finally {
        if (!canceled) {
          setQuantLoading(false);
        }
      }
    };
    load();
    return () => {
      canceled = true;
    };
  }, []);

  const effectiveQuantId = (quantId.trim() || quantSearch.trim());

  const generateMutation = useMutation({
    mutationFn: () => {
      if (!effectiveQuantId) {
        throw new Error("quantId 不能为空");
      }
      if (!date) {
        throw new Error("tradeDate 不能为空");
      }
      return postGateway({
        serverName: "QuantSvr",
        method: "dc.quant.daily.review.generate",
        content: {
          quantId: effectiveQuantId,
          tradeDate: date,
          syncBeforeGenerate: true,
        },
      });
    },
    onSuccess: (resp) => setMsg(resp.msg || "生成成功"),
    onError: (e: unknown) => setMsg(e instanceof Error ? e.message : "生成失败"),
  });

  const queryMutation = useMutation({
    mutationFn: () => {
      if (!effectiveQuantId) {
        throw new Error("quantId 不能为空");
      }
      if (!date) {
        throw new Error("tradeDate 不能为空");
      }
      return postGateway({
        serverName: "QuantSvr",
        method: "dc.quant.daily.review.query",
        content: {
          quantId: effectiveQuantId,
          tradeDate: date,
        },
      });
    },
    onSuccess: (resp) => setMsg(resp.msg || "查询成功"),
    onError: (e: unknown) => setMsg(e instanceof Error ? e.message : "查询失败"),
  });

  const review = useMemo(
    () => pickData(queryMutation.data?.data || generateMutation.data?.data),
    [queryMutation.data, generateMutation.data],
  );
  const parsedSummary = useMemo(() => parseJsonSummary(review.jsonContent), [review.jsonContent]);
  const isGenerating = generateMutation.isPending;
  const isQuerying = queryMutation.isPending;
  const isBusy = isGenerating || isQuerying;

  const copyText = async (text: string) => {
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopyMsg("已复制");
      setTimeout(() => setCopyMsg(""), 1200);
    } catch {
      setCopyMsg("复制失败");
      setTimeout(() => setCopyMsg(""), 1200);
    }
  };

  const toggleHtmlFullscreen = async () => {
    const frame = htmlFrameRef.current;
    if (!frame) {
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await frame.requestFullscreen();
    } catch {
      // ignore
    }
  };

  const openDatePicker = () => {
    const input = dateInputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!input) {
      return;
    }
    try {
      if (typeof input.showPicker === "function") {
        input.showPicker();
        return;
      }
    } catch {
      // fallback below
    }
    input.focus();
    input.click();
  };

  return (
    <section className="panel">
      {isBusy ? <div className="panel-progress" /> : null}
      <h2>复盘中心</h2>
      <p className="lead">支持生成复盘，并下载显示 JSON/HTML 复盘文件内容。</p>

      <div className="form-grid">
        <label>
          quantId
          <div className="search-select" ref={quantRef}>
            <input
              value={quantSearch}
              onChange={(e) => {
                setQuantSearch(e.target.value);
                setQuantId("");
                setQuantDropdownOpen(true);
              }}
              onFocus={() => setQuantDropdownOpen(true)}
              placeholder={quantLoading ? "quantId 列表加载中..." : "输入并从下拉中选择 quantId"}
            />
            {quantDropdownOpen ? (
              <div className="search-select-menu">
                {filteredOptions.length > 0 ? (
                  filteredOptions.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`search-select-option ${id === effectiveQuantId ? "selected" : ""}`}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        setQuantId(id);
                        setQuantSearch(id);
                        setQuantDropdownOpen(false);
                      }}
                    >
                      {id}
                    </button>
                  ))
                ) : (
                  <div className="search-select-empty">无匹配 quantId</div>
                )}
              </div>
            ) : null}
          </div>
        </label>
        <label className="review-date-field">
          tradeDate
          <div className="review-date-wrap">
            <input
              ref={dateInputRef}
              className="review-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <button
              type="button"
              className="review-date-trigger"
              onClick={openDatePicker}
              aria-label="打开日期选择器"
            >
              <svg viewBox="0 0 24 24" className="review-date-trigger-icon" aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </button>
          </div>
        </label>
      </div>

      <div className="actions">
        <button className="btn-primary" onClick={() => queryMutation.mutate()} disabled={isBusy}>
          <span className="btn-inline">
            {isQuerying ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {isQuerying ? "下载中..." : "下载并显示复盘"}
          </span>
        </button>
      </div>

      {msg ? <p className="lead">状态：{msg}</p> : null}

      {review.jsonExists !== undefined || review.htmlExists !== undefined ? (
        <div className="kpi-grid">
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

      {review.htmlContent ? (
        <div className="panel" style={{ marginTop: 12 }}>
          <h3 className="review-html-title">
            HTML 预览
            <button
              type="button"
              className="btn-primary review-html-open-btn"
              onClick={toggleHtmlFullscreen}
            >
              {htmlFullscreen ? "退出全屏" : "全屏打开"}
            </button>
          </h3>
          <iframe
            title="daily-review-html"
            className="review-html-frame"
            ref={htmlFrameRef}
            srcDoc={review.htmlContent}
            style={{
              width: "100%",
              minHeight: htmlFullscreen ? "100vh" : 1260,
              border: "1px solid rgba(124, 199, 255, 0.2)",
              borderRadius: 10,
              background: "#05070a",
            }}
          />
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
          <details className="raw-panel">
            <summary>
              JSON 总结（点击展开）
              <button
                type="button"
                className="json-copy-mini-btn"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  copyText(JSON.stringify(parsedSummary, null, 2));
                }}
              >
                复制
              </button>
              {copyMsg ? <span className="copy-hint">{copyMsg}</span> : null}
            </summary>
            <pre>{JSON.stringify(parsedSummary, null, 2)}</pre>
          </details>
        </div>
      ) : null}

      {queryMutation.data ? (
        <details className="raw-panel" style={{ marginTop: 12 }}>
          <summary>接口返回 JSON（点击展开）</summary>
          <pre>{JSON.stringify(queryMutation.data, null, 2)}</pre>
        </details>
      ) : null}
    </section>
  );
}
