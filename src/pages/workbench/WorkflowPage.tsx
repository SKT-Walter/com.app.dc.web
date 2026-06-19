import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { hasActionPermission } from "../../lib/permission";
import { fetchWorkflowOverview, rerunWorkflowTasks } from "../../lib/workbenchApi";
import { StrategyOptimizationWorkbench } from "./StrategyOptimizationWorkbench";
import { WorkflowPromptPanel } from "./WorkflowPromptPanel";

type WorkflowMode = "generation" | "evolution" | "trace";
type Tone = "blue" | "green" | "orange" | "red" | "purple";

type WorkflowBatchItem = {
  id: string;
  name: string;
  scope: string;
  focus: string;
  qualityMode: string;
  mode: WorkflowMode;
  total: number;
  latestUpdateTime: string;
};

type MetricCard = {
  label: string;
  value: string;
  delta: string;
  tone: Tone;
};

type StageSummary = {
  code: string;
  title: string;
  subtitle: string;
  count: number;
  tone: Tone;
};

type TaskItem = {
  id: string;
  strategy: string;
  symbol: string;
  scene: string;
  stageCode: string;
  stageLabel: string;
  status: string;
  owner: string;
  updateTime: string;
  summary: string;
  issues: string[];
  nextAction: string;
  primaryIssueCode?: string;
  issueReason?: string;
  mode?: WorkflowMode | string;
  todaySignalCount?: number;
  todayOrderCount?: number;
  todayTradeCount?: number;
  todayPnl?: number;
};

type TraceRow = {
  step: string;
  value: string;
  rate: string;
  tone: Tone;
  note: string;
};

type TimelineRow = {
  time: string;
  title: string;
  detail: string;
  tone: Tone;
};

type ProblemSummaryItem = {
  code: string;
  count: number;
};

type WorkflowOverview = {
  batchId: string;
  mode: WorkflowMode;
  inventoryMode: boolean;
  dateFrom: string;
  dateTo: string;
  batches: WorkflowBatchItem[];
  metrics: MetricCard[];
  stages: StageSummary[];
  tasks: TaskItem[];
  taskTotal: number;
  taskPage: number;
  taskPageSize: number;
  problemTotal: number;
  trace: TraceRow[];
  timeline: TimelineRow[];
  focus: string;
  scope: string;
  qualityMode: string;
  issueSummary: ProblemSummaryItem[];
  sceneSummary: ProblemSummaryItem[];
  symbolSummary: ProblemSummaryItem[];
  selectedIssueCode: string;
  selectedScene: string;
  selectedSymbol: string;
};

const emptyOverview: WorkflowOverview = {
  batchId: "",
  mode: "generation",
  inventoryMode: false,
  dateFrom: "",
  dateTo: "",
  batches: [],
  metrics: [],
  stages: [],
  tasks: [],
  taskTotal: 0,
  taskPage: 1,
  taskPageSize: 0,
  problemTotal: 0,
  trace: [],
  timeline: [],
  focus: "",
  scope: "",
  qualityMode: "",
  issueSummary: [],
  sceneSummary: [],
  symbolSummary: [],
  selectedIssueCode: "",
  selectedScene: "",
  selectedSymbol: "",
};

const sceneOptions = [
  { value: "", label: "全部场景" },
  { value: "trend", label: "趋势" },
  { value: "channel", label: "通道" },
  { value: "breakout", label: "突破" },
  { value: "range", label: "震荡" },
  { value: "reversal", label: "反转" },
];

function normalizeTone(value: unknown): Tone {
  const tone = String(value ?? "").trim().toLowerCase();
  if (tone === "green" || tone === "orange" || tone === "red" || tone === "purple") {
    return tone;
  }
  return "blue";
}

function toneClass(tone: Tone) {
  return `workflow-tone-${tone}`;
}

function normalizeMode(value: unknown): WorkflowMode {
  const mode = String(value ?? "").trim().toLowerCase();
  if (mode === "evolution" || mode === "trace") {
    return mode;
  }
  return "generation";
}

function statusTone(status: string): Tone {
  const normalized = String(status ?? "").trim().toUpperCase();
  if (normalized.includes("SUCCESS")) return "green";
  if (normalized.includes("FAIL")) return "red";
  if (normalized.includes("NEAR")) return "purple";
  if (normalized.includes("QUEUE") || normalized.includes("PENDING")) return "orange";
  return "blue";
}

