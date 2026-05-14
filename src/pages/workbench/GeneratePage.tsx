import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import {
  createGeneration,
  fetchGenerationDetail,
  fetchGenerationList,
  fetchGenerationPrompt,
  fetchGenerationResponse,
  fetchSubscribedSymbols,
} from "../../lib/workbenchApi";

type GenerationRow = {
  taskId: string;
  submitTime: string;
  strategyName: string;
  scene: string;
  text: string;
  symbol: string;
  provider: string;
  duration: string;
  tokens: string;
  status: string;
  backtestTaskId: string;
};

type PaginationState = {
  page: number;
  pageSize: number;
  total: number;
};

const today = new Date().toISOString().slice(0, 10);
const defaultStrategyName = "ema_pullback_v1";
const defaultDescription = "EMA20 大于 EMA60 时只做多，价格回踩 EMA20 后重新收阳再开多；EMA20 小于 EMA60 时只做空。";

function daysAgo(days: number) {
  const value = new Date();
  value.setDate(value.getDate() - days);
  return value.toISOString().slice(0, 10);
}

function statusClass(status: string) {
  const upper = status.toUpperCase();
  if (upper.includes("FAIL")) return "red";
  if (upper.includes("RUN")) return "blue";
  if (upper.includes("PEND") || upper.includes("QUEUE")) return "orange";
  return "green";
}

function normalizeRow(item: any): GenerationRow {
  return {
    taskId: String(item.taskId ?? ""),
    submitTime: String(item.submitTime ?? item.createTime ?? ""),
    strategyName: String(item.strategyName ?? ""),
    scene: String(item.scene ?? ""),
    text: String(item.text ?? ""),
    symbol: String(item.symbol ?? ""),
    provider: String(item.provider ?? ""),
    duration: item.durationMs ? `${item.durationMs}ms` : "-",
    tokens: String(item.totalTokens ?? "-"),
    status: String(item.status ?? ""),
    backtestTaskId: String(item.backtestTaskId ?? "-"),
  };
}

function humanScene(value: string) {
  const scene = String(value ?? "").trim().toLowerCase();
  if (!scene) return "-";
  if (scene === "trend") return "趋势";
  if (scene === "range") return "震荡";
  if (scene === "channel") return "通道";
  return value;
}

function PaginationBar({
  pagination,
  onPrev,
  onNext,
}: {
  pagination: PaginationState;
  onPrev: () => void;
  onNext: () => void;
}) {
  const totalPages = Math.max(1, Math.ceil((pagination.total || 0) / pagination.pageSize));
  return (
    <div className="pagination-bar">
      <div className="pagination-summary">共 {pagination.total} 条，第 {pagination.page} / {totalPages} 页</div>
      <div className="pagination-actions">
        <button className="btn light" onClick={onPrev} disabled={pagination.page <= 1}>上一页</button>
        <button className="btn light" onClick={onNext} disabled={pagination.page >= totalPages}>下一页</button>
      </div>
    </div>
  );
}

