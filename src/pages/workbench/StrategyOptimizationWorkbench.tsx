import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { hasActionPermission } from "../../lib/permission";
import {
  fetchQuantDailyReview,
  fetchQuantDailyReviewList,
  fetchWorkflowOverview,
  fetchStrategyOptimizationDetail,
  fetchStrategyOptimizationOverview,
  refreshStrategyOptimization,
} from "../../lib/workbenchApi";

type OptimizationItem = {
  symbol: string;
  scene: string;
  text: string;
  requiredActiveCount: number;
  activeCount: number;
  shortageCount: number;
  status: string;
  memorySummary: string;
  sceneMemorySummary: string;
  selectionMemorySummary: string;
  qualityEventCount: number;
  qualityFailureCount: number;
  qualitySuccessCount: number;
  qualityNearPassCount: number;
  reserveCandidateCount: number;
  reserveShortageCount: number;
  gapFillSubmittedCount: number;
  gapFillBacktestSuccessCount: number;
  gapFillPublishedCount: number;
  gapFillPublishRate: number;
  gapFillConversion: GapFillConversion;
  latestQualityReasonCode: string;
  qualityMaxSeverity: number;
};

type GapFillSourceConversion = {
  source: string;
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
  sourceBreakdown: GapFillSourceConversion[];
};

type OptimizationOverview = {
  text: string;
  summaryDays: number;
  requiredActiveCount: number;
  trackedSymbolCount: number;
  trackedSymbols: string[];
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
  symbol: string;
  scene: string;
  eventType: string;
  sourceStage: string;
  reasonCode: string;
  reasonText: string;
  severity: number;
  strategyName: string;
  strategyVersion: string;
  archetype: string;
  eventTime: string;
  scoreImpact: number;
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

type MemorySection = {
  key: string;
  title: string;
  text: string;
};

type LoopTone = "blue" | "green" | "orange" | "red" | "purple";

type LoopMetric = {
  label: string;
  value: string;
};

type LoopStage = {
  id: string;
  title: string;
  shortTitle: string;
  tone: LoopTone;
  stateLabel: string;
  value: string;
  summary: string;
  detail: string;
  metrics: LoopMetric[];
};

type EvolutionIssueSummary = {
  code: string;
  count: number;
};

type EvolutionTask = {
  id: string;
  symbol: string;
  scene: string;
  strategy: string;
  stageLabel: string;
  status: string;
  updateTime: string;
  primaryIssueCode: string;
  issueReason: string;
  nextAction: string;
  summary: string;
};

type EvolutionLoopSnapshot = {
  problemTotal: number;
  taskTotal: number;
  runningCount: number;
  successCount: number;
  latestUpdateTime: string;
  focus: string;
  issueSummary: EvolutionIssueSummary[];
  tasks: EvolutionTask[];
};

type AutomationStatus = {
  state: string;
  running: boolean;
  updateTime: string;
  data: Record<string, any> | null;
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
  status: string;
};

type ReviewAiInsight = {
  quantId: string;
  tradeDate: string;
  generatedAt: string;
  strategySummary: string;
  realizedPnl: string;
  fee: string;
  floatingPnl: string;
  tradeCount: string;
  advice: ReviewAiAdvice;
};

type ReviewAiSnapshot = {
  items: ReviewAiInsight[];
  latest: ReviewAiInsight | null;
  total: number;
  evolveCount: number;
  riskCount: number;
  latestSummary: string;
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
  sourceBreakdown: [],
};

const emptyOverview: OptimizationOverview = {
  text: "15m",
  summaryDays: 30,
  requiredActiveCount: 2,
  trackedSymbolCount: 0,
  trackedSymbols: [],
  shortageSceneCount: 0,
  satisfiedSceneCount: 0,
  generationMemoryReadyCount: 0,
  sceneMemoryReadyCount: 0,
  selectionMemoryReadyCount: 0,
  qualitySnapshotReadyCount: 0,
  gapFillConversion: emptyGapFillConversion,
  memoryRefreshStatus: { state: "", running: false, updateTime: "", data: null },
  autoEvolutionStatus: { state: "", running: false, updateTime: "", data: null },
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

const emptyEvolutionLoopSnapshot: EvolutionLoopSnapshot = {
  problemTotal: 0,
  taskTotal: 0,
  runningCount: 0,
  successCount: 0,
  latestUpdateTime: "",
  focus: "",
  issueSummary: [],
  tasks: [],
};

const emptyReviewAiSnapshot: ReviewAiSnapshot = {
  items: [],
  latest: null,
  total: 0,
  evolveCount: 0,
  riskCount: 0,
  latestSummary: "",
};

function normalizeOverview(raw: any): OptimizationOverview {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  const overviewGapFillConversion = normalizeGapFillConversion(raw?.gapFillConversion);
  return {
    text: String(raw?.text ?? "15m").trim() || "15m",
    summaryDays: Number(raw?.summaryDays ?? 30) || 30,
    requiredActiveCount: Number(raw?.requiredActiveCount ?? 2) || 2,
    trackedSymbolCount: Number(raw?.trackedSymbolCount ?? 0) || 0,
    trackedSymbols: Array.isArray(raw?.trackedSymbols)
      ? raw.trackedSymbols.map((item: unknown) => String(item ?? "").trim().toUpperCase()).filter(Boolean)
      : [],
    shortageSceneCount: Number(raw?.shortageSceneCount ?? 0) || 0,
    satisfiedSceneCount: Number(raw?.satisfiedSceneCount ?? 0) || 0,
    generationMemoryReadyCount: Number(raw?.generationMemoryReadyCount ?? 0) || 0,
    sceneMemoryReadyCount: Number(raw?.sceneMemoryReadyCount ?? 0) || 0,
    selectionMemoryReadyCount: Number(raw?.selectionMemoryReadyCount ?? 0) || 0,
    qualitySnapshotReadyCount: Number(raw?.qualitySnapshotReadyCount ?? 0) || 0,
    gapFillConversion: overviewGapFillConversion,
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
      memorySummary: String(item?.memorySummary ?? "").trim(),
      sceneMemorySummary: String(item?.sceneMemorySummary ?? "").trim(),
      selectionMemorySummary: String(item?.selectionMemorySummary ?? "").trim(),
      qualityEventCount: Number(item?.qualityEventCount ?? 0) || 0,
      qualityFailureCount: Number(item?.qualityFailureCount ?? 0) || 0,
      qualitySuccessCount: Number(item?.qualitySuccessCount ?? 0) || 0,
      qualityNearPassCount: Number(item?.qualityNearPassCount ?? 0) || 0,
      reserveCandidateCount: Number(item?.reserveCandidateCount ?? 0) || 0,
      reserveShortageCount: Number(item?.reserveShortageCount ?? 0) || 0,
      gapFillSubmittedCount: Number(item?.gapFillSubmittedCount ?? 0) || 0,
      gapFillBacktestSuccessCount: Number(item?.gapFillBacktestSuccessCount ?? 0) || 0,
      gapFillPublishedCount: Number(item?.gapFillPublishedCount ?? 0) || 0,
      gapFillPublishRate: Number(item?.gapFillPublishRate ?? 0) || 0,
      gapFillConversion: normalizeGapFillConversion(item?.gapFillConversion),
      latestQualityReasonCode: String(item?.latestQualityReasonCode ?? "").trim(),
      qualityMaxSeverity: Number(item?.qualityMaxSeverity ?? 0) || 0,
    })),
  };
}