function statusLabel(status: string) {
  const normalized = String(status ?? "").trim().toUpperCase();
  if (normalized.includes("SUCCESS")) return "成功";
  if (normalized.includes("FAIL")) return "失败";
  if (normalized.includes("NEAR")) return "临近通过";
  if (normalized.includes("QUEUE") || normalized.includes("PENDING")) return "排队中";
  return "进行中";
}

function modeLabel(mode: WorkflowMode) {
  if (mode === "generation") return "策略生成改进";
  if (mode === "evolution") return "实盘进化";
  return "全链路追踪";
}

function safeArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function formatDateInputValue(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createRecentWeekRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 6);
  return {
    dateFrom: formatDateInputValue(start),
    dateTo: formatDateInputValue(end),
  };
}

function normalizeOverview(raw: any): WorkflowOverview {
  return {
    batchId: String(raw?.batchId ?? "").trim(),
    mode: normalizeMode(raw?.mode),
    inventoryMode: Boolean(raw?.inventoryMode),
    dateFrom: String(raw?.dateFrom ?? "").trim(),
    dateTo: String(raw?.dateTo ?? "").trim(),
    batches: safeArray<WorkflowBatchItem>(raw?.batches).map((item) => ({
      id: String(item?.id ?? "").trim(),
      name: String(item?.name ?? "").trim(),
      scope: String(item?.scope ?? "").trim(),
      focus: String(item?.focus ?? "").trim(),
      qualityMode: String(item?.qualityMode ?? "").trim(),
      mode: normalizeMode(item?.mode),
      total: Number(item?.total ?? 0) || 0,
      latestUpdateTime: String(item?.latestUpdateTime ?? "").trim(),
    })),
    metrics: safeArray<MetricCard>(raw?.metrics).map((item) => ({
      label: String(item?.label ?? "").trim(),
      value: String(item?.value ?? "").trim(),
      delta: String(item?.delta ?? "").trim(),
      tone: normalizeTone(item?.tone),
    })),
    stages: safeArray<StageSummary>(raw?.stages).map((item) => ({
      code: String(item?.code ?? "").trim(),
      title: String(item?.title ?? "").trim(),
      subtitle: String(item?.subtitle ?? "").trim(),
      count: Number(item?.count ?? 0) || 0,
      tone: normalizeTone(item?.tone),
    })),
    tasks: safeArray<TaskItem>(raw?.tasks).map((item) => ({
      id: String(item?.id ?? "").trim(),
      strategy: String(item?.strategy ?? "").trim(),
      symbol: String(item?.symbol ?? "").trim(),
      scene: String(item?.scene ?? "").trim(),
      stageCode: String(item?.stageCode ?? "").trim(),
      stageLabel: String(item?.stageLabel ?? "").trim(),
      status: String(item?.status ?? "").trim(),
      owner: String(item?.owner ?? "").trim(),
      updateTime: String(item?.updateTime ?? "").trim(),
      summary: String(item?.summary ?? "").trim(),
      issues: safeArray<string>(item?.issues).map((value) => String(value ?? "").trim()).filter(Boolean),
      nextAction: String(item?.nextAction ?? "").trim(),
      primaryIssueCode: String(item?.primaryIssueCode ?? "").trim(),
      issueReason: String(item?.issueReason ?? "").trim(),
      mode: item?.mode,
      todaySignalCount: Number(item?.todaySignalCount ?? 0) || 0,
      todayOrderCount: Number(item?.todayOrderCount ?? 0) || 0,
      todayTradeCount: Number(item?.todayTradeCount ?? 0) || 0,
      todayPnl: Number(item?.todayPnl ?? 0) || 0,
    })),
    taskTotal: Number(raw?.taskTotal ?? 0) || 0,
    taskPage: Number(raw?.taskPage ?? 1) || 1,
    taskPageSize: Number(raw?.taskPageSize ?? 0) || 0,
    problemTotal: Number(raw?.problemTotal ?? 0) || 0,
    trace: safeArray<TraceRow>(raw?.trace).map((item) => ({
      step: String(item?.step ?? "").trim(),
      value: String(item?.value ?? "").trim(),
      rate: String(item?.rate ?? "").trim() || "0%",
      tone: normalizeTone(item?.tone),
      note: String(item?.note ?? "").trim(),
    })),
    timeline: safeArray<TimelineRow>(raw?.timeline).map((item) => ({
      time: String(item?.time ?? "").trim(),
      title: String(item?.title ?? "").trim(),
      detail: String(item?.detail ?? "").trim(),
      tone: normalizeTone(item?.tone),
    })),
    focus: String(raw?.focus ?? "").trim(),
    scope: String(raw?.scope ?? "").trim(),
    qualityMode: String(raw?.qualityMode ?? "").trim(),
    issueSummary: safeArray<ProblemSummaryItem>(raw?.issueSummary).map((item) => ({
      code: String(item?.code ?? "").trim(),
      count: Number(item?.count ?? 0) || 0,
    })),
    sceneSummary: safeArray<ProblemSummaryItem>(raw?.sceneSummary).map((item) => ({
      code: String(item?.code ?? "").trim(),
      count: Number(item?.count ?? 0) || 0,
    })),
    symbolSummary: safeArray<ProblemSummaryItem>(raw?.symbolSummary).map((item) => ({
      code: String(item?.code ?? "").trim(),
      count: Number(item?.count ?? 0) || 0,
    })),
    selectedIssueCode: String(raw?.selectedIssueCode ?? "").trim(),
    selectedScene: String(raw?.selectedScene ?? "").trim(),
    selectedSymbol: String(raw?.selectedSymbol ?? "").trim(),
  };
}