export function WorkbenchGeneratePage() {
  const [tab, setTab] = useState<"today" | "history">("today");
  const [todayRows, setTodayRows] = useState<GenerationRow[]>([]);
  const [historyRows, setHistoryRows] = useState<GenerationRow[]>([]);
  const [historyStartDate, setHistoryStartDate] = useState(daysAgo(30));
  const [historyEndDate, setHistoryEndDate] = useState(daysAgo(1));
  const [historyQuery, setHistoryQuery] = useState({ start: daysAgo(30), end: daysAgo(1) });
  const [historyPagination, setHistoryPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [symbols, setSymbols] = useState<string[]>([]);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [strategyName, setStrategyName] = useState(defaultStrategyName);
  const [scene, setScene] = useState("trend");
  const [text, setText] = useState("15m");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState(defaultDescription);

  useEffect(() => {
    let cancelled = false;
    fetchSubscribedSymbols("15m", 200)
      .then((items) => {
        if (!cancelled) {
          setSymbols(items);
          setSymbol((current) => current || items[0] || "");
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadRows = () => {
      fetchGenerationList({ date: today, limit: 50, page: 1, pageSize: 50 })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setTodayRows(items.map(normalizeRow));
        })
        .catch((error: any) => {
          if (!cancelled) {
            openNotice("提示", `生成任务列表获取失败：${error?.message || "unknown error"}`);
          }
        });
    };
    loadRows();
    const timer = window.setInterval(loadRows, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchGenerationList({
      dateFrom: historyQuery.start,
      dateTo: historyQuery.end,
      page: historyPagination.page,
      pageSize: historyPagination.pageSize,
    })
      .then((data) => {
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setHistoryRows(items.map(normalizeRow));
        setHistoryPagination((current) => ({
          ...current,
          total: Number(data?.total ?? items.length),
          page: Number(data?.page ?? current.page),
          pageSize: Number(data?.pageSize ?? current.pageSize),
        }));
      })
      .catch((error: any) => {
        if (!cancelled) {
          openNotice("提示", `历史生成任务获取失败：${error?.message || "unknown error"}`);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [historyPagination.page, historyPagination.pageSize, historyQuery]);

  const metrics = useMemo(() => {
    const total = todayRows.length;
    const success = todayRows.filter((row) => row.status.toUpperCase().includes("SUCCESS")).length;
    const failed = todayRows.filter((row) => row.status.toUpperCase().includes("FAIL")).length;
    const running = Math.max(0, total - success - failed);
    return [
      { label: "今日生成任务", value: String(total) },
      { label: "生成成功", value: String(success) },
      { label: "生成失败", value: String(failed) },
      { label: "处理中", value: String(running) },
    ];
  }, [todayRows]);

  function openNotice(title: string, content: string) {
    setNoticeTitle(title);
    setNoticeContent(content);
  }

  function clearDefaultStrategyNameOnFocus() {
    if (strategyName === defaultStrategyName) setStrategyName("");
  }

  function clearDefaultDescriptionOnFocus() {
    if (description === defaultDescription) setDescription("");
  }

  async function openModalAndLoad(title: string, loader: () => Promise<string>, errorPrefix: string) {
    setDetailTitle(title);
    setDetailContent("");
    setDetailLoading(true);
    try {
      const content = await loader();
      setDetailContent(content);
    } catch (error: any) {
      const message = `${errorPrefix}：${error?.message || "unknown error"}`;
      setDetailContent(message);
      openNotice("提示", message);
    } finally {
      setDetailLoading(false);
    }
  }

  async function openPrompt(taskId: string) {
    return openModalAndLoad(
      `Prompt - ${taskId}`,
      async () => {
        const data = await fetchGenerationPrompt({ taskId });
        return String(data?.promptText ?? data?.requestJson ?? "暂无 Prompt 内容");
      },
      "Prompt 获取失败",
    );
  }

  async function openResponse(taskId: string) {
    return openModalAndLoad(
      `响应 - ${taskId}`,
      async () => {
        const data = await fetchGenerationResponse({ taskId });
        return String(data?.responseText ?? data?.responseJson ?? data?.failureReason ?? "暂无响应内容");
      },
      "响应获取失败",
    );
  }

  async function openDetail(taskId: string) {
    return openModalAndLoad(
      `任务详情 - ${taskId}`,
      async () => {
        const data = await fetchGenerationDetail({ taskId });
        return JSON.stringify(data, null, 2);
      },
      "任务详情获取失败",
    );
  }

  async function handleCreate() {
    if (!symbol) {
      openNotice("提示", "当前没有可用的交易品种。");
      return;
    }
    try {
      await createGeneration({
        sourceType: "MANUAL",
        scene,
        description,
        strategyName,
        provider: "deepseek",
        generationEngine: "full_java",
        payload: {
          symbols: symbol,
          text,
          beginDate: "2026-04-01",
          endDate: "2026-05-11",
        },
      });
      openNotice("成功", "策略生成并回测任务已提交。");
    } catch (error: any) {
      openNotice("失败", `策略生成并回测提交失败：${error?.message || "unknown error"}`);
    }
  }

  function closeDetailModal() {
    setDetailTitle("");
    setDetailContent("");
    setDetailLoading(false);
  }

  function closeNoticeModal() {
    setNoticeTitle("");
    setNoticeContent("");
  }

  function renderRows(rows: GenerationRow[], emptyText: string) {
    return (
      <div className="table">
        <table>
          <colgroup>
            <col className="col-l" />
            <col className="col-xl" />
            <col className="col-m" />
            <col className="col-s" />
            <col className="col-s" />
            <col className="col-m" />
            <col className="col-s" />
            <col className="col-s" />
            <col className="col-s" />
            <col className="col-m" />
            <col className="col-l" />
            <col className="col-xl" />
            <col className="col-m" />
          </colgroup>
          <thead>
            <tr>
              <th>提交时间</th>
              <th>任务 ID</th>
              <th>策略名称</th>
              <th>场景</th>
              <th>频率</th>
              <th>品种</th>
              <th>模型</th>
              <th>耗时</th>
              <th>Token</th>
              <th>状态</th>
              <th>回测任务</th>
              <th>Prompt / 响应</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? rows.map((row) => (
              <tr key={row.taskId}>
                <td>{row.submitTime || "-"}</td>
                <td>{row.taskId}</td>
                <td>{row.strategyName}</td>
                <td>{humanScene(row.scene)}</td>
                <td>{row.text}</td>
                <td>{row.symbol}</td>
                <td><span className={`tag ${statusClass(row.status)}`}>{row.provider || "-"}</span></td>
                <td>{row.duration}</td>
                <td>{row.tokens}</td>
                <td><span className={`tag ${statusClass(row.status)}`}>{row.status || "-"}</span></td>
                <td>{row.backtestTaskId}</td>
                <td>
                  <button className="btn light" onClick={() => openPrompt(row.taskId)}>查看 Prompt</button>{" "}
                  <button className="btn light" onClick={() => openResponse(row.taskId)}>查看响应</button>
                </td>
                <td>
                  <button className="btn primary" onClick={() => openDetail(row.taskId)}>查看详情</button>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={13}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="section active">
      <div className="grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>策略生成并回测</h2>
        <div className="form">
          <div className="field">
            <label>策略名称</label>
            <input value={strategyName} onFocus={clearDefaultStrategyNameOnFocus} onChange={(e) => setStrategyName(e.target.value)} />
          </div>
          <div className="field">
            <label>策略场景</label>
            <select value={scene} onChange={(e) => setScene(e.target.value)}>
              <option value="trend">趋势</option>
              <option value="range">震荡</option>
              <option value="channel">通道</option>
            </select>
          </div>
          <div className="field">
            <label>频率</label>
            <select value={text} onChange={(e) => setText(e.target.value)}>
              <option value="15m">15m</option>
              <option value="5m">5m</option>
              <option value="1h">1h</option>
            </select>
          </div>
          <div className="field">
            <label>交易品种</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} disabled={symbols.length <= 0}>
              {symbols.length > 0 ? symbols.map((item) => (
                <option key={item} value={item}>{item}</option>
              )) : <option value="">暂无可用品种</option>}
            </select>
          </div>
          <div className="field wide">
            <label>策略逻辑描述</label>
            <textarea value={description} onFocus={clearDefaultDescriptionOnFocus} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </div>
        <div className="actions">
          <button className="btn success" onClick={handleCreate}>策略生成并回测</button>
          <button className="btn light" onClick={() => setDescription("")}>清空</button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button type="button" className={`tab ${tab === "today" ? "active" : ""}`} onClick={() => setTab("today")}>当天提交的生成任务</button>
          <button type="button" className={`tab ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>历史提交的生成任务</button>
        </div>

        {tab === "today" ? (
          renderRows(todayRows, "当天暂无生成任务")
        ) : (
          <>
            <div className="form compact-form">
              <div className="field">
                <label>开始日期</label>
                <input type="date" value={historyStartDate} onChange={(e) => setHistoryStartDate(e.target.value)} />
              </div>
              <div className="field">
                <label>结束日期</label>
                <input type="date" value={historyEndDate} onChange={(e) => setHistoryEndDate(e.target.value)} />
              </div>
              <div className="field field-actions">
                <button className="btn primary" onClick={() => {
                  setHistoryPagination((current) => ({ ...current, page: 1 }));
                  setHistoryQuery({ start: historyStartDate, end: historyEndDate });
                }}>查询</button>
              </div>
            </div>
            {renderRows(historyRows, "所选日期范围内暂无生成任务")}
            <PaginationBar
              pagination={historyPagination}
              onPrev={() => setHistoryPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
              onNext={() => setHistoryPagination((current) => {
                const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                return { ...current, page: Math.min(totalPages, current.page + 1) };
              })}
            />
          </>
        )}
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="xlarge" onClose={closeDetailModal}>
        {detailLoading ? (
          <div className="reason">内容加载中...</div>
        ) : (
          <pre className="reason" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{detailContent}</pre>
        )}
      </WorkbenchModal>

      <WorkbenchModal open={Boolean(noticeTitle)} title={noticeTitle} width="medium" onClose={closeNoticeModal}>
        <div className="reason" style={{ marginTop: 0 }}>{noticeContent}</div>
      </WorkbenchModal>
    </section>
  );
}