function normalizeGapFillConversion(raw: any): GapFillConversion {
  const sourceBreakdown = Array.isArray(raw?.sourceBreakdown) ? raw.sourceBreakdown : [];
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
    sourceBreakdown: sourceBreakdown.map(normalizeGapFillSourceConversion),
  };
}

function normalizeGapFillSourceConversion(raw: any): GapFillSourceConversion {
  return {
    source: String(raw?.source ?? "UNKNOWN").trim().toUpperCase() || "UNKNOWN",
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
      symbol: String(item?.symbol ?? "").trim().toUpperCase(),
      scene: String(item?.scene ?? "").trim().toLowerCase(),
      eventType: String(item?.eventType ?? "").trim(),
      sourceStage: String(item?.sourceStage ?? "").trim(),
      reasonCode: String(item?.reasonCode ?? "").trim(),
      reasonText: String(item?.reasonText ?? "").trim(),
      severity: Number(item?.severity ?? 0) || 0,
      strategyName: String(item?.strategyName ?? "").trim(),
      strategyVersion: String(item?.strategyVersion ?? "").trim(),
      archetype: String(item?.archetype ?? "").trim(),
      eventTime: String(item?.eventTime ?? "").trim(),
      scoreImpact: Number(item?.scoreImpact ?? 0) || 0,
    })),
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

function normalizeEvolutionLoopSnapshot(raw: any): EvolutionLoopSnapshot {
  const summary = raw?.summary ?? {};
  const latestBatch = Array.isArray(raw?.batches) && raw.batches.length ? raw.batches[0] : null;
  const issueSummary = Array.isArray(raw?.issueSummary) ? raw.issueSummary : [];
  const tasks = Array.isArray(raw?.tasks) ? raw.tasks : [];
  const topProblem = issueSummary[0];
  return {
    problemTotal: Number(summary?.problemTotal ?? raw?.problemTotal ?? 0) || 0,
    taskTotal: Number(summary?.taskTotal ?? raw?.taskTotal ?? 0) || 0,
    runningCount: Number(summary?.runningCount ?? raw?.runningCount ?? 0) || 0,
    successCount: Number(summary?.successCount ?? raw?.successCount ?? 0) || 0,
    latestUpdateTime: String(summary?.latestUpdateTime ?? latestBatch?.latestUpdateTime ?? latestBatch?.updatedAt ?? "").trim(),
    focus: String(topProblem?.code ?? latestBatch?.focus ?? latestBatch?.focusCode ?? "").trim(),
    issueSummary: issueSummary
      .map((item: any) => ({
        code: String(item?.code ?? "").trim(),
        count: Number(item?.count ?? 0) || 0,
      }))
      .filter((item: EvolutionIssueSummary) => item.code),
    tasks: tasks.map((item: any) => ({
      id: String(item?.id ?? "").trim(),
      symbol: String(item?.symbol ?? "").trim().toUpperCase(),
      scene: String(item?.scene ?? "").trim().toLowerCase(),
      strategy: String(item?.strategy ?? "").trim(),
      stageLabel: String(item?.stageLabel ?? "").trim(),
      status: String(item?.status ?? "").trim().toUpperCase(),
      updateTime: String(item?.updateTime ?? "").trim(),
      primaryIssueCode: String(item?.primaryIssueCode ?? "").trim(),
      issueReason: String(item?.issueReason ?? "").trim(),
      nextAction: String(item?.nextAction ?? "").trim(),
      summary: String(item?.summary ?? "").trim(),
    })),
  };
}

function normalizeStringList(value: any): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter(Boolean);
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
  const evolveReason = String(raw?.evolveReason ?? "").trim();
  const keyProblems = normalizeStringList(raw?.keyProblems);
  const operationSuggestions = normalizeStringList(raw?.operationSuggestions);
  const codeSuggestions = normalizeStringList(raw?.codeSuggestions);
  const status = String(raw?.status ?? "").trim().toUpperCase();
  const shouldEvolve =
    raw?.shouldEvolve === true ||
    raw?.shouldEvolve === 1 ||
    String(raw?.shouldEvolve ?? "")
      .trim()
      .toLowerCase() === "true";
  if (
    !summary &&
    !systemStability &&
    !pnlAssessment &&
    !signalLogicAssessment &&
    !evolveReason &&
    !keyProblems.length &&
    !operationSuggestions.length &&
    !codeSuggestions.length
  ) {
    return null;
  }
  return {
    summary,
    systemStability,
    pnlAssessment,
    signalLogicAssessment,
    shouldEvolve,
    evolvePriority: String(raw?.evolvePriority ?? "").trim().toUpperCase(),
    evolveReason,
    keyProblems,
    operationSuggestions,
    codeSuggestions,
    status,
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
      fee: String(row?.fee ?? "").trim(),
      floatingPnl: String(row?.floatingPnl ?? "").trim(),
      tradeCount: String(row?.tradeCount ?? "").trim(),
      advice,
    };
  } catch {
    return null;
  }
}

function normalizeReviewAiSnapshot(items: Array<ReviewAiInsight | null | undefined>): ReviewAiSnapshot {
  const normalized = items.filter(Boolean) as ReviewAiInsight[];
  const latest = normalized[0] ?? null;
  const evolveCount = normalized.filter((item) => item.advice.shouldEvolve).length;
  const riskCount = normalized.filter((item) => {
    const stability = item.advice.systemStability;
    const pnl = item.advice.pnlAssessment;
    const signal = item.advice.signalLogicAssessment;
    return stability === "RISK" || pnl === "POOR" || signal === "BAD";
  }).length;
  return {
    items: normalized,
    latest,
    total: normalized.length,
    evolveCount,
    riskCount,
    latestSummary: latest?.advice.summary || "",
  };
}

function sceneLabel(scene: string) {
  return SCENE_OPTIONS.find((item) => item.value === scene)?.label ?? (scene || "-");
}

function statusLabel(status: string) {
  return status === "READY" ? "已满足" : "有缺口";
}

function statusTagClass(status: string) {
  return status === "READY" ? "green" : "orange";
}

function eventTone(eventType: string) {
  const value = String(eventType ?? "").trim().toUpperCase();
  if (value === "SUCCESS") return "green";
  if (value === "NEAR_PASS") return "purple";
  return "red";
}

function reviewStabilityLabel(value: string) {
  if (value === "STABLE") return "稳定";
  if (value === "RISK") return "高风险";
  if (value === "WATCH") return "需观察";
  return "-";
}