export function WorkbenchWorkflowPage() {
  const canRerunSingle = hasActionPermission("workflow.rerun");
  const canRerunBatch = hasActionPermission("workflow.batchRerun");
  const canEditPrompt = hasActionPermission("workflow.promptEdit") || hasActionPermission("system.configSave");
  const recentWeekRange = useMemo(() => createRecentWeekRange(), []);
  const [overview, setOverview] = useState<WorkflowOverview>(emptyOverview);
  const [mode, setMode] = useState<WorkflowMode>("generation");
  const [inventoryMode, setInventoryMode] = useState(false);
  const [requestedBatchId, setRequestedBatchId] = useState("");
  const [inventoryIssueCode, setInventoryIssueCode] = useState("");
  const [inventoryScene, setInventoryScene] = useState("");
  const [inventorySymbolInput, setInventorySymbolInput] = useState("");
  const [inventorySymbol, setInventorySymbol] = useState("");
  const [dateFrom, setDateFrom] = useState(recentWeekRange.dateFrom);
  const [dateTo, setDateTo] = useState(recentWeekRange.dateTo);
  const [stageCode, setStageCode] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [loading, setLoading] = useState(true);
  const [rerunLoading, setRerunLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [taskPage, setTaskPage] = useState(1);
  const firstOverviewLoadedRef = useRef(false);
  const taskPageSize = 80;

  const loadOverview = useCallback(async () => {
    const showInitialLoading = !firstOverviewLoadedRef.current;
    if (showInitialLoading) {
      setLoading(true);
    }
    setError("");
    try {
      const data = normalizeOverview(
        await fetchWorkflowOverview({
          mode,
          inventoryMode: inventoryMode ? "problem" : "batch",
          batchId: requestedBatchId,
          batchLimit: 12,
          taskLimit: inventoryMode ? 500 : 160,
          taskPage,
          taskPageSize,
          issueCode: inventoryIssueCode,
          scene: inventoryScene,
          symbol: inventorySymbol,
          dateFrom,
          dateTo,
        }),
      );
      setOverview(data);
      if (requestedBatchId !== data.batchId) {
        setRequestedBatchId(data.batchId || "");
      }
    } catch (err: any) {
      setOverview(emptyOverview);
      setError(String(err?.message ?? err ?? "加载失败"));
    } finally {
      if (showInitialLoading) {
        firstOverviewLoadedRef.current = true;
        setLoading(false);
      }
    }
  }, [dateFrom, dateTo, inventoryIssueCode, inventoryMode, inventoryScene, inventorySymbol, mode, requestedBatchId, taskPage]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, reloadTick]);

  const stages = overview.stages;
  const tasks = overview.tasks;
  const taskPageCount = overview.taskPageSize > 0 ? Math.max(1, Math.ceil(overview.taskTotal / overview.taskPageSize)) : 1;

  useEffect(() => {
    if (!stages.length) {
      setStageCode("");
      return;
    }
    if (!stageCode || !stages.some((item) => item.code === stageCode)) {
      setStageCode(stages[0].code);
    }
  }, [stageCode, stages]);

  const filteredTasks = useMemo(() => {
    if (!stageCode) return tasks;
    return tasks.filter((item) => item.stageCode === stageCode);
  }, [stageCode, tasks]);

  useEffect(() => {
    if (!filteredTasks.length && !tasks.length) {
      setSelectedTaskId("");
      return;
    }
    const taskPool = filteredTasks.length > 0 ? filteredTasks : tasks;
    if (!selectedTaskId || !taskPool.some((item) => item.id === selectedTaskId)) {
      setSelectedTaskId(taskPool[0]?.id ?? "");
    }
  }, [filteredTasks, selectedTaskId, tasks]);

  const currentBatch = useMemo(
    () => overview.batches.find((item) => item.id === overview.batchId) ?? overview.batches[0] ?? null,
    [overview.batchId, overview.batches],
  );

  const currentStage = useMemo(
    () => stages.find((item) => item.code === stageCode) ?? stages[0] ?? null,
    [stageCode, stages],
  );

  const selectedTask = useMemo(() => {
    const taskPool = filteredTasks.length > 0 ? filteredTasks : tasks;
    return taskPool.find((item) => item.id === selectedTaskId) ?? taskPool[0] ?? null;
  }, [filteredTasks, selectedTaskId, tasks]);

  const summaryCounts = useMemo(() => {
    const total = overview.taskTotal || tasks.length;
    const running = tasks.filter((item) => statusLabel(item.status) === "进行中").length;
    const success = tasks.filter((item) => statusLabel(item.status) === "成功").length;
    const repair = tasks.filter((item) => item.stageCode === "repair" || statusLabel(item.status) === "临近通过").length;
    return { total, running, success, repair };
  }, [overview.taskTotal, tasks]);

  const handleSwitchBatch = (nextBatchId: string, nextMode?: WorkflowMode) => {
    setRequestedBatchId(nextBatchId);
    setStageCode("");
    setSelectedTaskId("");
    setNotice("");
    setTaskPage(1);
    if (nextMode && !inventoryMode) {
      setMode(nextMode);
    }
  };

  const handleSwitchMode = (nextMode: WorkflowMode) => {
    setMode(nextMode);
    setStageCode("");
    setSelectedTaskId("");
    setNotice("");
    setTaskPage(1);
  };

  const handleSwitchInventoryMode = (nextInventoryMode: boolean) => {
    setInventoryMode(nextInventoryMode);
    setRequestedBatchId("");
    setStageCode("");
    setSelectedTaskId("");
    setTaskPage(1);
    setNotice("");
    if (nextInventoryMode && mode === "trace") {
      setMode("generation");
    }
  };

  const handleRerunSelected = async () => {
    if (!selectedTask?.id) return;
    setRerunLoading(true);
    setNotice("");
    setError("");
    try {
      const data = await rerunWorkflowTasks({ taskIds: [selectedTask.id], onlyProblem: true, limit: 1 });
      const submitted = Number(data?.submittedCount ?? 0) || 0;
      {
        const actionLabel = mode === "evolution" ? "实盘进化任务" : "问题策略重跑";
        setNotice(submitted > 0 ? `已发起 ${submitted} 条${actionLabel}` : "当前策略没有可发起的任务");
        setReloadTick((value) => value + 1);
        return;
      }
      setNotice(submitted > 0 ? `已发起 ${submitted} 条问题策略重跑` : "当前策略没有可重跑的问题标签");
      setReloadTick((value) => value + 1);
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "重跑失败"));
    } finally {
      setRerunLoading(false);
    }
  };

  const handleRerunBatch = async () => {
    if (!overview.batchId) return;
    setRerunLoading(true);
    setNotice("");
    setError("");
    try {
      const data = await rerunWorkflowTasks({
        batchId: overview.batchId,
        onlyProblem: true,
        limit: inventoryMode ? 100 : 10,
        inventoryMode: inventoryMode ? "problem" : "batch",
        issueCode: inventoryIssueCode,
        scene: inventoryScene,
        symbol: inventorySymbol,
        dateFrom,
        dateTo,
        mode,
      });
      const submitted = Number(data?.submittedCount ?? 0) || 0;
      {
        const actionLabel = mode === "evolution" ? "实盘进化任务" : "问题策略重跑";
        setNotice(
          submitted > 0
            ? (inventoryMode ? `已按当前筛选发起 ${submitted} 条${actionLabel}` : `当前批次已发起 ${submitted} 条${actionLabel}`)
            : "当前筛选范围没有可发起的任务",
        );
        setReloadTick((value) => value + 1);
        return;
      }
      setNotice(submitted > 0
        ? (inventoryMode ? `已按当前筛选发起 ${submitted} 条问题策略重跑` : `当前批次已发起 ${submitted} 条问题策略重跑`)
        : "当前筛选范围没有可重跑的问题策略");
      setReloadTick((value) => value + 1);
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "批量重跑失败"));
    } finally {
      setRerunLoading(false);
    }
  };

  const applyInventoryFilter = (next: { issueCode?: string; scene?: string; symbol?: string }) => {
    if (typeof next.issueCode === "string") {
      setInventoryIssueCode(next.issueCode);
    }
    if (typeof next.scene === "string") {
      setInventoryScene(next.scene);
    }
    if (typeof next.symbol === "string") {
      const normalized = next.symbol.toUpperCase().trim();
      setInventorySymbol(normalized);
      setInventorySymbolInput(normalized);
    }
    setRequestedBatchId("");
    setStageCode("");
    setSelectedTaskId("");
    setTaskPage(1);
  };

  const clearInventoryFilters = () => {
    setInventoryIssueCode("");
    setInventoryScene("");
    setInventorySymbol("");
    setInventorySymbolInput("");
    setDateFrom(recentWeekRange.dateFrom);
    setDateTo(recentWeekRange.dateTo);
    setRequestedBatchId("");
    setStageCode("");
    setSelectedTaskId("");
    setTaskPage(1);
    setReloadTick((value) => value + 1);
  };

  const applyDateFilter = (next: { dateFrom?: string; dateTo?: string }) => {
    if (typeof next.dateFrom === "string") {
      setDateFrom(next.dateFrom);
    }
    if (typeof next.dateTo === "string") {
      setDateTo(next.dateTo);
    }
    setRequestedBatchId("");
    setStageCode("");
    setSelectedTaskId("");
    setTaskPage(1);
  };

  return (
    <section className="workflow-page">
      <PageLoadingOverlay visible={loading} text="正在加载策略优化工作流..." />
      <div className="workflow-workbench-card">
        <div className="workflow-workbench-top">
          <div>
            <h2>策略进化工作台</h2>
            <p>直接查看真实生成批次、回测进度、问题策略重跑、发布链路和实盘追踪，不再使用 mock 数据。</p>
          </div>
          <div className="workflow-toolbar-group">
            {overview.scope ? <span className="tag purple">{overview.scope}</span> : null}
            {overview.qualityMode ? <span className="tag blue">质量模式：{overview.qualityMode}</span> : null}
          </div>
        </div>

        <div className="live-strategy-toolbar table-actions-nowrap workflow-toolbar">
          <div className="strategy-view-toggle workflow-mode-toggle">
            <button
              type="button"
              className={`btn ${inventoryMode ? "light" : "primary"} sm`}
              onClick={() => handleSwitchInventoryMode(false)}
            >
              当前批次
            </button>
            <button
              type="button"
              className={`btn ${inventoryMode ? "primary" : "light"} sm`}
              onClick={() => handleSwitchInventoryMode(true)}
            >
              问题库存
            </button>
          </div>

          <div className="strategy-view-toggle workflow-batch-toggle">
            {overview.batches.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn ${item.id === overview.batchId ? "primary" : "light"} sm`}
                onClick={() => handleSwitchBatch(item.id, item.mode)}
              >
                {item.name || item.id}
              </button>
            ))}
          </div>

          <div className="strategy-view-toggle workflow-mode-toggle">
            {(["generation", "evolution", "trace"] as WorkflowMode[]).map((item) => (
              <button
                key={item}
                type="button"
                className={`btn ${item === mode ? "primary" : "light"} sm`}
                onClick={() => handleSwitchMode(item)}
                disabled={inventoryMode && item === "trace"}
              >
                {modeLabel(item)}
              </button>
            ))}
          </div>

          <div className="strategy-view-toggle workflow-mode-toggle">
            <button type="button" className="btn light sm" onClick={() => setReloadTick((value) => value + 1)} disabled={loading}>
              刷新
            </button>
            <button
              type="button"
              className="btn light sm"
              onClick={handleRerunSelected}
              disabled={!canRerunSingle || rerunLoading || !selectedTask?.primaryIssueCode}
            >
              {mode === "evolution" ? "发起当前实盘进化" : "重跑当前问题策略"}
            </button>
            <button
              type="button"
              className="btn primary sm"
              onClick={handleRerunBatch}
              disabled={!canRerunBatch || rerunLoading || !overview.batchId}
            >
              {mode === "evolution"
                ? (inventoryMode ? "批量发起当前筛选实盘进化" : "批量发起当前批次实盘进化")
                : (inventoryMode ? "批量重跑当前筛选问题策略" : "批量重跑当前批次问题策略")}
            </button>
          </div>
        </div>

        <WorkflowPromptPanel canEdit={canEditPrompt} />
        <StrategyOptimizationWorkbench />

        {inventoryMode ? (
          <div className="workflow-filter-panel">
            <div className="workflow-filter-grid">
              <label className="field">
                <span>问题码</span>
                <select value={inventoryIssueCode} onChange={(event) => applyInventoryFilter({ issueCode: event.target.value })}>
                  <option value="">全部问题</option>
                  {overview.issueSummary.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code} ({item.count})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>场景</span>
                <select value={inventoryScene} onChange={(event) => applyInventoryFilter({ scene: event.target.value })}>
                  {sceneOptions.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>交易品种</span>
                <input
                  value={inventorySymbolInput}
                  onChange={(event) => setInventorySymbolInput(event.target.value.toUpperCase())}
                  onBlur={() => applyInventoryFilter({ symbol: inventorySymbolInput })}
                  placeholder="例如 BTCUSDT"
                />
              </label>

              <label className="field">
                <span>开始日期</span>
                <input type="date" value={dateFrom} onChange={(event) => applyDateFilter({ dateFrom: event.target.value })} />
              </label>

              <label className="field">
                <span>结束日期</span>
                <input type="date" value={dateTo} onChange={(event) => applyDateFilter({ dateTo: event.target.value })} />
              </label>

              <div className="field-actions">
                <button type="button" className="btn light" onClick={clearInventoryFilters}>
                  清空筛选
                </button>
              </div>
            </div>

            <div className="workflow-summary-strip">
              <span className="tag red">问题总样本：{overview.problemTotal}</span>
              <span className="tag orange">当前筛选任务：{overview.taskTotal}</span>
              <span className="tag blue">当前页：{overview.taskPage}/{taskPageCount}</span>
            </div>

            <div className="workflow-summary-groups">
              <div className="workflow-summary-group">
                <strong>问题码分布</strong>
                <div className="workflow-summary-chip-list">
                  {overview.issueSummary.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={`workflow-summary-chip${inventoryIssueCode === item.code ? " active" : ""}`}
                      onClick={() => applyInventoryFilter({ issueCode: inventoryIssueCode === item.code ? "" : item.code })}
                    >
                      {item.code} · {item.count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="workflow-summary-group">
                <strong>场景分布</strong>
                <div className="workflow-summary-chip-list">
                  {overview.sceneSummary.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={`workflow-summary-chip${inventoryScene === item.code ? " active" : ""}`}
                      onClick={() => applyInventoryFilter({ scene: inventoryScene === item.code ? "" : item.code })}
                    >
                      {item.code} · {item.count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="workflow-summary-group">
                <strong>交易品种分布</strong>
                <div className="workflow-summary-chip-list">
                  {overview.symbolSummary.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={`workflow-summary-chip${inventorySymbol === item.code ? " active" : ""}`}
                      onClick={() => applyInventoryFilter({ symbol: inventorySymbol === item.code ? "" : item.code })}
                    >
                      {item.code} · {item.count}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {error ? <p className="danger-text">{error}</p> : null}
        {notice ? <p className="success-text">{notice}</p> : null}

        <div className="workflow-metric-grid">
          {overview.metrics.map((item) => (
            <article key={`${item.label}-${item.value}`} className="workflow-metric-card">
              <div className="workflow-card-head">
                <span className={`workflow-dot ${toneClass(item.tone)}`} />
                <span>{item.label}</span>
              </div>
              <strong>{item.value}</strong>
              <p className={toneClass(item.tone)}>{item.delta}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="workflow-ops-grid">
        <aside className="workflow-rail-card">
          <div className="workflow-section-head">
            <div>
              <h3>当前批次</h3>
              <p>{overview.focus || currentBatch?.focus || (inventoryMode ? "按数据库问题库存汇总失败、未通过、无回测样本" : "系统内策略生成 / 回测 / 发布工作流")}</p>
            </div>
            <span className="tag green">{modeLabel(mode)}</span>
          </div>

          <div className="workflow-summary-grid">
            <div className="workflow-mini-stat">
              <span>任务总数</span>
              <strong>{summaryCounts.total}</strong>
            </div>
            <div className="workflow-mini-stat">
              <span>进行中</span>
              <strong>{summaryCounts.running}</strong>
            </div>
            <div className="workflow-mini-stat">
              <span>成功</span>
              <strong>{summaryCounts.success}</strong>
            </div>
            <div className="workflow-mini-stat">
              <span>修复链路</span>
              <strong>{summaryCounts.repair}</strong>
            </div>
          </div>

          <div className="workflow-stage-rail">
            {stages.map((stage) => (
              <button
                key={stage.code}
                type="button"
                className={`workflow-rail-item${stageCode === stage.code ? " active" : ""}`}
                onClick={() => setStageCode(stage.code)}
              >
                <div className="workflow-rail-main">
                  <span className={`workflow-status-pill ${toneClass(stage.tone)}`}>{stage.title || stage.code}</span>
                  <strong>{stage.count}</strong>
                </div>
                <small>{stage.subtitle}</small>
              </button>
            ))}
            {!stages.length && !loading ? <div className="workflow-board-empty">当前批次暂无阶段数据</div> : null}
          </div>
        </aside>

        <div className="workflow-center-card">
          <div className="workflow-section-head">
            <div>
              <h3>{currentStage?.title || "阶段详情"}</h3>
              <p>{currentStage?.subtitle || (inventoryMode ? "从数据库问题库存里按阶段看当前筛选页的策略样本。" : "按真实工作流阶段查看当前批次策略流转。")}</p>
            </div>
            <span className="tag orange">当前可见 {filteredTasks.length}</span>
          </div>

          <div className="workflow-board-scroll">
            <div className="workflow-board-grid">
              {stages.map((stage) => {
                const stageTasks = tasks.filter((item) => item.stageCode === stage.code);
                return (
                  <section
                    key={stage.code}
                    className={`workflow-board-column${stageCode === stage.code ? " active" : ""}`}
                    onClick={() => setStageCode(stage.code)}
                  >
                    <div className="workflow-board-head">
                      <span className={`workflow-status-pill ${toneClass(stage.tone)}`}>{stage.title || stage.code}</span>
                      <strong>{stageTasks.length}</strong>
                    </div>
                    <div className="workflow-board-list">
                      {stageTasks.length > 0 ? (
                        stageTasks.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`workflow-board-card${selectedTask?.id === item.id ? " selected" : ""}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedTaskId(item.id);
                              setStageCode(item.stageCode);
                            }}
                          >
                            <div className="workflow-task-top">
                              <strong>{item.strategy}</strong>
                              <span className={`workflow-status-pill ${toneClass(statusTone(item.status))}`}>
                                {statusLabel(item.status)}
                              </span>
                            </div>
                            <div className="workflow-task-meta">
                              <span>{item.symbol || "-"}</span>
                              <span>{item.scene || "-"}</span>
                              <span>{item.owner || "-"}</span>
                            </div>
                            <p>{item.summary || item.issueReason || item.nextAction || "-"}</p>
                          </button>
                        ))
                      ) : (
                        <div className="workflow-board-empty">当前阶段暂无任务</div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="workflow-detail-card">
          <div className="workflow-section-head">
            <div>
              <h3>任务详情</h3>
              <p>选中一条策略，看它现在卡在哪、问题是什么、下一步该怎么处理。</p>
            </div>
          </div>

          {selectedTask ? (
            <div className="workflow-detail-stack">
              <div className="workflow-detail-block">
                <div className="workflow-detail-head">
                  <strong>{selectedTask.strategy}</strong>
                  <span className={`workflow-status-pill ${toneClass(statusTone(selectedTask.status))}`}>
                    {statusLabel(selectedTask.status)}
                  </span>
                </div>
                <div className="workflow-detail-meta">
                  <span>交易品种：{selectedTask.symbol || "-"}</span>
                  <span>场景：{selectedTask.scene || "-"}</span>
                  <span>阶段：{selectedTask.stageLabel || selectedTask.stageCode || "-"}</span>
                  <span>服务：{selectedTask.owner || "-"}</span>
                  <span>更新时间：{selectedTask.updateTime || "-"}</span>
                </div>
              </div>

              <div className="workflow-detail-block">
                <h4>当前状态</h4>
                <p>{selectedTask.summary || "-"}</p>
              </div>

              {selectedTask.issueReason ? (
                <div className="workflow-detail-block">
                  <h4>问题原因</h4>
                  <p>{selectedTask.issueReason}</p>
                </div>
              ) : null}

              <div className="workflow-detail-block">
                <h4>问题标签</h4>
                <div className="workflow-chip-wrap">
                  {selectedTask.issues.length > 0 ? (
                    selectedTask.issues.map((item) => (
                      <span key={item} className="tag purple">
                        {item}
                      </span>
                    ))
                  ) : (
                    <span className="tag blue">暂无问题标签</span>
                  )}
                </div>
              </div>

              <div className="workflow-detail-block">
                <h4>下一步动作</h4>
                <p>{selectedTask.nextAction || "-"}</p>
              </div>

              <div className="workflow-detail-block">
                <h4>今日联动数据</h4>
                <div className="workflow-detail-meta">
                  <span>信号：{selectedTask.todaySignalCount ?? 0}</span>
                  <span>订单：{selectedTask.todayOrderCount ?? 0}</span>
                  <span>成交：{selectedTask.todayTradeCount ?? 0}</span>
                  <span>盈亏：{selectedTask.todayPnl ?? 0}</span>
                </div>
              </div>

              <div className="workflow-detail-block">
                <h4>批次信息</h4>
                <p>批次：{currentBatch?.name || overview.batchId || "-"}</p>
                <p>目标：{overview.focus || currentBatch?.focus || "-"}</p>
                <p>范围：{overview.scope || currentBatch?.scope || "-"}</p>
              </div>
            </div>
          ) : (
            <div className="workflow-board-empty">{loading ? "加载中..." : "当前模式下暂无任务"}</div>
          )}
        </aside>
      </div>

      <div className="workflow-bottom-grid">
        <div className="workflow-funnel-card">
          <div className="workflow-section-head">
            <div>
              <h3>全链路追踪</h3>
              <p>把信号、订单、成交、持仓和盈亏闭环放在一个视角里看。</p>
            </div>
            <span className="tag blue">真实统计</span>
          </div>
          <div className="workflow-trace-list">
            {overview.trace.map((item) => (
              <div key={`${item.step}-${item.value}`} className="workflow-trace-row">
                <div className="workflow-trace-head">
                  <span className={`workflow-status-pill ${toneClass(item.tone)}`}>{item.step}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="workflow-funnel-track">
                  <div className={`workflow-funnel-fill ${toneClass(item.tone)}`} style={{ width: item.rate || "0%" }} />
                </div>
                <div className="workflow-trace-foot">
                  <span>转化率 {item.rate}</span>
                  <span>{item.note}</span>
                </div>
              </div>
            ))}
            {!overview.trace.length && !loading ? <div className="workflow-board-empty">当前批次暂无链路追踪数据</div> : null}
          </div>
        </div>

        <div className="workflow-timeline-card">
          <div className="workflow-section-head">
            <div>
              <h3>事件时间线</h3>
              <p>按时间顺序看本批次策略如何流动、哪里回流、哪里卡住。</p>
            </div>
          </div>
          <div className="workflow-timeline-list">
            {overview.timeline.map((item) => (
              <article key={`${item.time}-${item.title}`} className="workflow-timeline-row">
                <div className="workflow-timeline-time">{item.time || "-"}</div>
                <div className="workflow-timeline-body">
                  <div className="workflow-detail-head">
                    <strong>{item.title || "-"}</strong>
                    <span className={`workflow-status-pill ${toneClass(item.tone)}`}>{item.tone}</span>
                  </div>
                  <p>{item.detail || "-"}</p>
                </div>
              </article>
            ))}
            {!overview.timeline.length && !loading ? <div className="workflow-board-empty">当前批次暂无事件时间线</div> : null}
          </div>
        </div>
      </div>

      {inventoryMode && taskPageCount > 1 ? (
        <div className="workflow-pagination">
          <span>
            当前第 {overview.taskPage} / {taskPageCount} 页，共 {overview.taskTotal} 条
          </span>
          <div className="workflow-pagination-actions">
            <button
              type="button"
              className="btn light sm"
              disabled={overview.taskPage <= 1}
              onClick={() => setTaskPage((value) => Math.max(1, value - 1))}
            >
              上一页
            </button>
            <button
              type="button"
              className="btn light sm"
              disabled={overview.taskPage >= taskPageCount}
              onClick={() => setTaskPage((value) => Math.min(taskPageCount, value + 1))}
            >
              下一页
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default WorkbenchWorkflowPage;
