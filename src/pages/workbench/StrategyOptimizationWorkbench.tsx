import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { hasActionPermission } from "../../lib/permission";
import {
  fetchQuantDailyReview,
  fetchQuantDailyReviewList,
  fetchStrategyOptimizationDetail,
  fetchStrategyOptimizationOverview,
  fetchWorkflowOverview,
  refreshStrategyOptimization,
} from "../../lib/workbenchApi";

type LoopTone = "blue" | "green" | "orange" | "red" | "purple";

type GapFillConversion = {
  submittedCount: number;
  generationSuccessCount: number;
  generationFailedCount: number;
  backtestCreatedCount: number;
  backtestSuccessCount: number;
  backtestFailedCount: number;
  livePublishedCount: number;
  activePublishedCount: number;
  generationSuccessRate: number;
  backtestSuccessRate: number;
  publishRate: number;
  latestUpdateTime: string;
};

type AutomationStatus = {
  state: string;
  running: boolean;
  updateTime: string;
  data: Record<string, any> | null;
};

type OptimizationItem = {
  symbol: string;
  scene: string;
  text: string;
  requiredActiveCount: number;
  activeCount: number;
  shortageCount: number;
  status: string;
  generationMemorySummary: string;
  sceneMemorySummary: string;
  selectionMemorySummary: string;
  qualityEventCount: number;
  qualityFailureCount: number;
  qualitySuccessCount: number;
  qualityNearPassCount: number;
  reserveCandidateCount: number;
  reserveShortageCount: number;
  gapFillSubmittedCount: number;
  gapFillPublishedCount: number;
  gapFillPublishRate: number;
  gapFillConversion: GapFillConversion;
  latestQualityReasonCode: string;
  qualityMaxSeverity: number;
};

type OptimizationOverview = {
  text: string;
  summaryDays: number;
  requiredActiveCount: number;
  trackedSymbolCount: number;
  shortageSceneCount: number;
  satisfiedSceneCount: number;
  generationMemoryReadyCount: number;
  sceneMemoryReadyCount: number;
  selectionMemoryReadyCount: number;
  qualitySnapshotReadyCount: number;
  gapFillConversion: GapFillConversion;
  memoryRefreshStatus: AutomationStatus;
  autoEvolutionStatus: AutomationStatus;
  items: OptimizationItem[];
};

type OptimizationEvent = {
  eventType: string;
  reasonCode: string;
  reasonText: string;
  severity: number;
  strategyName: string;
  strategyVersion: string;
  eventTime: string;
};

type OptimizationDetail = {
  symbol: string;
  scene: string;
  summaryDays: number;
  generationMemorySummary: string;
  sceneMemorySummary: string;
  selectionMemorySummary: string;
  qualitySnapshot: {
    eventCount?: number;
    successCount?: number;
    failureCount?: number;
    nearPassCount?: number;
    reserveCandidateCount?: number;
    maxSeverity?: number;
    latestReasonCode?: string;
    latestEventTime?: string;
  };
  recentEvents: OptimizationEvent[];
};

type EvolutionTask = {
  id: string;
  symbol: string;
  scene: string;
  status: string;
};

type EvolutionLoopSnapshot = {
  problemTotal: number;
  taskTotal: number;
  runningCount: number;
  successCount: number;
  latestUpdateTime: string;
  tasks: EvolutionTask[];
};

type ReviewAiAdvice = {
  summary: string;
  systemStability: string;
  pnlAssessment: string;
  signalLogicAssessment: string;
  shouldEvolve: boolean;
  evolvePriority: string;
  evolveReason: string;
  keyProblems: string[];
  operationSuggestions: string[];
  codeSuggestions: string[];
};

type ReviewAiInsight = {
  quantId: string;
  tradeDate: string;
  generatedAt: string;
  strategySummary: string;
  realizedPnl: string;
  advice: ReviewAiAdvice;
};

type ReviewAiSnapshot = {
  items: ReviewAiInsight[];
  latest: ReviewAiInsight | null;
  total: number;
};

type MemoryCard = {
  key: string;
  title: string;
  highlights: string[];
};

type OptimizationDecision = {
  label: string;
  tone: LoopTone;
  summary: string;
  reason: string;
  systemAction: string;
  manualAction: string;
  manualNeeded: boolean;
  autoRunning: boolean;
  attentionScore: number;
};

const SCENE_OPTIONS = [
  { value: "", label: "全部场景" },
  { value: "trend", label: "趋势" },
  { value: "channel", label: "通道" },
  { value: "breakout", label: "突破" },
  { value: "range", label: "震荡" },
  { value: "reversal", label: "反转" },
];

const emptyGapFillConversion: GapFillConversion = {
  submittedCount: 0,
  generationSuccessCount: 0,
  generationFailedCount: 0,
  backtestCreatedCount: 0,
  backtestSuccessCount: 0,
  backtestFailedCount: 0,
  livePublishedCount: 0,
  activePublishedCount: 0,
  generationSuccessRate: 0,
  backtestSuccessRate: 0,
  publishRate: 0,
  latestUpdateTime: "",
};

const emptyAutomationStatus: AutomationStatus = {
  state: "",
  running: false,
  updateTime: "",
  data: null,
};

const emptyOverview: OptimizationOverview = {
  text: "15m",
  summaryDays: 30,
  requiredActiveCount: 2,
  trackedSymbolCount: 0,
  shortageSceneCount: 0,
  satisfiedSceneCount: 0,
  generationMemoryReadyCount: 0,
  sceneMemoryReadyCount: 0,
  selectionMemoryReadyCount: 0,
  qualitySnapshotReadyCount: 0,
  gapFillConversion: emptyGapFillConversion,
  memoryRefreshStatus: emptyAutomationStatus,
  autoEvolutionStatus: emptyAutomationStatus,
  items: [],
};

const emptyDetail: OptimizationDetail = {
  symbol: "",
  scene: "",
  summaryDays: 30,
  generationMemorySummary: "",
  sceneMemorySummary: "",
  selectionMemorySummary: "",
  qualitySnapshot: {},
  recentEvents: [],
};