function reviewPnlLabel(value: string) {
  if (value === "GOOD") return "健康";
  if (value === "POOR") return "偏弱";
  if (value === "MEDIUM") return "一般";
  return "-";
}

function reviewSignalLabel(value: string) {
  if (value === "GOOD") return "正常";
  if (value === "BAD") return "需修正";
  if (value === "WATCH") return "需观察";
  return "-";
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

function activeProgress(activeCount: number, requiredActiveCount: number) {
  if (!Number.isFinite(activeCount) || !Number.isFinite(requiredActiveCount) || requiredActiveCount <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((activeCount / requiredActiveCount) * 100)));
}

function formatRate(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return "0%";
  }
  return `${Math.round(value * 100)}%`;
}

function ratioTone(value: number, goodThreshold: number, warnThreshold: number): LoopTone {
  if (!Number.isFinite(value)) {
    return "orange";
  }
  if (value >= goodThreshold) {
    return "green";
  }
  if (value >= warnThreshold) {
    return "orange";
  }
  return "red";
}

function toneClassName(tone: LoopTone) {
  return `workflow-tone-${tone}`;
}

function buildLoopGradient(stages: LoopStage[]) {
  if (!stages.length) {
    return "conic-gradient(#dbe4f0 0deg 360deg)";
  }
  const colorMap: Record<LoopTone, string> = {
    blue: "#bfdbfe",
    green: "#86efac",
    orange: "#fdba74",
    red: "#fca5a5",
    purple: "#c4b5fd",
  };
  const step = 360 / stages.length;
  const parts = stages.map((stage, index) => {
    const start = Math.round(index * step);
    const end = Math.round((index + 1) * step);
    return `${colorMap[stage.tone]} ${start}deg ${end}deg`;
  });
  return `conic-gradient(${parts.join(", ")})`;
}

function sourceLabel(value: string) {
  const source = String(value || "").toUpperCase();
  if (source === "CLASSIC_TEMPLATE") return "经典";
  if (source === "NEAR_PASS_REPAIR") return "修复";
  if (source === "LIVE_DERIVED") return "实盘参考";
  if (source === "EXPLORATION") return "探索";
  return "未知";
}

function automationStateLabel(status: AutomationStatus) {
  if (status.running) return "运行中";
  const state = status.state.toLowerCase();
  if (state === "success") return "最近成功";
  if (state === "failed") return "最近失败";
  if (state === "idle" || state === "stopped") return "待机";
  return state ? status.state : "未启动";
}

function automationTone(status: AutomationStatus): LoopTone {
  if (status.running) return "blue";
  const state = status.state.toLowerCase();
  if (state === "success") return "green";
  if (state === "failed") return "red";
  if (state === "idle" || state === "stopped") return "orange";
  return "blue";
}

function formatAutomationUpdateTime(status: AutomationStatus) {
  const value = String(status.updateTime || "").trim();
  if (!value) {
    return "-";
  }
  if (/^\d+$/.test(value)) {
    const timestamp = Number(value);
    if (Number.isFinite(timestamp) && timestamp > 0) {
      return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
    }
  }
  return value;
}

function workflowTaskTone(status: string): LoopTone {
  const value = String(status ?? "").trim().toUpperCase();
  if (value === "SUCCESS" || value === "ACTIVE") return "green";
  if (value === "RUNNING" || value === "PENDING") return "blue";
  if (value === "SKIPPED" || value === "SUSPENDED") return "orange";
  if (value === "FAILED") return "red";
  return "purple";
}

function workflowTaskStatusLabel(status: string) {
  const value = String(status ?? "").trim().toUpperCase();
  if (value === "SUCCESS") return "已完成";
  if (value === "RUNNING") return "运行中";
  if (value === "PENDING") return "等待中";
  if (value === "SKIPPED") return "已跳过";
  if (value === "FAILED") return "失败";
  if (value === "SUSPENDED") return "已挂起";
  if (value === "ACTIVE") return "已生效";
  return value || "-";
}

function compactText(value: string, limit = 120) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) {
    return "";
  }
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

function parseMemoryHighlights(text: string, limit = 5) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\-\*\d\.\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, limit);
}

function fallbackLatestIssue(item: OptimizationItem | null, detail: OptimizationDetail) {
  return detail.qualitySnapshot.latestReasonCode || item?.latestQualityReasonCode || "-";
}

