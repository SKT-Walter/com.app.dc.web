import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  fetchLiveSelectionDetail,
  fetchLiveSelectionList,
  fetchLiveStrategyList,
  offlineLiveStrategy,
  onlineLiveStrategy,
} from "../../lib/workbenchApi";

type SelectionRow = {
  symbol: string;
  text: string;
  scene: string;
  structure: string;
  confirmation: string;
  risk: string;
  sceneTime: string;
  strategyName: string;
  strategyVersion: string;
  selectionTime: string;
  decision: string;
  reason: string;
  todaySignalCount: string;
  todayOrderCount: string;
  todayTradeCount: string;
  todayPnl: string;
};

type LiveStrategyRow = {
  id: string;
  strategyName: string;
  strategyVersion: string;
  symbolScope: string;
  textScope: string;
  scene: string;
  status: string;
  effectiveTime: string;
  retireTime: string;
  source: string;
  todaySignalCount?: string;
  todayOrderCount?: string;
  todayTradeCount?: string;
  todayPnl?: string;
  latestSignalTime?: string;
  latestSignalAction?: string;
  latestSignalSummary?: string;
};

type LiveLlmOverview = {
  sceneCallTotal: number;
  sceneSuccessTotal: number;
  sceneFailTotal: number;
  selectionCallTotal: number;
  selectionSuccessTotal: number;
  selectionFailTotal: number;
};

function humanDecision(value: string) {
  if (!value) return "-";
  if (value === "NO_TRADE") return "暂不交易";
  if (value === "WATCH") return "继续观察";
  if (value === "SELECT") return "已选中";
  return value;
}

function humanStatus(value: string) {
  if (!value) return "-";
  if (value === "ACTIVE") return "已上线";
  if (value === "OFFLINE") return "已下线";
  return value;
}

function humanScene(value: string) {
  const scene = String(value ?? "").trim().toLowerCase();
  if (!scene) return "-";
  if (scene === "trend") return "趋势";
  if (scene === "range") return "震荡";
  if (scene === "channel") return "通道";
  return value;
}

function sanitizeDisplayTime(value?: string) {
  const text = String(value ?? "").trim();
  if (!text || text.startsWith("1970-01-01")) return "";
  return text;
}

function textOrDash(value?: string) {
  return value && value.trim() ? value : "-";
}

function formatCompactNumber(value?: string) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "-";
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(6).replace(/\.?0+$/, "");
}