const emptyEvolutionSnapshot: EvolutionLoopSnapshot = {
  problemTotal: 0,
  taskTotal: 0,
  runningCount: 0,
  successCount: 0,
  latestUpdateTime: "",
  tasks: [],
};

const emptyReviewAiSnapshot: ReviewAiSnapshot = {
  items: [],
  latest: null,
  total: 0,
};

function normalizeGapFillConversion(raw: any): GapFillConversion {
  return {
    submittedCount: Number(raw?.submittedCount ?? 0) || 0,
    generationSuccessCount: Number(raw?.generationSuccessCount ?? 0) || 0,
    generationFailedCount: Number(raw?.generationFailedCount ?? 0) || 0,
    backtestCreatedCount: Number(raw?.backtestCreatedCount ?? 0) || 0,
    backtestSuccessCount: Number(raw?.backtestSuccessCount ?? 0) || 0,
    backtestFailedCount: Number(raw?.backtestFailedCount ?? 0) || 0,
    livePublishedCount: Number(raw?.livePublishedCount ?? 0) || 0,
    activePublishedCount: Number(raw?.activePublishedCount ?? 0) || 0,
    generationSuccessRate: Number(raw?.generationSuccessRate ?? 0) || 0,
    backtestSuccessRate: Number(raw?.backtestSuccessRate ?? 0) || 0,
    publishRate: Number(raw?.publishRate ?? 0) || 0,
    latestUpdateTime: String(raw?.latestUpdateTime ?? "").trim(),
  };
}

function normalizeAutomationStatus(raw: any): AutomationStatus {
  return {
    state: String(raw?.state ?? "").trim(),
    running: Boolean(raw?.running),
    updateTime: String(raw?.updateTime ?? "").trim(),
    data: raw?.data && typeof raw.data === "object" ? raw.data : null,
  };
}

function normalizeOverview(raw: any): OptimizationOverview {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    text: String(raw?.text ?? "15m").trim() || "15m",
    summaryDays: Number(raw?.summaryDays ?? 30) || 30,
    requiredActiveCount: Number(raw?.requiredActiveCount ?? 2) || 2,
    trackedSymbolCount: Number(raw?.trackedSymbolCount ?? 0) || 0,
    shortageSceneCount: Number(raw?.shortageSceneCount ?? 0) || 0,
    satisfiedSceneCount: Number(raw?.satisfiedSceneCount ?? 0) || 0,
    generationMemoryReadyCount: Number(raw?.generationMemoryReadyCount ?? 0) || 0,
    sceneMemoryReadyCount: Number(raw?.sceneMemoryReadyCount ?? 0) || 0,
    selectionMemoryReadyCount: Number(raw?.selectionMemoryReadyCount ?? 0) || 0,
    qualitySnapshotReadyCount: Number(raw?.qualitySnapshotReadyCount ?? 0) || 0,
    gapFillConversion: normalizeGapFillConversion(raw?.gapFillConversion),
    memoryRefreshStatus: normalizeAutomationStatus(raw?.memoryRefreshStatus),
    autoEvolutionStatus: normalizeAutomationStatus(raw?.autoEvolutionStatus),
    items: items.map((item: any) => ({
      symbol: String(item?.symbol ?? "").trim().toUpperCase(),
      scene: String(item?.scene ?? "").trim().toLowerCase(),
      text: String(item?.text ?? "").trim(),
      requiredActiveCount: Number(item?.requiredActiveCount ?? 0) || 0,
      activeCount: Number(item?.activeCount ?? 0) || 0,
      shortageCount: Number(item?.shortageCount ?? 0) || 0,
      status: String(item?.status ?? "").trim().toUpperCase(),
      generationMemorySummary: String(item?.generationMemorySummary ?? item?.memorySummary ?? "").trim(),
      sceneMemorySummary: String(item?.sceneMemorySummary ?? "").trim(),
      selectionMemorySummary: String(item?.selectionMemorySummary ?? "").trim(),
      qualityEventCount: Number(item?.qualityEventCount ?? 0) || 0,
      qualityFailureCount: Number(item?.qualityFailureCount ?? 0) || 0,
      qualitySuccessCount: Number(item?.qualitySuccessCount ?? 0) || 0,
      qualityNearPassCount: Number(item?.qualityNearPassCount ?? 0) || 0,
      reserveCandidateCount: Number(item?.reserveCandidateCount ?? 0) || 0,
      reserveShortageCount: Number(item?.reserveShortageCount ?? 0) || 0,
      gapFillSubmittedCount: Number(item?.gapFillSubmittedCount ?? 0) || 0,
      gapFillPublishedCount: Number(item?.gapFillPublishedCount ?? 0) || 0,
      gapFillPublishRate: Number(item?.gapFillPublishRate ?? 0) || 0,
      gapFillConversion: normalizeGapFillConversion(item?.gapFillConversion),
      latestQualityReasonCode: String(item?.latestQualityReasonCode ?? "").trim(),
      qualityMaxSeverity: Number(item?.qualityMaxSeverity ?? 0) || 0,
    })),
  };
}

