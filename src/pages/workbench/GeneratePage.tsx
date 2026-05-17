import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { useResizableColumns } from "../../lib/useResizableColumns";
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
  strategyDescription: string;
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
const defaultBacktestBeginDate = (() => {
  const value = new Date();
  value.setFullYear(value.getFullYear() - 2);
  return value.toISOString().slice(0, 10);
})();
const defaultBacktestEndDate = today;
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

function formatDuration(value?: unknown) {
  const ms = Number(value ?? 0);
  if (!Number.isFinite(ms) || ms <= 0) return "-";
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${totalMinutes}分钟`;
  if (minutes === 0) return `${hours}小时`;
  return `${hours}小时${minutes}分钟`;
}

function normalizeRow(item: any): GenerationRow {
  return {
    taskId: String(item.taskId ?? ""),
    submitTime: String(item.submitTime ?? item.createTime ?? ""),
    strategyName: String(item.strategyName ?? ""),
    strategyDescription: String(item.strategyDescription ?? item.description ?? ""),
    scene: String(item.scene ?? ""),
    text: String(item.text ?? ""),
    symbol: String(item.symbol ?? ""),
    provider: String(item.provider ?? ""),
    duration: formatDuration(item.durationMs),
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
  if (scene === "breakout") return "突破";
  if (scene === "reversal") return "反转";
  if (scene === "no_trade") return "暂不交易";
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
  const generationColumns = useResizableColumns([170, 230, 170, 260, 100, 100, 120, 110, 110, 110, 180, 220, 150, 130], 90);
  const [rows, setRows] = useState<GenerationRow[]>([]);
  const [queryStartDate, setQueryStartDate] = useState(today);
  const [queryEndDate, setQueryEndDate] = useState(today);
  const [queryRange, setQueryRange] = useState({ start: today, end: today });
  const [pagination, setPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [symbols, setSymbols] = useState<string[]>([]);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [scene, setScene] = useState("");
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
      fetchGenerationList({
        dateFrom: queryRange.start,
        dateTo: queryRange.end,
        page: pagination.page,
        pageSize: pagination.pageSize,
      })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setRows(items.map(normalizeRow));
          setPagination((current) => ({
            ...current,
            total: Number(data?.total ?? items.length),
            page: Number(data?.page ?? current.page),
            pageSize: Number(data?.pageSize ?? current.pageSize),
          }));
        })
        .catch((error: any) => {
          if (!cancelled) {
            openNotice("提示", `生成任务列表获取失败：${error?.message || "unknown error"}`);
          }
        });
    };
    loadRows();
    const isTodayQuery = queryRange.start === today && queryRange.end === today;
    const timer = isTodayQuery ? window.setInterval(loadRows, 5000) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [pagination.page, pagination.pageSize, queryRange]);

  const metrics = useMemo(() => {
    const total = rows.length;
    const success = rows.filter((row) => row.status.toUpperCase().includes("SUCCESS")).length;
    const failed = rows.filter((row) => row.status.toUpperCase().includes("FAIL")).length;
    const running = Math.max(0, total - success - failed);
    return [
      { label: "今日生成任务", value: String(total) },
      { label: "生成成功", value: String(success) },
      { label: "生成失败", value: String(failed) },
      { label: "处理中", value: String(running) },
    ];
  }, [rows]);

  function openNotice(title: string, content: string) {
    setNoticeTitle(title);
    setNoticeContent(content);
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
      `大模型请求 - ${taskId}`,
      async () => {
        const data = await fetchGenerationPrompt({ taskId });
        return String(data?.promptText ?? data?.requestJson ?? "暂无大模型请求内容");
      },
      "大模型请求获取失败",
    );
  }

  async function openResponse(taskId: string) {
    return openModalAndLoad(
      `大模型响应 - ${taskId}`,
      async () => {
        const data = await fetchGenerationResponse({ taskId });
        return String(data?.responseText ?? data?.responseJson ?? data?.failureReason ?? "暂无大模型响应内容");
      },
      "大模型响应获取失败",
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
        strategyName: strategyName.trim(),
        provider: "deepseek",
        generationEngine: "full_java",
        payload: {
          symbols: symbol,
          text,
          beginDate: defaultBacktestBeginDate,
          endDate: defaultBacktestEndDate,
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
    const headers = ["提交时间", "任务 ID", "策略名称", "策略描述", "场景", "频率", "品种", "模型", "大模型耗时", "Token", "状态", "回测任务", "大模型请求 / 响应", "操作"];
    return (
      <div className="table">
        <table className="resizable-table">
          <colgroup>
            {Array.from({ length: headers.length }).map((_, index) => (
              <col key={index} style={generationColumns.colStyle(index)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {headers.map((title, index) => (
                <th key={title}>
                  <div className="th-content">
                    <span>{title}</span>
                    {index < headers.length - 1 ? (
                      <span className="col-resize-handle" onMouseDown={(event) => generationColumns.startResize(index, event)} />
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? rows.map((row) => (
              <tr key={row.taskId}>
                <td>{row.submitTime || "-"}</td>
                <td>{row.taskId}</td>
                <td title={row.strategyDescription || row.strategyName}>{row.strategyName}</td>
                <td title={row.strategyDescription || "-"}>{row.strategyDescription || "-"}</td>
                <td>{humanScene(row.scene)}</td>
                <td>{row.text}</td>
                <td>{row.symbol}</td>
                <td><span className={`tag ${statusClass(row.status)}`}>{row.provider || "-"}</span></td>
                <td>{row.duration}</td>
                <td>{row.tokens}</td>
                <td><span className={`tag ${statusClass(row.status)}`}>{row.status || "-"}</span></td>
                <td>{row.backtestTaskId}</td>
                <td>
                  <button className="btn light sm" onClick={() => openPrompt(row.taskId)}>查看请求</button>{" "}
                  <button className="btn light sm" onClick={() => openResponse(row.taskId)}>查看响应</button>
                </td>
                <td>
                  <button className="btn primary sm" onClick={() => openDetail(row.taskId)}>查看详情</button>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={14}>{emptyText}</td>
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
            <input
              value={strategyName}
              placeholder="可留空，系统会根据策略逻辑自动生成中文语义名"
              onChange={(e) => setStrategyName(e.target.value)}
            />
          </div>
          <div className="field">
            <label>策略场景</label>
            <select value={scene} onChange={(e) => setScene(e.target.value)}>
              <option value="">请选择</option>
              <option value="trend">趋势</option>
              <option value="range">震荡</option>
              <option value="channel">通道</option>
              <option value="breakout">突破</option>
              <option value="reversal">反转</option>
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
          <button className="tab active" type="button">生成任务记录</button>
        </div>
        <div className="form compact-form">
          <div className="field">
            <label>开始日期</label>
            <input type="date" value={queryStartDate} onChange={(e) => setQueryStartDate(e.target.value)} />
          </div>
          <div className="field">
            <label>结束日期</label>
            <input type="date" value={queryEndDate} onChange={(e) => setQueryEndDate(e.target.value)} />
          </div>
          <div className="field field-actions">
            <button className="btn primary" onClick={() => {
              setPagination((current) => ({ ...current, page: 1 }));
              setQueryRange({ start: queryStartDate, end: queryEndDate });
            }}>查询</button>
          </div>
        </div>
        {renderRows(rows, "所选日期范围内暂无生成任务")}
        <PaginationBar
          pagination={pagination}
          onPrev={() => setPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}
          onNext={() => setPagination((current) => {
            const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
            return { ...current, page: Math.min(totalPages, current.page + 1) };
          })}
        />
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