export function WorkbenchLivePage() {
  const liveColumns = useResizableColumns([180, 110, 160, 110, 120, 110, 360, 360, 190, 190, 130, 110], 100);
  const [selections, setSelections] = useState<SelectionRow[]>([]);
  const [liveRows, setLiveRows] = useState<LiveStrategyRow[]>([]);
  const [llmOverview, setLlmOverview] = useState<LiveLlmOverview | null>(null);
  const [message, setMessage] = useState("");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadData = () => {
      fetchLiveSelectionList({ text: "15m", limit: 50 })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setSelections(
            items.map((item: any) => ({
              symbol: String(item.symbol ?? ""),
              text: String(item.text ?? ""),
              scene: String(item.sceneAnalysis?.scene ?? item.scene ?? ""),
              structure: String(item.sceneAnalysis?.h1Structure ?? item.sceneAnalysis?.structure ?? "-"),
              confirmation: String(item.sceneAnalysis?.m15Confirmation ?? item.sceneAnalysis?.confidence ?? "-"),
              risk: String(item.sceneAnalysis?.riskLevel ?? item.sceneAnalysis?.risk ?? "-"),
              sceneTime: sanitizeDisplayTime(String(item.sceneAnalysis?.runTime ?? "")),
              strategyName: String(item.selection?.strategyName ?? ""),
              strategyVersion: String(item.selection?.strategyVersion ?? ""),
              selectionTime: sanitizeDisplayTime(String(item.selection?.selectionTime ?? "")),
              decision: String(item.selection?.decision ?? ""),
              reason: String(item.selection?.reason ?? item.sceneAnalysis?.reason ?? ""),
              todaySignalCount: String(item.todaySignalCount ?? "-"),
              todayOrderCount: String(item.todayOrderCount ?? "-"),
              todayTradeCount: String(item.todayTradeCount ?? "-"),
              todayPnl: formatCompactNumber(String(item.todayPnl ?? "0")),
            })),
          );
          if (data?.llmOverview) {
            setLlmOverview({
              sceneCallTotal: Number(data.llmOverview.sceneCallTotal ?? 0),
              sceneSuccessTotal: Number(data.llmOverview.sceneSuccessTotal ?? 0),
              sceneFailTotal: Number(data.llmOverview.sceneFailTotal ?? 0),
              selectionCallTotal: Number(data.llmOverview.selectionCallTotal ?? 0),
              selectionSuccessTotal: Number(data.llmOverview.selectionSuccessTotal ?? 0),
              selectionFailTotal: Number(data.llmOverview.selectionFailTotal ?? 0),
            });
          } else {
            setLlmOverview(null);
          }
        })
        .catch((error: any) => {
          if (!cancelled) {
            setMessage(`当前实盘选择获取失败：${error?.message || "unknown error"}`);
          }
        });

      fetchLiveStrategyList({ limit: 200 })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setLiveRows(
            items.map((item: any) => ({
              id: String(item.id ?? ""),
              strategyName: String(item.strategyName ?? ""),
              strategyVersion: String(item.strategyVersion ?? ""),
              symbolScope: String(item.symbolScope ?? item.symbol ?? ""),
              textScope: String(item.textScope ?? item.text ?? ""),
              scene: String(item.scene ?? ""),
              status: String(item.status ?? ""),
              effectiveTime: sanitizeDisplayTime(String(item.effectiveTime ?? item.createdAt ?? "")),
              retireTime: sanitizeDisplayTime(String(item.retireTime ?? item.offlineTime ?? "")),
              source: String(item.source ?? ""),
              todaySignalCount: item.todaySignalCount != null ? String(item.todaySignalCount) : "-",
              todayOrderCount: item.todayOrderCount != null ? String(item.todayOrderCount) : "-",
              todayTradeCount: item.todayTradeCount != null ? String(item.todayTradeCount) : "-",
              todayPnl: item.todayPnl != null ? formatCompactNumber(String(item.todayPnl)) : "-",
              latestSignalTime: sanitizeDisplayTime(String(item.latestSignalTime ?? "")),
              latestSignalAction: String(item.latestSignalAction ?? ""),
              latestSignalSummary: String(item.latestSignalSummary ?? ""),
            })),
          );
        })
        .catch((error: any) => {
          if (!cancelled) {
            setMessage(`当前运行实盘策略获取失败：${error?.message || "unknown error"}`);
          }
        });
    };

    loadData();
    const timer = window.setInterval(loadData, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const fallbackLlmStats = useMemo(() => {
    const total = selections.length;
    const sceneSuccess = selections.filter((item) => !!item.scene).length;
    const selectionSuccess = selections.filter((item) => !!item.strategyName || !!item.decision).length;
    return {
      scene: { total, success: sceneSuccess, fail: Math.max(0, total - sceneSuccess) },
      selection: { total, success: selectionSuccess, fail: Math.max(0, total - selectionSuccess) },
    };
  }, [selections]);

  const llmStats = llmOverview
    ? {
        scene: {
          total: llmOverview.sceneCallTotal,
          success: llmOverview.sceneSuccessTotal,
          fail: llmOverview.sceneFailTotal,
        },
        selection: {
          total: llmOverview.selectionCallTotal,
          success: llmOverview.selectionSuccessTotal,
          fail: llmOverview.selectionFailTotal,
        },
      }
    : fallbackLlmStats;

  async function openSelectionDetail(symbol: string, text: string, mode: "scene" | "selection" | "detail") {
    setDetailTitle(`${symbol} ${text} - ${mode === "scene" ? "场景内容" : mode === "selection" ? "策略内容" : "选择详情"}`);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const data = await fetchLiveSelectionDetail({ symbol, text });
      if (mode === "scene") {
        setDetailContent(String(data?.sceneAnalysis?.promptText ?? data?.sceneAnalysis?.reason ?? "暂无场景内容"));
      } else if (mode === "selection") {
        setDetailContent(String(data?.selection?.payloadJson ?? data?.selection?.reason ?? "暂无策略内容"));
      } else {
        const payload = {
          symbol,
          text,
          sceneAnalysis: data?.sceneAnalysis ?? {},
          selection: data?.selection ?? {},
          activeLiveRows: data?.activeLiveRows ?? [],
        };
        setDetailContent(JSON.stringify(payload, null, 2));
      }
    } catch (error: any) {
      setDetailContent(`内容获取失败：${error?.message || "unknown error"}`);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleOnline(row: LiveStrategyRow) {
    try {
      await onlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbolScope,
        text: row.textScope,
      });
      setMessage(`已提交上线请求：${row.strategyName} ${row.strategyVersion}`);
    } catch (error: any) {
      setMessage(`上线失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleOffline(row: LiveStrategyRow) {
    try {
      await offlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbolScope,
        text: row.textScope,
      });
      setMessage(`已提交下线请求：${row.strategyName} ${row.strategyVersion}`);
    } catch (error: any) {
      setMessage(`下线失败：${error?.message || "unknown error"}`);
    }
  }

  function closeModal() {
    setDetailTitle("");
    setDetailContent("");
    setDetailLoading(false);
  }

  return (
    <section className="section active">
      <div className="card">
        <h2>当前实盘选择</h2>
        {message ? <div className="guide">{message}</div> : null}

        <div className="llm-status-grid">
          <div className="llm-note">
            <strong>场景选择</strong>
            <div className="quick">
              <span className="tag green">状态正常</span>
              <span className="tag blue">今日调用：{llmStats.scene.total}</span>
              <span className="tag green">成功：{llmStats.scene.success}</span>
              <span className="tag orange">失败：{llmStats.scene.fail}</span>
            </div>
          </div>
          <div className="llm-note">
            <strong>策略选择</strong>
            <div className="quick">
              <span className="tag green">状态正常</span>
              <span className="tag blue">今日调用：{llmStats.selection.total}</span>
              <span className="tag green">成功：{llmStats.selection.success}</span>
              <span className="tag orange">失败：{llmStats.selection.fail}</span>
            </div>
          </div>
        </div>

        <div className="live-list">
          {selections.map((row) => (
            <article key={`${row.symbol}-${row.text}`} className="live-item">
              <div className="live-head">
                <div>
                  <div className="live-title">{row.symbol}</div>
                  <div className="live-sub">
                    {row.text} / {humanScene(row.scene)}
                  </div>
                </div>
                <div className="strategy-row-actions">
                  <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text, "detail")}>
                    查看详情
                  </button>
                </div>
              </div>

              <div className="live-grid live-grid-four">
                <div className="live-block">
                  <h4>场景选择</h4>
                  <div className="kv">
                    <span>场景</span>
                    <b>{humanScene(row.scene)}</b>
                  </div>
                  <div className="kv">
                    <span>结构</span>
                    <b>{textOrDash(row.structure)}</b>
                  </div>
                  <div className="kv">
                    <span>确认</span>
                    <b>{textOrDash(row.confirmation)}</b>
                  </div>
                  <div className="kv">
                    <span>时间</span>
                    <b>{textOrDash(row.sceneTime)}</b>
                  </div>
                  <div className="actions compact">
                    <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text, "scene")}>
                      查看内容
                    </button>
                  </div>
                </div>

                <div className="live-block">
                  <h4>策略选择</h4>
                  <div className="kv">
                    <span>策略</span>
                    <b>{[row.strategyName, row.strategyVersion].filter(Boolean).join(" ") || "-"}</b>
                  </div>
                  <div className="kv">
                    <span>动作</span>
                    <b>{humanDecision(row.decision)}</b>
                  </div>
                  <div className="kv">
                    <span>风险</span>
                    <b>{textOrDash(row.risk)}</b>
                  </div>
                  <div className="kv">
                    <span>时间</span>
                    <b>{textOrDash(row.selectionTime)}</b>
                  </div>
                  <div className="actions compact">
                    <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text, "selection")}>
                      查看内容
                    </button>
                  </div>
                </div>

                <div className="live-block">
                  <h4>选择原因</h4>
                  <div className="reason">{row.reason || "-"}</div>
                </div>

                <div className="live-block">
                  <h4>今日表现</h4>
                  <div className="kv">
                    <span>信号</span>
                    <b>{row.todaySignalCount}</b>
                  </div>
                  <div className="kv">
                    <span>订单</span>
                    <b>{row.todayOrderCount}</b>
                  </div>
                  <div className="kv">
                    <span>成交</span>
                    <b>{row.todayTradeCount}</b>
                  </div>
                  <div className="kv">
                    <span>盈亏</span>
                    <b>{row.todayPnl}</b>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>当前运行实盘策略</h2>
        <div className="table">
          <table className="resizable-table">
            <colgroup>
              {Array.from({ length: 12 }).map((_, index) => (
                <col key={index} style={liveColumns.colStyle(index)} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {["策略", "版本", "交易品种", "频率", "场景", "状态", "今日表现", "最近信号", "上线时间", "下线时间", "来源", "操作"].map(
                  (title, index) => (
                    <th key={title}>
                      <div className="th-content">
                        <span>{title}</span>
                        {index < 11 ? <span className="col-resize-handle" onMouseDown={(event) => liveColumns.startResize(index, event)} /> : null}
                      </div>
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {liveRows.length > 0 ? (
                liveRows.map((row) => {
                  const todaySummary = `信号 ${row.todaySignalCount || "-"} / 订单 ${row.todayOrderCount || "-"} / 成交 ${row.todayTradeCount || "-"} / 盈亏 ${
                    row.todayPnl || "-"
                  }`;
                  const latestSignal = [row.latestSignalTime, row.latestSignalAction, row.latestSignalSummary].filter(Boolean).join(" / ") || "-";
                  return (
                    <tr key={row.id || `${row.strategyName}-${row.strategyVersion}-${row.symbolScope}-${row.effectiveTime}`}>
                      <td title={row.strategyName}>{row.strategyName || "-"}</td>
                      <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                      <td title={row.symbolScope}>{row.symbolScope || "-"}</td>
                      <td title={row.textScope}>{row.textScope || "-"}</td>
                      <td title={humanScene(row.scene)}>{humanScene(row.scene)}</td>
                      <td>
                        <span className={`tag ${row.status === "ACTIVE" ? "green" : "orange"}`}>{humanStatus(row.status)}</span>
                      </td>
                      <td title={todaySummary}>{todaySummary}</td>
                      <td title={latestSignal}>{latestSignal}</td>
                      <td title={row.effectiveTime}>{row.effectiveTime || "-"}</td>
                      <td title={row.retireTime}>{row.retireTime || "-"}</td>
                      <td title={row.source}>{row.source || "-"}</td>
                      <td>
                        <div className="strategy-row-actions">
                          {row.status === "ACTIVE" ? (
                            <button className="btn danger" onClick={() => handleOffline(row)}>
                              下线
                            </button>
                          ) : (
                            <button className="btn success" onClick={() => handleOnline(row)}>
                              上线
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={12}>当前还没有可展示的实盘策略。</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="xlarge" onClose={closeModal}>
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