function normalizeDetail(raw: any): OptimizationDetail {
  const qualitySnapshot = raw?.qualitySnapshot ?? {};
  const recentEvents = Array.isArray(raw?.recentEvents) ? raw.recentEvents : [];
  return {
    symbol: String(raw?.symbol ?? "").trim().toUpperCase(),
    scene: String(raw?.scene ?? "").trim().toLowerCase(),
    summaryDays: Number(raw?.summaryDays ?? 30) || 30,
    generationMemorySummary: String(raw?.generationMemorySummary ?? "").trim(),
    sceneMemorySummary: String(raw?.sceneMemorySummary ?? "").trim(),
    selectionMemorySummary: String(raw?.selectionMemorySummary ?? "").trim(),
    qualitySnapshot: {
      eventCount: Number(qualitySnapshot?.eventCount ?? 0) || 0,
      successCount: Number(qualitySnapshot?.successCount ?? 0) || 0,
      failureCount: Number(qualitySnapshot?.failureCount ?? 0) || 0,
      nearPassCount: Number(qualitySnapshot?.nearPassCount ?? 0) || 0,
      reserveCandidateCount: Number(qualitySnapshot?.reserveCandidateCount ?? 0) || 0,
      maxSeverity: Number(qualitySnapshot?.maxSeverity ?? 0) || 0,
      latestReasonCode: String(qualitySnapshot?.latestReasonCode ?? "").trim(),
      latestEventTime: String(qualitySnapshot?.latestEventTime ?? "").trim(),
    },
    recentEvents: recentEvents.map((item: any) => ({
      eventType: String(item?.eventType ?? "").trim(),
      reasonCode: String(item?.reasonCode ?? "").trim(),
      reasonText: String(item?.reasonText ?? "").trim(),
      severity: Number(item?.severity ?? 0) || 0,
      strategyName: String(item?.strategyName ?? "").trim(),
      strategyVersion: String(item?.strategyVersion ?? "").trim(),
      eventTime: String(item?.eventTime ?? "").trim(),
    })),
  };
}

function normalizeEvolutionSnapshot(raw: any): EvolutionLoopSnapshot {
  const summary = raw?.summary ?? {};
  const tasks = Array.isArray(raw?.tasks) ? raw.tasks : [];
  return {
    problemTotal: Number(summary?.problemTotal ?? raw?.problemTotal ?? 0) || 0,
    taskTotal: Number(summary?.taskTotal ?? raw?.taskTotal ?? 0) || 0,
    runningCount: Number(summary?.runningCount ?? raw?.runningCount ?? 0) || 0,
    successCount: Number(summary?.successCount ?? raw?.successCount ?? 0) || 0,
    latestUpdateTime: String(summary?.latestUpdateTime ?? raw?.latestUpdateTime ?? "").trim(),
    tasks: tasks.map((item: any) => ({
      id: String(item?.id ?? "").trim(),
      symbol: String(item?.symbol ?? "").trim().toUpperCase(),
      scene: String(item?.scene ?? "").trim().toLowerCase(),
      status: String(item?.status ?? "").trim().toUpperCase(),
    })),
  };
}

function normalizeStringList(value: any): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  }
  const text = String(value ?? "").trim();
  return text ? [text] : [];
}

function normalizeReviewAiAdvice(raw: any): ReviewAiAdvice | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const summary = String(raw?.summary ?? "").trim();
  const systemStability = String(raw?.systemStability ?? "").trim().toUpperCase();
  const pnlAssessment = String(raw?.pnlAssessment ?? "").trim().toUpperCase();
  const signalLogicAssessment = String(raw?.signalLogicAssessment ?? "").trim().toUpperCase();
  const shouldEvolve =
    raw?.shouldEvolve === true ||
    raw?.shouldEvolve === 1 ||
    String(raw?.shouldEvolve ?? "")
      .trim()
      .toLowerCase() === "true";
  if (!summary && !systemStability && !pnlAssessment && !signalLogicAssessment) {
    return null;
  }
  return {
    summary,
    systemStability,
    pnlAssessment,
    signalLogicAssessment,
    shouldEvolve,
    evolvePriority: String(raw?.evolvePriority ?? "").trim().toUpperCase(),
    evolveReason: String(raw?.evolveReason ?? "").trim(),
    keyProblems: normalizeStringList(raw?.keyProblems),
    operationSuggestions: normalizeStringList(raw?.operationSuggestions),
    codeSuggestions: normalizeStringList(raw?.codeSuggestions),
  };
}

function parseReviewAiInsight(row: any, raw: any): ReviewAiInsight | null {
  const jsonText = String(raw?.jsonContent ?? "").trim();
  if (!jsonText) {
    return null;
  }
  try {
    const report = JSON.parse(jsonText);
    const advice = normalizeReviewAiAdvice(report?.aiReview);
    if (!advice) {
      return null;
    }
    return {
      quantId: String(row?.quantId ?? "").trim(),
      tradeDate: String(row?.tradeDate ?? "").trim(),
      generatedAt: String(row?.generatedAt ?? "").trim(),
      strategySummary: String(row?.strategySummary ?? "").trim(),
      realizedPnl: String(row?.realizedPnl ?? "").trim(),
      advice,
    };
  } catch {
    return null;
  }
}

function normalizeReviewAiSnapshot(items: Array<ReviewAiInsight | null | undefined>): ReviewAiSnapshot {
  const normalized = items.filter(Boolean) as ReviewAiInsight[];
  return {
    items: normalized,
    latest: normalized[0] ?? null,
    total: normalized.length,
  };
}

function sceneLabel(scene: string) {
  return SCENE_OPTIONS.find((item) => item.value === scene)?.label ?? (scene || "-");
}

function eventTone(eventType: string) {
  const value = String(eventType ?? "").trim().toUpperCase();
  if (value === "SUCCESS") return "green";
  if (value === "NEAR_PASS") return "purple";
  return "red";
}

function reviewAdviceTone(advice: ReviewAiAdvice | null | undefined): LoopTone {
  if (!advice) {
    return "blue";
  }
  if (
    advice.systemStability === "RISK" ||
    advice.pnlAssessment === "POOR" ||
    advice.signalLogicAssessment === "BAD"
  ) {
    return "red";
  }
  if (advice.shouldEvolve || advice.systemStability === "WATCH" || advice.signalLogicAssessment === "WATCH") {
    return "orange";
  }
  if (advice.systemStability === "STABLE" && advice.pnlAssessment === "GOOD" && advice.signalLogicAssessment === "GOOD") {
    return "green";
  }
  return "blue";
}

function toneClassName(tone: LoopTone) {
  return `workflow-tone-${tone}`;
}

function activeProgress(activeCount: number, requiredActiveCount: number) {
  if (!Number.isFinite(activeCount) || !Number.isFinite(requiredActiveCount) || requiredActiveCount <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((activeCount / requiredActiveCount) * 100)));
}