function buildLoopStages(
  overview: OptimizationOverview,
  evolution: EvolutionLoopSnapshot,
  reviewSnapshot: ReviewAiSnapshot,
): LoopStage[] {
  const memoryReady =
    overview.generationMemoryReadyCount + overview.sceneMemoryReadyCount + overview.selectionMemoryReadyCount;
  const memoryTarget = Math.max(overview.trackedSymbolCount * 3, 1);
  const memoryRatio = memoryReady / memoryTarget;
  const coverageTotal = Math.max(overview.satisfiedSceneCount + overview.shortageSceneCount, 1);
  const coverageRatio = overview.satisfiedSceneCount / coverageTotal;
  const generationRatio = overview.gapFillConversion.generationSuccessRate || 0;
  const backtestRatio = overview.gapFillConversion.backtestSuccessRate || 0;
  const publishRatio = overview.gapFillConversion.publishRate || 0;

  let evolutionTone: LoopTone = "green";
  let evolutionLabel = "进化稳定";
  if (evolution.problemTotal > 0 && evolution.taskTotal <= 0) {
    evolutionTone = "red";
    evolutionLabel = "有问题待处理";
  } else if (evolution.runningCount > 0) {
    evolutionTone = "blue";
    evolutionLabel = "正在进化";
  } else if (evolution.taskTotal > 0 || evolution.problemTotal > 0) {
    evolutionTone = "orange";
    evolutionLabel = "有待观察";
  }

  const latestAdvice = reviewSnapshot.latest?.advice ?? null;
  const reviewTone = reviewAdviceTone(latestAdvice);
  if (reviewTone === "red") {
    evolutionTone = "red";
    evolutionLabel = "复盘提示高风险";
  } else if (reviewTone === "orange" && evolutionTone !== "red") {
    evolutionTone = "orange";
    evolutionLabel = "复盘建议继续优化";
  }

  return [
    {
      id: "memory",
      title: "经验沉淀",
      shortTitle: "沉淀",
      tone: ratioTone(memoryRatio, 0.85, 0.55),
      stateLabel: memoryReady >= memoryTarget ? "记忆已备齐" : "还在补记忆",
      value: `${memoryReady}/${memoryTarget}`,
      summary: "把最近的生成、场景、选择经验沉淀下来，后面的生成和优化才有学习材料。",
      detail: `当前已准备 ${memoryReady} 份优化记忆，目标 ${memoryTarget} 份，覆盖订阅品种最近 ${overview.summaryDays} 天的经验样本。`,
      metrics: [
        { label: "生成记忆", value: String(overview.generationMemoryReadyCount) },
        { label: "场景记忆", value: String(overview.sceneMemoryReadyCount) },
        { label: "选择记忆", value: String(overview.selectionMemoryReadyCount) },
        { label: "质量快照", value: String(overview.qualitySnapshotReadyCount) },
      ],
    },
    {
      id: "coverage",
      title: "库存覆盖",
      shortTitle: "覆盖",
      tone: ratioTone(coverageRatio, 0.8, 0.55),
      stateLabel: overview.shortageSceneCount > 0 ? "还有缺口" : "覆盖完整",
      value: `${overview.satisfiedSceneCount}/${coverageTotal}`,
      summary: "先看订阅品种和场景组合里，哪些已经有足够策略，哪些还在缺库。",
      detail: `当前已满足 ${overview.satisfiedSceneCount} 个场景组合，仍有 ${overview.shortageSceneCount} 个缺口等待补齐。`,
      metrics: [
        { label: "订阅品种", value: String(overview.trackedSymbolCount) },
        { label: "目标活跃数", value: String(overview.requiredActiveCount) },
        { label: "已满足场景", value: String(overview.satisfiedSceneCount) },
        { label: "缺口场景", value: String(overview.shortageSceneCount) },
      ],
    },
    {
      id: "generation",
      title: "策略生成",
      shortTitle: "生成",
      tone: ratioTone(generationRatio, 0.72, 0.45),
      stateLabel: overview.gapFillConversion.submittedCount > 0 ? "生成已运行" : "等待生成",
      value: formatRate(generationRatio),
      summary: "补库时先看生成成功率，生成失败多说明提示词、模板或代码结构还不稳。",
      detail: `当前提交 ${overview.gapFillConversion.submittedCount} 个补库任务，生成成功 ${overview.gapFillConversion.generationSuccessCount} 个，失败 ${overview.gapFillConversion.generationFailedCount} 个。`,
      metrics: [
        { label: "提交数", value: String(overview.gapFillConversion.submittedCount) },
        { label: "生成成功", value: String(overview.gapFillConversion.generationSuccessCount) },
        { label: "生成失败", value: String(overview.gapFillConversion.generationFailedCount) },
        { label: "成功率", value: formatRate(generationRatio) },
      ],
    },
    {
      id: "backtest",
      title: "回测筛选",
      shortTitle: "回测",
      tone: ratioTone(backtestRatio, 0.45, 0.2),
      stateLabel: overview.gapFillConversion.backtestCreatedCount > 0 ? "正在筛选质量" : "等待回测",
      value: formatRate(backtestRatio),
      summary: "生成出来不代表能上线，回测筛选负责把结构差、质量差的策略挡在外面。",
      detail: `当前创建 ${overview.gapFillConversion.backtestCreatedCount} 个回测任务，回测通过 ${overview.gapFillConversion.backtestSuccessCount} 个，失败 ${overview.gapFillConversion.backtestFailedCount} 个。`,
      metrics: [
        { label: "回测任务", value: String(overview.gapFillConversion.backtestCreatedCount) },
        { label: "回测通过", value: String(overview.gapFillConversion.backtestSuccessCount) },
        { label: "回测失败", value: String(overview.gapFillConversion.backtestFailedCount) },
        { label: "通过率", value: formatRate(backtestRatio) },
      ],
    },
    {
      id: "publish",
      title: "自动发布",
      shortTitle: "发布",
      tone: ratioTone(publishRatio, 0.25, 0.08),
      stateLabel: overview.gapFillConversion.livePublishedCount > 0 ? "已有上线结果" : "尚未上线",
      value: formatRate(publishRatio),
      summary: "补库真正有价值的结果，是回测通过后自动发布到实盘，变成可选武器。",
      detail: `当前已发布 ${overview.gapFillConversion.livePublishedCount} 个补库策略，其中 ${overview.gapFillConversion.activePublishedCount} 个仍处于活跃状态。`,
      metrics: [
        { label: "发布数", value: String(overview.gapFillConversion.livePublishedCount) },
        { label: "活跃发布", value: String(overview.gapFillConversion.activePublishedCount) },
        { label: "最后更新时间", value: overview.gapFillConversion.latestUpdateTime || "-" },
        { label: "发布率", value: formatRate(publishRatio) },
      ],
    },
    {
      id: "evolution",
      title: "实盘进化",
      shortTitle: "进化",
      tone: evolutionTone,
      stateLabel: evolutionLabel,
      value: evolution.problemTotal > 0 ? `${evolution.problemTotal} 个问题` : "闭环稳定",
      summary: "发布上线后还要继续观察实盘表现，把问题策略重新拉回优化链路，形成真正闭环。",
      detail: `当前识别 ${evolution.problemTotal} 个待优化问题，累计进化任务 ${evolution.taskTotal} 个，成功 ${evolution.successCount} 个，最近一次更新 ${evolution.latestUpdateTime || "-"}。`,
      metrics: [
        { label: "问题数", value: String(evolution.problemTotal) },
        { label: "任务数", value: String(evolution.taskTotal) },
        { label: "运行中", value: String(evolution.runningCount) },
        { label: "关注点", value: evolution.focus || "-" },
      ],
    },
  ];
}