function automationStateLabel(status: AutomationStatus) {
  if (status.running) return "运行中";
  const state = String(status.state ?? "").trim().toLowerCase();
  if (state === "success") return "最近成功";
  if (state === "failed") return "最近失败";
  if (state === "idle" || state === "stopped") return "待机";
  return state ? status.state : "未启动";
}

function automationTone(status: AutomationStatus): LoopTone {
  if (status.running) return "blue";
  const state = String(status.state ?? "").trim().toLowerCase();
  if (state === "success") return "green";
  if (state === "failed") return "red";
  if (state === "idle" || state === "stopped") return "orange";
  return "blue";
}

function parseMemoryHighlights(text: string, limit = 4) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\-\*\d\.\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, limit);
}

function formatReasonCode(reasonCode: string) {
  const code = String(reasonCode ?? "").trim().toLowerCase();
  if (!code || code === "-") {
    return "";
  }
  if (code.includes("scene_mismatch")) return "场景不匹配";
  if (code.includes("too_few_signals")) return "信号过少";
  if (code.includes("risk_block_too_much")) return "风控拦截过多";
  if (code.includes("low_fill_ratio")) return "成交转化率偏低";
  if (code.includes("oos_gate") || code.includes("out_of_sample")) return "样本外表现不过关";
  if (code.includes("forward_pnl")) return "前推收益不理想";
  if (code.includes("validate_pnl") && code.includes("forward_pnl")) return "验证期赚钱但前推期亏损";
  if (code.includes("compile")) return "生成代码未通过编译校验";
  if (code.includes("loss_too_deep")) return "亏损或回撤过深";
  if (code.includes("exit_asymmetry")) return "出场结构不对称";
  if (code.includes("drift")) return "实盘与回测偏差偏大";
  if (code.includes("reserve_shortage")) return "替补候选不足";
  if (code.includes("no_candidate")) return "没有可用候选";
  return code.replace(/[_\-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function isSevereReason(reasonCode: string) {
  const code = String(reasonCode ?? "").trim().toLowerCase();
  return (
    code.includes("loss_too_deep") ||
    code.includes("exit_asymmetry") ||
    code.includes("scene_mismatch") ||
    code.includes("drift") ||
    code.includes("forward_pnl")
  );
}

function fallbackLatestIssue(item: OptimizationItem | null, detail: OptimizationDetail) {
  return detail.qualitySnapshot.latestReasonCode || item?.latestQualityReasonCode || "-";
}

function buildOptimizationDecision(
  item: OptimizationItem,
  latestReasonCode: string,
  evolutionTasks: EvolutionTask[],
): OptimizationDecision {
  const latestReason = formatReasonCode(latestReasonCode);
  const autoRunning = evolutionTasks.some((task) => task.status === "RUNNING" || task.status === "PENDING");
  const repeatedFailure =
    item.qualityFailureCount >= 3 ||
    item.gapFillConversion.backtestFailedCount >= 3 ||
    item.gapFillConversion.generationFailedCount >= 3;
  const publishBlocked = item.gapFillSubmittedCount >= 3 && item.gapFillPublishedCount <= 0;
  const noReserve = item.shortageCount > 0 && item.reserveCandidateCount <= 0;

  if (isSevereReason(latestReasonCode) || repeatedFailure || publishBlocked) {
    return {
      label: "需人工关注",
      tone: "red",
      summary: "这里已经不是单纯的缺口问题，最近结果显示质量或稳定性有明显风险。",
      reason: latestReason || "最近失败次数偏多，自动链路暂时还没有把质量拉回来。",
      systemAction: autoRunning
        ? "系统还会继续跑当前这轮生成或回测，但短期内不建议只靠自动重试。"
        : "系统会把失败经验继续沉淀进优化记忆，用于约束下一轮生成。",
      manualAction:
        item.activeCount > 0
          ? "建议人工复核实盘表现；如果策略已经明显拖累结果，可以先到实盘运行页下线，再让系统按改进意见重生一版。"
          : "建议人工检查场景选择和策略选择方向，确认不是提示词或样本方向本身就偏了。",
      manualNeeded: true,
      autoRunning,
      attentionScore: 1000 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (autoRunning) {
    return {
      label: "自动处理中",
      tone: "blue",
      summary: "系统已经识别到问题，并且正在走生成、回测或发布链路。",
      reason: latestReason || "这个场景已有自动进化任务在跑。",
      systemAction: "等待当前这轮自动升级完成，系统会根据结果决定是否真正发布到实盘。",
      manualAction: "当前无需重复发起，先观察这一轮自动任务的结果即可。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 700 + item.shortageCount * 50,
    };
  }

  if (item.shortageCount > 0) {
    return {
      label: noReserve ? "需要补强" : "等待补齐",
      tone: "orange",
      summary: "当前活跃策略数量不够，系统会继续补齐这个场景的武器库。",
      reason: latestReason || `当前活跃 ${item.activeCount}/${item.requiredActiveCount}，仍然存在缺口。`,
      systemAction:
        item.reserveCandidateCount > 0
          ? "系统会优先从已有候选继续回测和发布。"
          : "系统会在后续轮次继续生成新候选来补这个缺口。",
      manualAction: noReserve
        ? "如果这个场景长期没有候选补上来，建议人工确认它是否仍值得保留，或补充更明确的策略方向。"
        : "当前先让系统自动补齐，通常不需要人工介入。",
      manualNeeded: noReserve,
      autoRunning: false,
      attentionScore: 400 + item.shortageCount * 80 + item.reserveShortageCount * 20,
    };
  }

  return {
    label: "运行正常",
    tone: "green",
    summary: "当前没有明显缺口，系统会继续监控、复盘并择优升级。",
    reason: latestReason || "最近没有出现需要优先处理的异常信号。",
    systemAction: "系统当前以监控、复盘和质量退化时的自动触发为主。",
    manualAction: "当前无需人工操作。",
    manualNeeded: false,
    autoRunning: false,
    attentionScore: item.qualityFailureCount * 10 + item.shortageCount * 10,
  };
}

export function StrategyOptimizationWorkbench() {
  const canRefresh = hasActionPermission("workflow.batchRerun") || hasActionPermission("workflow.rerun");
  const [overview, setOverview] = useState<OptimizationOverview>(emptyOverview);
  const [evolutionSnapshot, setEvolutionSnapshot] = useState<EvolutionLoopSnapshot>(emptyEvolutionSnapshot);
  const [reviewAiSnapshot, setReviewAiSnapshot] = useState<ReviewAiSnapshot>(emptyReviewAiSnapshot);
  const [detail, setDetail] = useState<OptimizationDetail>(emptyDetail);
  const [loading, setLoading] = useState(true);
  const [reviewAiLoading, setReviewAiLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [sceneFilter, setSceneFilter] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("");
  const [requiredActiveCount, setRequiredActiveCount] = useState(2);
  const [summaryDays] = useState(90);
  const [selectedKey, setSelectedKey] = useState("");

  const loadOverview = useCallback(async (showInitialLoading = false) => {
    if (showInitialLoading) {
      setLoading(true);
    }
    setError("");
    try {
      const today = new Date();
      const dateTo = today.toISOString().slice(0, 10);
      const dateFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [optimizationRaw, evolutionRaw] = await Promise.all([
        fetchStrategyOptimizationOverview({
          text: "15m",
          requiredActiveCount,
          summaryDays,
        }),
        fetchWorkflowOverview({
          mode: "evolution",
          inventoryMode: "problem",
          batchId: "",
          batchLimit: 8,
          taskLimit: 80,
          taskPage: 1,
          taskPageSize: 80,
          dateFrom,
          dateTo,
        }).catch(() => null),
      ]);
      setOverview(normalizeOverview(optimizationRaw));
      setEvolutionSnapshot(evolutionRaw ? normalizeEvolutionSnapshot(evolutionRaw) : emptyEvolutionSnapshot);
    } catch (err: any) {
      setOverview(emptyOverview);
      setEvolutionSnapshot(emptyEvolutionSnapshot);
      setError(String(err?.message ?? err ?? "加载策略优化总览失败"));
    } finally {
      setLoading(false);
    }
  }, [requiredActiveCount, summaryDays]);

  const loadReviewAiSnapshot = useCallback(async () => {
    setReviewAiLoading(true);
    try {
      const listRaw = await fetchQuantDailyReviewList({ days: 7, limit: 6 });
      const rows = Array.isArray(listRaw?.items) ? listRaw.items.slice(0, 3) : [];
      if (!rows.length) {
        setReviewAiSnapshot(emptyReviewAiSnapshot);
        return;
      }
      const details = await Promise.all(
        rows.map(async (row: any) => {
          try {
            const reviewRaw = await fetchQuantDailyReview({
              quantId: String(row?.quantId ?? "").trim(),
              tradeDate: String(row?.tradeDate ?? "").trim(),
            });
            return parseReviewAiInsight(row, reviewRaw);
          } catch {
            return null;
          }
        }),
      );
      setReviewAiSnapshot(normalizeReviewAiSnapshot(details));
    } catch {
      setReviewAiSnapshot(emptyReviewAiSnapshot);
    } finally {
      setReviewAiLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (symbol: string, scene: string) => {
    if (!symbol || !scene) {
      setDetail(emptyDetail);
      return;
    }
    setDetailLoading(true);
    setDetailError("");
    try {
      const raw = await fetchStrategyOptimizationDetail({
        symbol,
        scene,
        summaryDays,
        eventLimit: 30,
      });
      setDetail(normalizeDetail(raw));
    } catch (err: any) {
      setDetail(emptyDetail);
      setDetailError(String(err?.message ?? err ?? "加载策略优化详情失败"));
    } finally {
      setDetailLoading(false);
    }
  }, [summaryDays]);

  useEffect(() => {
    void loadOverview(true);
    void loadReviewAiSnapshot();
  }, [loadOverview, loadReviewAiSnapshot]);

  const filteredItems = useMemo(() => {
    const wantedSymbol = symbolFilter.trim().toUpperCase();
    return overview.items.filter((item) => {
      if (sceneFilter && item.scene !== sceneFilter) {
        return false;
      }
      if (wantedSymbol && !item.symbol.includes(wantedSymbol)) {
        return false;
      }
      return true;
    });
  }, [overview.items, sceneFilter, symbolFilter]);

  useEffect(() => {
    const firstKey = filteredItems[0] ? `${filteredItems[0].symbol}|${filteredItems[0].scene}` : "";
    if (!selectedKey || !filteredItems.some((item) => `${item.symbol}|${item.scene}` === selectedKey)) {
      setSelectedKey(firstKey);
    }
  }, [filteredItems, selectedKey]);

  const selectedItem = useMemo(
    () => filteredItems.find((item) => `${item.symbol}|${item.scene}` === selectedKey) ?? filteredItems[0] ?? null,
    [filteredItems, selectedKey],
  );

  const prioritizedItems = useMemo(() => {
    return filteredItems
      .map((item) => {
        const relatedTasks = evolutionSnapshot.tasks.filter(
          (task) => task.symbol === item.symbol && task.scene === item.scene,
        );
        return {
          key: `${item.symbol}|${item.scene}`,
          item,
          decision: buildOptimizationDecision(item, item.latestQualityReasonCode, relatedTasks),
        };
      })
      .sort((left, right) => {
        if (right.decision.attentionScore !== left.decision.attentionScore) {
          return right.decision.attentionScore - left.decision.attentionScore;
        }
        if (right.item.shortageCount !== left.item.shortageCount) {
          return right.item.shortageCount - left.item.shortageCount;
        }
        return right.item.qualityFailureCount - left.item.qualityFailureCount;
      });
  }, [evolutionSnapshot.tasks, filteredItems]);

  const selectedEvolutionTasks = useMemo(() => {
    if (!selectedItem) {
      return [];
    }
    return evolutionSnapshot.tasks.filter((task) => task.symbol === selectedItem.symbol && task.scene === selectedItem.scene);
  }, [evolutionSnapshot.tasks, selectedItem]);

  const selectedDecision = useMemo(() => {
    if (!selectedItem) {
      return null;
    }
    return buildOptimizationDecision(selectedItem, fallbackLatestIssue(selectedItem, detail), selectedEvolutionTasks);
  }, [detail, selectedEvolutionTasks, selectedItem]);

  const manualAttentionCount = useMemo(
    () => prioritizedItems.filter((entry) => entry.decision.manualNeeded).length,
    [prioritizedItems],
  );

  const autoProcessingCount = useMemo(
    () => prioritizedItems.filter((entry) => entry.decision.autoRunning).length,
    [prioritizedItems],
  );

  const latestReviewAdvice = reviewAiSnapshot.latest?.advice ?? null;

  const overallDecision = useMemo(() => {
    if (manualAttentionCount > 0) {
      return {
        label: "需要人工跟进",
        tone: "red" as LoopTone,
        summary: `当前有 ${manualAttentionCount} 个场景更适合人工复核，不建议只靠自动重试。`,
      };
    }
    if (autoProcessingCount > 0) {
      return {
        label: "系统自动处理中",
        tone: "blue" as LoopTone,
        summary: `当前有 ${autoProcessingCount} 个场景正在自动补强或升级，先观察结果最合适。`,
      };
    }
    if (overview.shortageSceneCount > 0) {
      return {
        label: "仍有场景缺口",
        tone: "orange" as LoopTone,
        summary: `当前还有 ${overview.shortageSceneCount} 个场景没补齐，但系统链路是通的。`,
      };
    }
    return {
      label: "闭环运行正常",
      tone: "green" as LoopTone,
      summary: "当前没有明显缺口，系统会继续监控、复盘并择优升级实盘策略。",
    };
  }, [autoProcessingCount, manualAttentionCount, overview.shortageSceneCount]);

  const memoryCards = useMemo(() => {
    const sections = [
      { key: "generation", title: "生成经验", text: detail.generationMemorySummary || selectedItem?.generationMemorySummary || "" },
      { key: "scene", title: "场景提醒", text: detail.sceneMemorySummary || selectedItem?.sceneMemorySummary || "" },
      { key: "selection", title: "选择提醒", text: detail.selectionMemorySummary || selectedItem?.selectionMemorySummary || "" },
    ];
    return sections
      .map((section) => ({
        key: section.key,
        title: section.title,
        highlights: parseMemoryHighlights(section.text, 4),
      }))
      .filter((section) => section.highlights.length) as MemoryCard[];
  }, [
    detail.generationMemorySummary,
    detail.sceneMemorySummary,
    detail.selectionMemorySummary,
    selectedItem?.generationMemorySummary,
    selectedItem?.sceneMemorySummary,
    selectedItem?.selectionMemorySummary,
  ]);

  const compactRecentEvents = useMemo(() => detail.recentEvents.slice(0, 4), [detail.recentEvents]);

  useEffect(() => {
    if (!selectedItem) {
      setDetail(emptyDetail);
      return;
    }
    void loadDetail(selectedItem.symbol, selectedItem.scene);
  }, [loadDetail, selectedItem?.scene, selectedItem?.symbol]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");
    setNotice("");
    try {
      const data = await refreshStrategyOptimization({
        mode: "recent",
        lookbackDays: 30,
        summaryDays,
      });
      setNotice(
        `系统经验已刷新，新增事件 ${Number(data?.insertedEvents ?? 0) || 0}，更新摘要 ${
          Number(data?.refreshedSummaryCount ?? 0) || 0
        }`,
      );
      await loadOverview();
      await loadReviewAiSnapshot();
      if (selectedItem) {
        await loadDetail(selectedItem.symbol, selectedItem.scene);
      }
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "刷新策略优化经验失败"));
    } finally {
      setRefreshing(false);
    }
  };

  const handleBackfill = async () => {
    setBackfilling(true);
    setError("");
    setNotice("");
    try {
      const data = await refreshStrategyOptimization({
        mode: "backfill",
        lookbackDays: 365,
        summaryDays,
      });
      setNotice(
        `历史样本已回灌，新增事件 ${Number(data?.insertedEvents ?? 0) || 0}，更新摘要 ${
          Number(data?.refreshedSummaryCount ?? 0) || 0
        }`,
      );
      await loadOverview();
      await loadReviewAiSnapshot();
      if (selectedItem) {
        await loadDetail(selectedItem.symbol, selectedItem.scene);
      }
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "历史样本回灌失败"));
    } finally {
      setBackfilling(false);
    }
  };

  return (
    <div className="workflow-band-card opt-workbench-card">
      <PageLoadingOverlay visible={loading} text="正在加载策略优化数据..." />

      <div className="workflow-band-head">
        <div>
          <h2>策略优化工作台</h2>
          <p>这里不再展示工程内部流水线，只保留系统结论、优先级、自动动作和人工动作。</p>
        </div>
        <div className="workflow-toolbar-group">
          <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
          <span className="tag blue">订阅品种 {overview.trackedSymbolCount}</span>
          <span className="tag orange">缺口场景 {overview.shortageSceneCount}</span>
        </div>
      </div>

      <div className="workflow-filter-panel opt-filter-panel">
        <div className="workflow-filter-grid opt-filter-grid opt-filter-grid-compact">
          <label className="field">
            <span>场景</span>
            <select value={sceneFilter} onChange={(event) => setSceneFilter(event.target.value)}>
              {SCENE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>交易品种</span>
            <input
              value={symbolFilter}
              onChange={(event) => setSymbolFilter(event.target.value.toUpperCase())}
              placeholder="例如 BTCUSDT"
            />
          </label>

          <label className="field">
            <span>目标活跃数</span>
            <input
              type="number"
              min={1}
              max={10}
              value={requiredActiveCount}
              onChange={(event) => setRequiredActiveCount(Math.max(1, Math.min(10, Number(event.target.value) || 1)))}
            />
          </label>

          <div className="field field-actions">
            <button type="button" className="btn light" onClick={() => void loadOverview()} disabled={loading}>
              刷新列表
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void handleRefresh()}
              disabled={refreshing || !canRefresh}
            >
              {refreshing ? "刷新中..." : "刷新系统经验"}
            </button>
            <button
              type="button"
              className="btn light"
              onClick={() => void handleBackfill()}
              disabled={backfilling || !canRefresh}
            >
              {backfilling ? "回灌中..." : "补全历史经验"}
            </button>
          </div>
        </div>
      </div>

      {error ? <p className="danger-text">{error}</p> : null}
      {notice ? <p className="success-text">{notice}</p> : null}

      <section className="opt-summary-grid">
        <article className="opt-summary-card">
          <div className="workflow-card-head">
            <span className={`workflow-dot ${toneClassName(overallDecision.tone)}`} />
            <span>系统当前结论</span>
          </div>
          <strong>{overallDecision.label}</strong>
          <p>{overallDecision.summary}</p>
        </article>

        <article className="opt-summary-card">
          <div className="workflow-card-head">
            <span className={`workflow-dot ${toneClassName(automationTone(overview.autoEvolutionStatus))}`} />
            <span>自动进化</span>
          </div>
          <strong>{automationStateLabel(overview.autoEvolutionStatus)}</strong>
          <p>
            {autoProcessingCount > 0
              ? `当前有 ${autoProcessingCount} 个场景正在自动升级或补强。`
              : "当前没有正在运行的自动进化任务。"}
          </p>
        </article>

        <article className="opt-summary-card">
          <div className="workflow-card-head">
            <span className="workflow-dot workflow-tone-orange" />
            <span>缺口与储备</span>
          </div>
          <strong>{overview.shortageSceneCount}</strong>
          <p>
            已满足 {overview.satisfiedSceneCount} 个场景，仍有 {overview.shortageSceneCount} 个场景需要继续补齐。
          </p>
        </article>

        <article className="opt-summary-card">
          <div className="workflow-card-head">
            <span className="workflow-dot workflow-tone-purple" />
            <span>已落到实盘</span>
          </div>
          <strong>{overview.gapFillConversion.livePublishedCount}</strong>
          <p>
            最近补库提交 {overview.gapFillConversion.submittedCount} 次，真正发布到实盘 {overview.gapFillConversion.livePublishedCount} 次。
          </p>
        </article>
      </section>

      <section className="opt-simple-panel">
        <div className="workflow-section-head">
          <div>
            <h3>当前最值得关注的事</h3>
            <p>先判断系统是在自动解决问题，还是已经进入需要人工判断的区间。</p>
          </div>
          <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
        </div>

        <div className="opt-conclusion-grid">
          <article className="opt-conclusion-card">
            <h4>系统在自动做什么</h4>
            <p>
              {overview.autoEvolutionStatus.running
                ? "系统正在执行实盘策略的自动升级链路。"
                : "系统当前以监控、复盘和等待下一轮触发为主。"}
            </p>
            <p>自动进化状态：{automationStateLabel(overview.autoEvolutionStatus)}。</p>
            <p>经验刷新状态：{automationStateLabel(overview.memoryRefreshStatus)}。</p>
          </article>

          <article className="opt-conclusion-card">
            <h4>现在是否需要人工</h4>
            <p>
              {manualAttentionCount > 0
                ? `当前有 ${manualAttentionCount} 个场景需要人工复核，系统自己短期内还没有把质量拉回来。`
                : "当前没有必须马上人工处理的场景，先让系统继续自动跑。"}
            </p>
          </article>

          <article className="opt-conclusion-card">
            <h4>最近复盘建议</h4>
            <p>{latestReviewAdvice?.summary || "最近没有可用的 AI 日末复盘建议。"}</p>
          </article>
        </div>
      </section>

      <div className="opt-main-grid opt-main-grid-simplified">
        <div className="opt-list-panel">
          <div className="workflow-section-head">
            <div>
              <h3>优先关注清单</h3>
              <p>按“最值得先处理”的顺序排好，只看系统结论和动作建议。</p>
            </div>
            <span className="tag blue">当前 {prioritizedItems.length}</span>
          </div>

          <div className="opt-list-grid">
            {prioritizedItems.map(({ key, item, decision }) => (
              <button
                key={key}
                type="button"
                className={`opt-list-card${selectedKey === key ? " active" : ""}`}
                onClick={() => setSelectedKey(key)}
              >
                <div className="opt-list-card-top">
                  <strong>
                    {item.symbol} / {sceneLabel(item.scene)}
                  </strong>
                  <span className={`tag ${toneClassName(decision.tone)}`}>{decision.label}</span>
                </div>

                <div className="opt-list-card-meta">
                  <span>{item.text || overview.text}</span>
                  <span>
                    活跃 {item.activeCount}/{item.requiredActiveCount}
                  </span>
                  <span>已发布 {item.gapFillPublishedCount}</span>
                </div>

                <div className="opt-progress">
                  <div
                    className="opt-progress-bar"
                    style={{ width: `${activeProgress(item.activeCount, item.requiredActiveCount)}%` }}
                  />
                </div>

                <p>
                  <strong>系统判断：</strong>
                  {decision.reason}
                </p>
                <p>
                  <strong>系统动作：</strong>
                  {decision.systemAction}
                </p>
                <p>
                  <strong>人工动作：</strong>
                  {decision.manualAction}
                </p>
              </button>
            ))}

            {!loading && !prioritizedItems.length ? (
              <div className="workflow-board-empty">当前筛选下没有需要展示的优化项。</div>
            ) : null}
          </div>
        </div>

        <div className="opt-detail-panel">
          <div className="workflow-section-head">
            <div>
              <h3>当前项建议</h3>
              <p>直接回答三件事：为什么关注它、系统正在做什么、人工现在该不该动。</p>
            </div>
            {selectedItem ? (
              <span className={`tag ${selectedDecision ? toneClassName(selectedDecision.tone) : "blue"}`}>
                {selectedItem.symbol} / {sceneLabel(selectedItem.scene)}
              </span>
            ) : null}
          </div>

          {detailError ? <p className="danger-text">{detailError}</p> : null}

          {selectedItem && selectedDecision ? (
            <div className="opt-detail-stack">
              <div className="opt-detail-summary opt-detail-summary-simple">
                <div className="workflow-mini-stat">
                  <span>当前活跃</span>
                  <strong>{selectedItem.activeCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>缺口数量</span>
                  <strong>{selectedItem.shortageCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>候选储备</span>
                  <strong>{selectedItem.reserveCandidateCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>发布到实盘</span>
                  <strong>{selectedItem.gapFillPublishedCount}</strong>
                </div>
              </div>

              <section className="opt-conclusion-block">
                <div className="workflow-detail-head">
                  <strong>系统结论</strong>
                  <span className={`workflow-status-pill ${toneClassName(selectedDecision.tone)}`}>
                    {selectedDecision.label}
                  </span>
                </div>
                <div className="opt-conclusion-grid">
                  <article className="opt-conclusion-card">
                    <h4>为什么关注它</h4>
                    <p>{selectedDecision.summary}</p>
                    <p>{selectedDecision.reason}</p>
                  </article>

                  <article className="opt-conclusion-card">
                    <h4>系统正在做什么</h4>
                    <p>{selectedDecision.systemAction}</p>
                    <p>
                      最近问题：
                      {fallbackLatestIssue(selectedItem, detail) !== "-"
                        ? formatReasonCode(fallbackLatestIssue(selectedItem, detail))
                        : "暂无明显异常"}
                    </p>
                  </article>

                  <article className="opt-conclusion-card">
                    <h4>人工现在做什么</h4>
                    <p>{selectedDecision.manualAction}</p>
                  </article>
                </div>
              </section>

              <section className="opt-memory-block">
                <div className="workflow-detail-head">
                  <strong>系统已经学到了什么</strong>
                  <span className="tag blue">{memoryCards.length}</span>
                </div>
                {memoryCards.length ? (
                  <div className="opt-memory-grid opt-memory-grid-simple">
                    {memoryCards.map((memory) => (
                      <article key={memory.key} className="opt-memory-highlight-card">
                        <h4>{memory.title}</h4>
                        <div className="opt-memory-highlight-list">
                          {memory.highlights.map((line, index) => (
                            <div key={`${memory.key}-${index}`} className="opt-memory-highlight-item">
                              {line}
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p>这个场景暂时还没有足够的结构化经验，先继续让系统积累样本。</p>
                )}
              </section>

              <section className="opt-quality-block">
                <div className="workflow-detail-head">
                  <strong>最近结果</strong>
                  <span className="tag light">{detail.qualitySnapshot.latestEventTime || "-"}</span>
                </div>
                <div className="workflow-detail-meta">
                  <span>成功 {detail.qualitySnapshot.successCount ?? 0}</span>
                  <span>失败 {detail.qualitySnapshot.failureCount ?? 0}</span>
                  <span>临近通过 {detail.qualitySnapshot.nearPassCount ?? 0}</span>
                  <span>最近事件 {detail.qualitySnapshot.eventCount ?? 0}</span>
                </div>
                <div className="opt-event-list">
                  {detailLoading ? <div className="workflow-board-empty">详情加载中...</div> : null}
                  {!detailLoading &&
                    compactRecentEvents.map((item, index) => (
                      <article key={`${item.eventTime}-${item.reasonCode}-${index}`} className="opt-event-row">
                        <div className="opt-event-row-top">
                          <span className={`tag ${eventTone(item.eventType)}`}>{item.eventType || "-"}</span>
                          <strong>{formatReasonCode(item.reasonCode) || item.reasonCode || "-"}</strong>
                          <span className="tag blue">{item.eventTime || "-"}</span>
                        </div>
                        <p>{item.reasonText || "暂无补充说明。"}</p>
                      </article>
                    ))}
                  {!detailLoading && !compactRecentEvents.length ? (
                    <div className="workflow-board-empty">当前没有最近事件记录。</div>
                  ) : null}
                </div>
              </section>

              <section className="opt-quality-block">
                <div className="workflow-detail-head">
                  <strong>最近系统级复盘建议</strong>
                  <span className={`tag ${latestReviewAdvice ? toneClassName(reviewAdviceTone(latestReviewAdvice)) : "blue"}`}>
                    {reviewAiLoading ? "加载中" : latestReviewAdvice ? "已更新" : "暂无数据"}
                  </span>
                </div>
                {latestReviewAdvice ? (
                  <div className="opt-review-summary">
                    <p>{latestReviewAdvice.summary || "最近复盘没有额外摘要。"}</p>
                    {latestReviewAdvice.operationSuggestions.length ? (
                      <div className="opt-manual-hints">
                        {latestReviewAdvice.operationSuggestions.slice(0, 3).map((suggestion) => (
                          <div key={suggestion} className="opt-manual-hint">
                            {suggestion}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p>最近复盘没有额外操作建议。</p>
                    )}
                  </div>
                ) : (
                  <p>最近没有可展示的日末复盘建议。</p>
                )}
              </section>
            </div>
          ) : (
            <div className="workflow-board-empty">{loading ? "总览加载中..." : "请先选择一个 symbol + scene"}</div>
          )}
        </div>
      </div>

      <section className="opt-simple-panel">
        <div className="workflow-section-head">
          <div>
            <h3>可以人工做的操作</h3>
            <p>默认还是让系统自己跑，只有下面这些情况才建议人工介入。</p>
          </div>
          <span className="tag purple">人工介入说明</span>
        </div>

        <div className="opt-manual-hints">
          <div className="opt-manual-hint">如果某个实盘策略持续亏损，且系统结论已经变成“需人工关注”，建议直接在实盘运行页下线它，再让系统按改进意见重新生成并回测。</div>
          <div className="opt-manual-hint">如果某个场景长期有缺口，而且一直没有候选补上来，建议人工复核该场景是否还需要保留，或补充更明确的策略方向。</div>
          <div className="opt-manual-hint">如果系统已经在“自动处理中”，通常先不要重复发起同一轮升级，避免噪音覆盖真实结果。</div>
        </div>
      </section>
    </div>
  );
}