export function StrategyOptimizationWorkbench() {
  const canRefresh = hasActionPermission("workflow.batchRerun") || hasActionPermission("workflow.rerun");
  const [overview, setOverview] = useState<OptimizationOverview>(emptyOverview);
  const [evolutionSnapshot, setEvolutionSnapshot] = useState<EvolutionLoopSnapshot>(emptyEvolutionLoopSnapshot);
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
  const [selectedLoopStageId, setSelectedLoopStageId] = useState("memory");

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
      const data = normalizeOverview(optimizationRaw);
      setOverview(data);
      setEvolutionSnapshot(evolutionRaw ? normalizeEvolutionLoopSnapshot(evolutionRaw) : emptyEvolutionLoopSnapshot);
    } catch (err: any) {
      setOverview(emptyOverview);
      setEvolutionSnapshot(emptyEvolutionLoopSnapshot);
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
      const data = normalizeDetail(
        await fetchStrategyOptimizationDetail({
          symbol,
          scene,
          summaryDays,
          eventLimit: 30,
        }),
      );
      setDetail(data);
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

  const matrixSymbols = useMemo(() => {
    const symbols = new Set<string>();
    filteredItems.forEach((item) => {
      if (item.symbol) {
        symbols.add(item.symbol);
      }
    });
    return Array.from(symbols.values());
  }, [filteredItems]);

  const matrixScenes = useMemo(() => {
    if (sceneFilter) {
      return SCENE_OPTIONS.filter((item) => item.value === sceneFilter);
    }
    return SCENE_OPTIONS.filter((item) => item.value);
  }, [sceneFilter]);

  const matrixMap = useMemo(() => {
    const map = new Map<string, OptimizationItem>();
    filteredItems.forEach((item) => {
      map.set(`${item.symbol}|${item.scene}`, item);
    });
    return map;
  }, [filteredItems]);

  const automationCards = useMemo(
    () => [
      {
        id: "memory-refresh",
        title: "记忆刷新",
        tone: automationTone(overview.memoryRefreshStatus),
        state: automationStateLabel(overview.memoryRefreshStatus),
        updateTime: formatAutomationUpdateTime(overview.memoryRefreshStatus),
        detail:
          Number(overview.memoryRefreshStatus.data?.insertedEvents ?? 0) > 0
            ? `最近新增 ${Number(overview.memoryRefreshStatus.data?.insertedEvents ?? 0)} 条经验事件`
            : "负责把失败、临近通过、实盘结果整理成系统记忆",
      },
      {
        id: "auto-evolution",
        title: "自动进化",
        tone: automationTone(overview.autoEvolutionStatus),
        state: automationStateLabel(overview.autoEvolutionStatus),
        updateTime: formatAutomationUpdateTime(overview.autoEvolutionStatus),
        detail:
          Number(overview.autoEvolutionStatus.data?.submittedCount ?? 0) > 0
            ? `最近自动发起 ${Number(overview.autoEvolutionStatus.data?.submittedCount ?? 0)} 个升级任务`
            : "负责把实盘短板自动拉回生成、回测、发布链路",
      },
    ],
    [overview.autoEvolutionStatus, overview.memoryRefreshStatus],
  );

  const memorySections = useMemo(() => {
    const sections: MemorySection[] = [
      { key: "generation", title: "生成建议", text: detail.generationMemorySummary },
      { key: "scene", title: "场景提醒", text: detail.sceneMemorySummary },
      { key: "selection", title: "选择提醒", text: detail.selectionMemorySummary },
    ];
    return sections.filter((item) => item.text);
  }, [detail.generationMemorySummary, detail.sceneMemorySummary, detail.selectionMemorySummary]);

  const memoryInsightCards = useMemo(
    () =>
      memorySections.map((item) => ({
        ...item,
        highlights: parseMemoryHighlights(item.text, 5),
      })),
    [memorySections],
  );

  const compactRecentEvents = useMemo(() => detail.recentEvents.slice(0, 8), [detail.recentEvents]);
  const recentEvolutionTasks = useMemo(() => evolutionSnapshot.tasks.slice(0, 6), [evolutionSnapshot.tasks]);
  const selectedEvolutionTasks = useMemo(() => {
    if (!selectedItem) {
      return [];
    }
    return evolutionSnapshot.tasks
      .filter((item) => item.symbol === selectedItem.symbol && item.scene === selectedItem.scene)
      .slice(0, 4);
  }, [evolutionSnapshot.tasks, selectedItem]);
  const topEvolutionIssues = useMemo(() => evolutionSnapshot.issueSummary.slice(0, 6), [evolutionSnapshot.issueSummary]);

  const loopStages = useMemo(
    () => buildLoopStages(overview, evolutionSnapshot, reviewAiSnapshot),
    [overview, evolutionSnapshot, reviewAiSnapshot],
  );
  const loopGradient = useMemo(() => buildLoopGradient(loopStages), [loopStages]);
  const selectedLoopStage = useMemo(
    () => loopStages.find((item) => item.id === selectedLoopStageId) ?? loopStages[0] ?? null,
    [loopStages, selectedLoopStageId],
  );
  const loopCenterLabel = useMemo(() => {
    if (overview.shortageSceneCount > 0) {
      return `缺口 ${overview.shortageSceneCount}`;
    }
    if (evolutionSnapshot.problemTotal > 0) {
      return `进化 ${evolutionSnapshot.problemTotal}`;
    }
    return "闭环稳定";
  }, [evolutionSnapshot.problemTotal, overview.shortageSceneCount]);

  useEffect(() => {
    if (!loopStages.length) {
      setSelectedLoopStageId("memory");
      return;
    }
    if (!loopStages.some((item) => item.id === selectedLoopStageId)) {
      setSelectedLoopStageId(loopStages[0].id);
    }
  }, [loopStages, selectedLoopStageId]);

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
        `优化记忆已刷新，新增事件 ${Number(data?.insertedEvents ?? 0) || 0}，刷新摘要 ${
          Number(data?.refreshedSummaryCount ?? 0) || 0
        }`,
      );
      await loadOverview();
      await loadReviewAiSnapshot();
      if (selectedItem) {
        await loadDetail(selectedItem.symbol, selectedItem.scene);
      }
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "刷新策略优化记忆失败"));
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
        `历史样本已回灌，新增事件 ${Number(data?.insertedEvents ?? 0) || 0}，刷新摘要 ${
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
          <p>只保留补库和优化真正需要的信息：哪里缺、哪里弱、下一步该先做什么。</p>
        </div>
        <div className="workflow-toolbar-group">
          <span className="tag blue">订阅品种 {overview.trackedSymbolCount}</span>
          <span className="tag orange">缺口场景 {overview.shortageSceneCount}</span>
          <span className="tag green">已满足 {overview.satisfiedSceneCount}</span>
          <span className="tag purple">
            补库发布 {overview.gapFillConversion.livePublishedCount}/{overview.gapFillConversion.submittedCount}
            （{formatRate(overview.gapFillConversion.publishRate)}）
          </span>
        </div>
      </div>

      {overview.gapFillConversion.sourceBreakdown.length ? (
        <div className="opt-source-strip">
          {overview.gapFillConversion.sourceBreakdown.slice(0, 5).map((item) => (
            <span key={item.source} className="opt-source-chip">
              {sourceLabel(item.source)}：发布 {item.livePublishedCount}/{item.submittedCount}（{formatRate(item.publishRate)}）
            </span>
          ))}
        </div>
      ) : null}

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
              {refreshing ? "刷新中..." : "刷新优化记忆"}
            </button>
            <button
              type="button"
              className="btn light"
              onClick={() => void handleBackfill()}
              disabled={backfilling || !canRefresh}
            >
              {backfilling ? "回灌中..." : "回灌历史记忆"}
            </button>
          </div>
        </div>
      </div>

      {error ? <p className="danger-text">{error}</p> : null}
      {notice ? <p className="success-text">{notice}</p> : null}

      <section className="opt-status-grid">
        {automationCards.map((card) => (
          <article key={card.id} className="opt-status-card">
            <div className="workflow-card-head">
              <span className={`workflow-dot ${toneClassName(card.tone)}`} />
              <span>{card.title}</span>
            </div>
            <strong>{card.state}</strong>
            <p>{card.detail}</p>
            <small>最近更新：{card.updateTime}</small>
          </article>
        ))}
      </section>

      <section className="opt-evolution-card">
        <div className="workflow-section-head">
          <div>
            <h3>自动进化回写</h3>
            <p>直接看最近自动进化做了什么、问题集中在哪，避免闭环只在后台运行。</p>
          </div>
          <span className={`tag ${toneClassName(automationTone(overview.autoEvolutionStatus))}`}>
            {automationStateLabel(overview.autoEvolutionStatus)}
          </span>
        </div>

        <div className="opt-evolution-grid">
          <section className="opt-evolution-panel">
            <div className="workflow-detail-head">
              <strong>最近任务</strong>
              <span className="tag blue">{recentEvolutionTasks.length}</span>
            </div>
            <div className="opt-evolution-list">
              {recentEvolutionTasks.map((item) => (
                <article key={`${item.id}-${item.updateTime}`} className="opt-evolution-row">
                  <div className="opt-evolution-row-top">
                    <strong>{item.symbol || "-"}</strong>
                    <span className="tag light">{sceneLabel(item.scene)}</span>
                    <span className={`tag ${toneClassName(workflowTaskTone(item.status))}`}>
                      {workflowTaskStatusLabel(item.status)}
                    </span>
                  </div>
                  <div className="opt-evolution-row-meta">
                    <span>{item.strategy || "-"}</span>
                    <span>{item.stageLabel || "-"}</span>
                    <span>{item.updateTime || "-"}</span>
                  </div>
                  <p>{compactText(item.summary || item.nextAction || item.issueReason, 140) || "暂无摘要"}</p>
                </article>
              ))}
              {!recentEvolutionTasks.length ? <div className="workflow-board-empty">最近还没有可展示的自动进化任务</div> : null}
            </div>
          </section>

          <section className="opt-evolution-panel">
            <div className="workflow-detail-head">
              <strong>当前集中问题</strong>
              <span className="tag orange">{topEvolutionIssues.length}</span>
            </div>
            <div className="opt-evolution-issue-cloud">
              {topEvolutionIssues.map((item) => (
                <span key={item.code} className="opt-evolution-issue-chip">
                  {item.code} · {item.count}
                </span>
              ))}
              {!topEvolutionIssues.length ? <div className="workflow-board-empty">当前没有集中问题分布</div> : null}
            </div>
            <div className="opt-evolution-summary">
              <div className="workflow-mini-stat">
                <span>问题总数</span>
                <strong>{evolutionSnapshot.problemTotal}</strong>
              </div>
              <div className="workflow-mini-stat">
                <span>累计任务</span>
                <strong>{evolutionSnapshot.taskTotal}</strong>
              </div>
              <div className="workflow-mini-stat">
                <span>运行中</span>
                <strong>{evolutionSnapshot.runningCount}</strong>
              </div>
              <div className="workflow-mini-stat">
                <span>当前焦点</span>
                <strong>{evolutionSnapshot.focus || "-"}</strong>
              </div>
            </div>
          </section>
        </div>
      </section>

      <section className="opt-matrix-card">
        <div className="workflow-section-head">
          <div>
            <h3>武器库矩阵</h3>
            <p>先看每个交易品种在五个场景下还缺多少，不用再靠翻列表摸索。</p>
          </div>
          <span className="tag blue">目标每格 {overview.requiredActiveCount}</span>
        </div>

        <div className="opt-matrix-grid">
          <div
            className="opt-matrix-row opt-matrix-head"
            style={{ gridTemplateColumns: `132px repeat(${Math.max(matrixScenes.length, 1)}, minmax(110px, 1fr))` }}
          >
            <span>品种</span>
            {matrixScenes.map((scene) => (
              <span key={`head-${scene.value}`}>{scene.label}</span>
            ))}
          </div>

          {matrixSymbols.map((symbol) => (
            <div
              key={symbol}
              className="opt-matrix-row"
              style={{ gridTemplateColumns: `132px repeat(${Math.max(matrixScenes.length, 1)}, minmax(110px, 1fr))` }}
            >
              <strong>{symbol}</strong>
              {matrixScenes.map((scene) => {
                const item = matrixMap.get(`${symbol}|${scene.value}`);
                const ready = item?.status === "READY";
                return (
                  <button
                    key={`${symbol}-${scene.value}`}
                    type="button"
                    className={`opt-matrix-cell ${ready ? "ready" : "shortage"}${
                      selectedKey === `${symbol}|${scene.value}` ? " active" : ""
                    }`}
                    onClick={() => setSelectedKey(`${symbol}|${scene.value}`)}
                  >
                    <strong>
                      {item ? `${item.activeCount}/${item.requiredActiveCount}` : `0/${overview.requiredActiveCount}`}
                    </strong>
                    <small>{item ? `${item.gapFillPublishedCount} 已发布` : "暂无"}</small>
                  </button>
                );
              })}
            </div>
          ))}

          {!matrixSymbols.length ? <div className="workflow-board-empty">当前筛选下暂无可展示的场景矩阵</div> : null}
        </div>
      </section>

      <section className="opt-loop-shell">
        <div className="opt-loop-visual-card">
          <div className="workflow-section-head">
            <div>
              <h3>闭环状态</h3>
              <p>从经验沉淀到实盘进化，先看整条链有没有卡在某一段。</p>
            </div>
            <span className={`tag ${selectedLoopStage ? toneClassName(selectedLoopStage.tone) : "blue"}`}>
              {selectedLoopStage?.stateLabel || "闭环观察"}
            </span>
          </div>

          <div className="opt-loop-ring" style={{ ["--loop-gradient" as any]: loopGradient }}>
            <div className="opt-loop-center">
              <span>策略优化</span>
              <strong>{loopCenterLabel}</strong>
              <small>目标是让武器库越来越满，发布越来越稳</small>
            </div>
            {loopStages.map((stage, index) => (
              <button
                key={stage.id}
                type="button"
                className={`opt-loop-node${selectedLoopStage?.id === stage.id ? " active" : ""}`}
                style={{ ["--loop-angle" as any]: `${-90 + index * (360 / Math.max(loopStages.length, 1))}deg` }}
                onClick={() => setSelectedLoopStageId(stage.id)}
              >
                <span className={`opt-loop-node-dot ${toneClassName(stage.tone)}`} />
                <strong>{stage.shortTitle}</strong>
                <small>{stage.value}</small>
              </button>
            ))}
          </div>
          <div className="opt-loop-mobile-list">
            {loopStages.map((stage) => (
              <button
                key={`${stage.id}-mobile`}
                type="button"
                className={`opt-loop-mobile-card${selectedLoopStage?.id === stage.id ? " active" : ""}`}
                onClick={() => setSelectedLoopStageId(stage.id)}
              >
                <div className="opt-loop-mobile-top">
                  <div className="opt-loop-mobile-title">
                    <span className={`opt-loop-node-dot ${toneClassName(stage.tone)}`} />
                    <strong>{stage.title}</strong>
                  </div>
                  <span className={`tag ${toneClassName(stage.tone)}`}>{stage.stateLabel}</span>
                </div>
                <div className="opt-loop-mobile-body">
                  <strong>{stage.value}</strong>
                  <span>{stage.summary}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="opt-loop-detail-card">
          <div className="workflow-detail-head">
            <strong>{selectedLoopStage?.title || "闭环详情"}</strong>
            {selectedLoopStage ? (
              <span className={`workflow-status-pill ${toneClassName(selectedLoopStage.tone)}`}>
                {selectedLoopStage.stateLabel}
              </span>
            ) : null}
          </div>
          <p className="opt-loop-detail-text">{selectedLoopStage?.summary || "当前没有可展示的闭环状态。"}</p>
          <div className="opt-loop-metric-grid">
            {(selectedLoopStage?.metrics || []).map((metric) => (
              <div key={`${selectedLoopStage?.id}-${metric.label}`} className="opt-loop-metric">
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </div>
            ))}
          </div>
          <p className="opt-loop-detail-text subtle">{selectedLoopStage?.detail || ""}</p>
          <div className="opt-loop-stage-strip">
            {loopStages.map((stage) => (
              <button
                key={`${stage.id}-strip`}
                type="button"
                className={`opt-loop-stage-pill${selectedLoopStage?.id === stage.id ? " active" : ""}`}
                onClick={() => setSelectedLoopStageId(stage.id)}
              >
                <span className={`opt-loop-node-dot ${toneClassName(stage.tone)}`} />
                {stage.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="opt-ai-shell">
        <div className="opt-ai-card">
          <div className="workflow-section-head">
            <div>
              <h3>最近 AI 复盘结论</h3>
              <p>把日末复盘里最值得关心的判断放到这里，看系统是卡在稳定性、盈亏结构，还是信号逻辑。</p>
            </div>
            <span
              className={`tag ${
                reviewAiSnapshot.latest ? toneClassName(reviewAdviceTone(reviewAiSnapshot.latest.advice)) : "blue"
              }`}
            >
              {reviewAiLoading
                ? "加载中"
                : reviewAiSnapshot.latest?.advice.shouldEvolve
                  ? "建议继续优化"
                  : reviewAiSnapshot.latest
                    ? "复盘已更新"
                    : "暂无数据"}
            </span>
          </div>

          {reviewAiSnapshot.latest ? (
            <div className="opt-ai-stack">
              <div className="opt-ai-meta">
                <span className="tag blue">{reviewAiSnapshot.latest.tradeDate || "-"}</span>
                <span className="tag light">{reviewAiSnapshot.latest.quantId || "-"}</span>
                <span className="tag purple">{reviewAiSnapshot.latest.strategySummary || "-"}</span>
              </div>

              <div className="opt-ai-metric-grid">
                <div className="opt-ai-metric">
                  <span>系统稳定性</span>
                  <strong>{reviewStabilityLabel(reviewAiSnapshot.latest.advice.systemStability)}</strong>
                </div>
                <div className="opt-ai-metric">
                  <span>盈亏质量</span>
                  <strong>{reviewPnlLabel(reviewAiSnapshot.latest.advice.pnlAssessment)}</strong>
                </div>
                <div className="opt-ai-metric">
                  <span>信号逻辑</span>
                  <strong>{reviewSignalLabel(reviewAiSnapshot.latest.advice.signalLogicAssessment)}</strong>
                </div>
                <div className="opt-ai-metric">
                  <span>建议进化</span>
                  <strong>
                    {reviewAiSnapshot.latest.advice.shouldEvolve
                      ? `是 / ${reviewAiSnapshot.latest.advice.evolvePriority || "MEDIUM"}`
                      : "否"}
                  </strong>
                </div>
              </div>

              <section className="opt-ai-block">
                <h4>AI 结论</h4>
                <p>{reviewAiSnapshot.latest.advice.summary || "最近复盘暂未给出结论。"}</p>
                {reviewAiSnapshot.latest.advice.evolveReason ? (
                  <p className="opt-ai-subtle">进化原因：{reviewAiSnapshot.latest.advice.evolveReason}</p>
                ) : null}
              </section>

              <div className="opt-ai-grid">
                <section className="opt-ai-block">
                  <h4>关键问题</h4>
                  {reviewAiSnapshot.latest.advice.keyProblems.length ? (
                    <ul>
                      {reviewAiSnapshot.latest.advice.keyProblems.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>最近复盘没有额外关键问题。</p>
                  )}
                </section>

                <section className="opt-ai-block">
                  <h4>运行建议</h4>
                  {reviewAiSnapshot.latest.advice.operationSuggestions.length ? (
                    <ul>
                      {reviewAiSnapshot.latest.advice.operationSuggestions.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>最近复盘没有额外运行建议。</p>
                  )}
                </section>

                <section className="opt-ai-block">
                  <h4>代码建议</h4>
                  {reviewAiSnapshot.latest.advice.codeSuggestions.length ? (
                    <ul>
                      {reviewAiSnapshot.latest.advice.codeSuggestions.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>最近复盘没有额外代码建议。</p>
                  )}
                </section>
              </div>
            </div>
          ) : (
            <div className="workflow-board-empty">
              {reviewAiLoading ? "正在加载最近 AI 复盘..." : "最近日末复盘里还没有可展示的 AI 建议。"}
            </div>
          )}
        </div>

        <div className="opt-ai-card">
          <div className="workflow-section-head">
            <div>
              <h3>最近复盘样本</h3>
              <p>这里不展开全部报告，只保留最近几次 AI 判断，方便快速看趋势有没有变好。</p>
            </div>
            <span className="tag blue">样本 {reviewAiSnapshot.total}</span>
          </div>

          <div className="opt-ai-review-list">
            {reviewAiSnapshot.items.map((item) => (
              <article key={`${item.quantId}-${item.tradeDate}`} className="opt-ai-review-row">
                <div className="opt-ai-review-top">
                  <strong>{item.tradeDate}</strong>
                  <span className={`tag ${toneClassName(reviewAdviceTone(item.advice))}`}>
                    {item.advice.shouldEvolve ? "继续优化" : "保持观察"}
                  </span>
                </div>
                <div className="opt-ai-review-meta">
                  <span>{item.quantId}</span>
                  <span>{item.strategySummary || "-"}</span>
                  <span>已实现 {item.realizedPnl || "-"}</span>
                </div>
                <p>{item.advice.summary || "暂无复盘摘要"}</p>
              </article>
            ))}
            {!reviewAiLoading && !reviewAiSnapshot.items.length ? (
              <div className="workflow-board-empty">最近没有带 AI 建议的复盘样本。</div>
            ) : null}
          </div>
        </div>
      </section>

      <div className="opt-main-grid">
        <div className="opt-list-panel">
          <div className="workflow-section-head">
            <div>
              <h3>缺口清单</h3>
              <p>先找最该补的格子，左边只看缺口和最近风险。</p>
            </div>
            <span className="tag blue">当前 {filteredItems.length}</span>
          </div>

          <div className="opt-list-grid">
            {filteredItems.map((item) => {
              const key = `${item.symbol}|${item.scene}`;
              return (
                <button
                  key={key}
                  type="button"
                  className={`opt-list-card${selectedKey === key ? " active" : ""}`}
                  onClick={() => setSelectedKey(key)}
                >
                  <div className="opt-list-card-top">
                    <strong>{item.symbol}</strong>
                    <span className={`tag ${statusTagClass(item.status)}`}>{statusLabel(item.status)}</span>
                  </div>

                  <div className="opt-list-card-meta">
                    <span>{sceneLabel(item.scene)}</span>
                    <span>{item.text || overview.text}</span>
                    <span>
                      活跃 {item.activeCount}/{item.requiredActiveCount}
                    </span>
                  </div>

                  <div className="opt-progress">
                    <div
                      className="opt-progress-bar"
                      style={{ width: `${activeProgress(item.activeCount, item.requiredActiveCount)}%` }}
                    />
                  </div>

                  <div className="opt-list-card-stats">
                    <span className="tag orange">缺口 {item.shortageCount}</span>
                    <span className="tag blue">候选 {item.reserveCandidateCount}</span>
                    <span className="tag green">发布 {item.gapFillPublishedCount}/{item.gapFillSubmittedCount}</span>
                    <span className="tag red">失败 {item.qualityFailureCount}</span>
                    <span className="tag purple">临近通过 {item.qualityNearPassCount}</span>
                  </div>

                  <p>{item.latestQualityReasonCode || "最近没有需要特别关注的问题"}</p>
                </button>
              );
            })}

            {!loading && !filteredItems.length ? <div className="workflow-board-empty">当前筛选下暂无优化项</div> : null}
          </div>
        </div>

        <div className="opt-detail-panel">
          <div className="workflow-section-head">
            <div>
              <h3>优化建议</h3>
              <p>右边只看系统结论，不再堆太多原始统计。</p>
            </div>
            {selectedItem ? (
              <span className="tag purple">
                {selectedItem.symbol} / {sceneLabel(selectedItem.scene)}
              </span>
            ) : null}
          </div>

          {detailError ? <p className="danger-text">{detailError}</p> : null}

          {selectedItem ? (
            <div className="opt-detail-stack">
              <div className="opt-detail-summary">
                <div className="workflow-mini-stat">
                  <span>当前活跃</span>
                  <strong>{selectedItem.activeCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>还缺多少</span>
                  <strong>{selectedItem.shortageCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>最近事件</span>
                  <strong>{detail.qualitySnapshot.eventCount ?? 0}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>候选样本</span>
                  <strong>{selectedItem.reserveCandidateCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>补库发布率</span>
                  <strong>{formatRate(selectedItem.gapFillPublishRate)}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>最新问题</span>
                  <strong>{fallbackLatestIssue(selectedItem, detail)}</strong>
                </div>
              </div>

              {memoryInsightCards.length ? (
                <div className="opt-memory-grid opt-memory-grid-compact">
                  {memoryInsightCards.map((item) => (
                    <section key={item.key} className="opt-memory-block">
                      <h4>{item.title}</h4>
                      <div className="opt-memory-highlight-list">
                        {item.highlights.map((line, index) => (
                          <div key={`${item.key}-${index}`} className="opt-memory-highlight-item">
                            {line}
                          </div>
                        ))}
                      </div>
                      <details className="opt-memory-details">
                        <summary>查看完整记忆</summary>
                        <pre>{item.text}</pre>
                      </details>
                    </section>
                  ))}
                </div>
              ) : (
                <section className="opt-memory-block">
                  <h4>优化记忆</h4>
                  <pre>当前还没有可用的结构化优化记忆，可以先继续积累样本。</pre>
                </section>
              )}

              <section className="opt-quality-block">
                <div className="workflow-detail-head">
                  <strong>最近质量概况</strong>
                  <span className="tag blue">{detail.qualitySnapshot.latestEventTime || "-"}</span>
                </div>
                <div className="workflow-detail-meta">
                  <span>成功 {detail.qualitySnapshot.successCount ?? 0}</span>
                  <span>失败 {detail.qualitySnapshot.failureCount ?? 0}</span>
                  <span>临近通过 {detail.qualitySnapshot.nearPassCount ?? 0}</span>
                  <span>候选样本 {detail.qualitySnapshot.reserveCandidateCount ?? selectedItem.reserveCandidateCount}</span>
                  <span>
                    补库转化 {selectedItem.gapFillConversion.backtestSuccessCount}/{selectedItem.gapFillConversion.submittedCount}
                    ，发布 {selectedItem.gapFillConversion.livePublishedCount}
                  </span>
                </div>
                {selectedItem.gapFillConversion.sourceBreakdown.length ? (
                  <div className="opt-source-strip compact">
                    {selectedItem.gapFillConversion.sourceBreakdown.slice(0, 5).map((item) => (
                      <span key={item.source} className="opt-source-chip">
                        {sourceLabel(item.source)} {item.livePublishedCount}/{item.submittedCount}（{formatRate(item.publishRate)}）
                      </span>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="opt-event-block">
                <div className="workflow-detail-head">
                  <strong>当前格子的自动进化</strong>
                  <span className="tag blue">{selectedEvolutionTasks.length} 条</span>
                </div>
                <div className="opt-evolution-list compact">
                  {selectedEvolutionTasks.map((item) => (
                    <article key={`${item.id}-${item.updateTime}`} className="opt-evolution-row">
                      <div className="opt-evolution-row-top">
                        <strong>{item.strategy || "-"}</strong>
                        <span className={`tag ${toneClassName(workflowTaskTone(item.status))}`}>
                          {workflowTaskStatusLabel(item.status)}
                        </span>
                      </div>
                      <div className="opt-evolution-row-meta">
                        <span>{item.primaryIssueCode || "-"}</span>
                        <span>{item.stageLabel || "-"}</span>
                        <span>{item.updateTime || "-"}</span>
                      </div>
                      <p>{compactText(item.nextAction || item.summary || item.issueReason, 140) || "暂无动作建议"}</p>
                    </article>
                  ))}
                  {!selectedEvolutionTasks.length ? (
                    <div className="workflow-board-empty">这个品种 / 场景最近还没有进入自动进化链路</div>
                  ) : null}
                </div>
              </section>

              <section className="opt-event-block">
                <div className="workflow-detail-head">
                  <strong>最近问题</strong>
                  <span className="tag orange">{compactRecentEvents.length} 条</span>
                </div>
                <div className="opt-event-list">
                  {detailLoading ? <div className="workflow-board-empty">详情加载中...</div> : null}
                  {!detailLoading &&
                    compactRecentEvents.map((item, index) => (
                      <article key={`${item.eventTime}-${item.reasonCode}-${index}`} className="opt-event-row">
                        <div className="opt-event-row-top">
                          <span className={`tag ${eventTone(item.eventType)}`}>{item.eventType || "-"}</span>
                          <strong>{item.reasonCode || "-"}</strong>
                          <span className="tag blue">{item.eventTime || "-"}</span>
                        </div>
                        <div className="opt-event-row-meta">
                          <span>{item.strategyName || "-"}</span>
                          <span>{item.strategyVersion || "-"}</span>
                          <span>严重度 {item.severity}</span>
                        </div>
                        <p>{item.reasonText || "-"}</p>
                      </article>
                    ))}
                  {!detailLoading && !compactRecentEvents.length ? (
                    <div className="workflow-board-empty">当前没有最近质量事件</div>
                  ) : null}
                </div>
              </section>
            </div>
          ) : (
            <div className="workflow-board-empty">{loading ? "总览加载中..." : "请先选择一个 symbol + scene"}</div>
          )}
        </div>
      </div>
    </div>
  );
}
