import { type CSSProperties, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { hasActionPermission } from "../../lib/permission";
import {
  createGeneration,
  fetchLiveStrategyList,
  fetchQuantDailyReview,
  fetchQuantDailyReviewList,
  fetchStrategyOptimizationDetail,
  fetchStrategyOptimizationOverview,
  fetchWorkflowOverview,
  offlineLiveStrategy,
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
  data: Record<string, unknown> | null;
};

type OptimizationItem = {
  symbol: string;
  scene: string;
  text: string;
  tradeDecision: string;
  marketStructure: string;
  volatilityState: string;
  frictionRisk: string;
  signalStyleHint: string;
  sceneConfidence: number;
  maxTradeAggressiveness: string;
  tradeDecisionReason: string;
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
  gapFillGenerationSuccessCount: number;
  gapFillGenerationFailedCount: number;
  gapFillBacktestCreatedCount: number;
  gapFillPublishedCount: number;
  gapFillBacktestFailedCount: number;
  gapFillActivePublishedCount: number;
  gapFillPublishRate: number;
  gapFillLatestUpdateTime: string;
  gapFillConversion: GapFillConversion;
  latestQualityReasonCode: string;
  qualityMaxSeverity: number;
  latestAutoDecisionCode: string;
  latestAutoDecisionLabel: string;
  latestAutoDecisionReason: string;
  latestAutoManualRequired: boolean;
  latestAutoAutoRunnable: boolean;
  latestAutoOfflineTriggered: boolean;
  latestAutoOfflineMessage: string;
  latestAutoTaskStatus: string;
  latestAutoTaskId: string;
  latestAutoResultMessage: string;
  latestAutoIssueCode: string;
  actionDecision: string;
  actionDecisionCode: string;
  actionDecisionLabel: string;
  actionReason: string;
  actionManualRequired: boolean;
  actionAutoRunnable: boolean;
  candidateLifecycleStage: string;
  candidateLifecycleLabel: string;
  candidateLifecycleReason: string;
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
  actionSummary: Record<string, number>;
  candidateLifecycleSummary: Record<string, number>;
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

type OptimizationQueueEntry = {
  key: string;
  item: OptimizationItem;
  decision: OptimizationDecision;
};

type LiveStrategyActionRow = {
  id: string;
  strategyName: string;
  description: string;
  strategyVersion: string;
  symbolScope: string;
  textScope: string;
  scene: string;
  status: string;
  regenerateText: string;
  regenerateSymbol: string;
};

type PendingManualAction = {
  mode: "single" | "batch";
  entries: OptimizationQueueEntry[];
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

type LoopStage = {
  key: "monitor" | "review" | "memory" | "generate" | "backtest" | "publish";
  title: string;
  metric: string;
  tone: LoopTone;
  description: string;
  actionLabel: string;
  actionKind: "navigate" | "refresh";
  actionPath?: string;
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
  actionSummary: {},
  candidateLifecycleSummary: {},
  items: [],
};

function normalizeCountMap(raw: any): Record<string, number> {
  if (!raw || typeof raw !== "object") {
    return {};
  }
  const result: Record<string, number> = {};
  Object.entries(raw).forEach(([key, value]) => {
    const normalizedKey = String(key ?? "").trim().toLowerCase();
    if (!normalizedKey) return;
    result[normalizedKey] = Number(value ?? 0) || 0;
  });
  return result;
}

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
    actionSummary: normalizeCountMap(raw?.actionSummary),
    candidateLifecycleSummary: normalizeCountMap(raw?.candidateLifecycleSummary),
    items: items.map((item: any) => ({
      symbol: String(item?.symbol ?? "").trim().toUpperCase(),
      scene: String(item?.scene ?? "").trim().toLowerCase(),
      text: String(item?.text ?? "").trim(),
      tradeDecision: String(item?.tradeDecision ?? "").trim().toLowerCase(),
      marketStructure: String(item?.marketStructure ?? "").trim().toLowerCase(),
      volatilityState: String(item?.volatilityState ?? "").trim().toLowerCase(),
      frictionRisk: String(item?.frictionRisk ?? "").trim().toLowerCase(),
      signalStyleHint: String(item?.signalStyleHint ?? "").trim().toLowerCase(),
      sceneConfidence: Number(item?.sceneConfidence ?? 0) || 0,
      maxTradeAggressiveness: String(item?.maxTradeAggressiveness ?? "").trim().toLowerCase(),
      tradeDecisionReason: String(item?.tradeDecisionReason ?? "").trim(),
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
      gapFillGenerationSuccessCount: Number(item?.gapFillGenerationSuccessCount ?? 0) || 0,
      gapFillGenerationFailedCount: Number(item?.gapFillGenerationFailedCount ?? 0) || 0,
      gapFillBacktestCreatedCount: Number(item?.gapFillBacktestCreatedCount ?? 0) || 0,
      gapFillPublishedCount: Number(item?.gapFillPublishedCount ?? 0) || 0,
      gapFillBacktestFailedCount: Number(item?.gapFillBacktestFailedCount ?? 0) || 0,
      gapFillActivePublishedCount: Number(item?.gapFillActivePublishedCount ?? 0) || 0,
      gapFillPublishRate: Number(item?.gapFillPublishRate ?? 0) || 0,
      gapFillLatestUpdateTime: String(item?.gapFillLatestUpdateTime ?? "").trim(),
      gapFillConversion: normalizeGapFillConversion(item?.gapFillConversion),
      latestQualityReasonCode: String(item?.latestQualityReasonCode ?? "").trim(),
      qualityMaxSeverity: Number(item?.qualityMaxSeverity ?? 0) || 0,
      latestAutoDecisionCode: String(item?.latestAutoDecisionCode ?? "").trim().toUpperCase(),
      latestAutoDecisionLabel: String(item?.latestAutoDecisionLabel ?? "").trim(),
      latestAutoDecisionReason: String(item?.latestAutoDecisionReason ?? "").trim(),
      latestAutoManualRequired: Boolean(item?.latestAutoManualRequired),
      latestAutoAutoRunnable: Boolean(item?.latestAutoAutoRunnable),
      latestAutoOfflineTriggered: Boolean(item?.latestAutoOfflineTriggered),
      latestAutoOfflineMessage: String(item?.latestAutoOfflineMessage ?? "").trim(),
      latestAutoTaskStatus: String(item?.latestAutoTaskStatus ?? "").trim().toUpperCase(),
      latestAutoTaskId: String(item?.latestAutoTaskId ?? "").trim(),
      latestAutoResultMessage: String(item?.latestAutoResultMessage ?? "").trim(),
      latestAutoIssueCode: String(item?.latestAutoIssueCode ?? "").trim(),
      actionDecision: String(item?.actionDecision ?? "").trim().toLowerCase(),
      actionDecisionCode: String(item?.actionDecisionCode ?? "").trim().toUpperCase(),
      actionDecisionLabel: String(item?.actionDecisionLabel ?? "").trim(),
      actionReason: String(item?.actionReason ?? "").trim(),
      actionManualRequired: Boolean(item?.actionManualRequired),
      actionAutoRunnable: Boolean(item?.actionAutoRunnable),
      candidateLifecycleStage: String(item?.candidateLifecycleStage ?? "").trim().toLowerCase(),
      candidateLifecycleLabel: String(item?.candidateLifecycleLabel ?? "").trim(),
      candidateLifecycleReason: String(item?.candidateLifecycleReason ?? "").trim(),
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
    String(raw?.shouldEvolve ?? "").trim().toLowerCase() === "true";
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

function reviewAdviceTone(advice: ReviewAiAdvice | null | undefined): LoopTone {
  if (!advice) return "blue";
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

function toneHex(tone: LoopTone) {
  if (tone === "green") return "#22c55e";
  if (tone === "orange") return "#f59e0b";
  if (tone === "red") return "#ef4444";
  if (tone === "purple") return "#8b5cf6";
  return "#3b82f6";
}

function buildLoopGradient(stages: LoopStage[]) {
  if (!stages.length) {
    return "conic-gradient(#dbe4f0 0deg 360deg)";
  }
  const segment = 360 / stages.length;
  return `conic-gradient(${stages
    .map((stage, index) => {
      const start = Math.round(index * segment);
      const end = Math.round((index + 1) * segment);
      return `${toneHex(stage.tone)} ${start}deg ${end}deg`;
    })
    .join(", ")})`;
}

function automationStateLabel(status: AutomationStatus) {
  const decisionLabel = firstNonBlankValue(status.data?.decisionLabel);
  if (decisionLabel) return decisionLabel;
  if (status.running) return "运行中";
  const state = String(status.state ?? "").trim().toLowerCase();
  if (state === "success") return "最近成功";
  if (state === "failed") return "最近失败";
  if (state === "idle" || state === "stopped") return "待机";
  return state ? status.state : "未启动";
}

function automationTone(status: AutomationStatus): LoopTone {
  const decisionState = String(status.data?.decisionState ?? "").trim().toUpperCase();
  if (decisionState === "MANUAL_REVIEW") return "red";
  if (decisionState === "WAITING") return "orange";
  if (decisionState === "AUTO_READY" || decisionState === "AUTO_RUNNING") return "blue";
  if (status.running) return "blue";
  const state = String(status.state ?? "").trim().toLowerCase();
  if (state === "success") return "green";
  if (state === "failed") return "red";
  if (state === "idle" || state === "stopped") return "orange";
  return "blue";
}

function localDateText(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDate(dateText: string, days: number) {
  const value = new Date(`${dateText}T00:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function textOrDash(value?: string) {
  const text = String(value ?? "").trim();
  return text || "-";
}

function firstNonBlankValue(...values: unknown[]) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function normalizeScopeValue(value?: string) {
  const text = String(value ?? "").trim();
  if (!text || text === "*" || text === "-") return "";
  return text;
}

function resolveRegenerateDefaultDays(text?: string) {
  const normalized = String(text ?? "").trim().toLowerCase();
  return normalized === "1m" ? 365 : 730;
}

function resolveRegenerateText(row: LiveStrategyActionRow) {
  return firstNonBlankValue(normalizeScopeValue(row.regenerateText), normalizeScopeValue(row.textScope));
}

function resolveRegenerateSymbol(row: LiveStrategyActionRow) {
  return firstNonBlankValue(normalizeScopeValue(row.regenerateSymbol), normalizeScopeValue(row.symbolScope));
}

function normalizeLiveStrategyActionRow(item: any): LiveStrategyActionRow {
  return {
    id: String(item?.id ?? `${item?.strategyName ?? ""}-${item?.strategyVersion ?? ""}-${item?.symbolScope ?? ""}`),
    strategyName: textOrDash(item?.strategyName),
    description: textOrDash(item?.description),
    strategyVersion: textOrDash(item?.strategyVersion),
    symbolScope: textOrDash(item?.symbolScope),
    textScope: textOrDash(item?.textScope),
    scene: String(item?.scene ?? "").trim().toLowerCase(),
    status: String(item?.status ?? "").trim().toUpperCase(),
    regenerateText: String(item?.regenerateText ?? ""),
    regenerateSymbol: String(item?.regenerateSymbol ?? ""),
  };
}

function formatReasonCode(reasonCode: string) {
  const code = String(reasonCode ?? "").trim().toLowerCase();
  if (!code || code === "-") return "";
  if (code.includes("scene_mismatch")) return "场景不匹配";
  if (code.includes("too_few_signals")) return "信号过少";
  if (code.includes("risk_block_too_much")) return "风控拦截过多";
  if (code.includes("low_fill_ratio")) return "成交转化率偏低";
  if (code.includes("oos_gate") || code.includes("out_of_sample")) return "样本外不过关";
  if (code.includes("forward_pnl")) return "前推收益不理想";
  if (code.includes("validate_pnl") && code.includes("forward_pnl")) return "验证期赚钱但前推期亏损";
  if (code.includes("compile")) return "生成代码未通过编译校验";
  if (code.includes("loss_too_deep")) return "亏损或回撤过深";
  if (code.includes("exit_asymmetry")) return "出场结构不对称";
  if (code.includes("drift")) return "实盘与回测偏差过大";
  if (code.includes("reserve_shortage")) return "候选储备不足";
  if (code.includes("no_candidate")) return "没有可用候选";
  if (code.includes("scene_inventory_shortage")) return "当前场景库存不足";
  if (code.includes("scene_watch_only")) return "当前场景仍需继续观察";
  if (code.includes("scene_no_trade")) return "当前场景不适合开新仓";
  if (code.includes("healthy_or_sufficient")) return "当前运行健康且库存充足";
  if (code.includes("auto_evolution_ready")) return "系统已准备自动升级";
  if (code.includes("review_pending_offline")) return "系统已判定要先下线";
  return code.replace(/[_\-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function humanMarketStructure(value: string) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return "-";
  if (code === "trend_up") return "上升趋势";
  if (code === "trend_down") return "下降趋势";
  if (code === "range") return "震荡/箱体";
  if (code === "breakout_ready") return "等待突破";
  if (code === "chaotic") return "杂乱不稳";
  return value;
}

function humanVolatilityState(value: string) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return "-";
  if (code === "low_vol") return "低波动";
  if (code === "normal_vol") return "正常波动";
  if (code === "high_vol") return "高波动";
  if (code === "unstable_vol") return "波动不稳";
  return value;
}

function humanSignalStyleHint(value: string) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return "-";
  if (code === "trend_follow") return "偏趋势跟随";
  if (code === "mean_revert") return "偏均值回归";
  if (code === "channel_reversal") return "偏通道反转";
  if (code === "no_trade") return "暂不出手";
  return value;
}

function humanAggressiveness(value: string) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return "-";
  if (code === "low") return "低";
  if (code === "medium") return "中";
  if (code === "high") return "高";
  return value;
}

function humanActionDecision(value: string) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return "-";
  if (code === "keep") return "继续运行";
  if (code === "watch") return "继续观察";
  if (code === "upgrade") return "升级回测";
  if (code === "offline") return "先下线";
  if (code === "no_trade") return "当前不交易";
  return value;
}

function actionDecisionText(value: string, label?: string) {
  const normalizedLabel = String(label ?? "").trim();
  if (normalizedLabel) return normalizedLabel;
  return humanActionDecision(value);
}

function humanLifecycleLabel(stage: string, fallbackLabel?: string) {
  const code = String(stage ?? "").trim().toLowerCase();
  if (code === "upgrade_running") return "升级处理中";
  if (code === "live_eligible") return "已接管实盘";
  if (code === "published_live") return "已发布待观察";
  if (code === "forward_passed") return "回测通过";
  if (code === "backtest_failed") return "回测未通过";
  if (code === "backtest_created") return "已进回测";
  if (code === "candidate_ready") return "已生成候选";
  if (code === "generation_failed") return "生成失败";
  if (code === "generation_submitted") return "已提交生成";
  if (code === "watch") return "继续观察";
  if (code === "no_trade") return "当前不交易";
  if (code === "none") return fallbackLabel || "暂无升级结果";
  return fallbackLabel || "暂无升级结果";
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
  const autoReason = formatReasonCode(item.latestAutoIssueCode || latestReasonCode);
  const autoRunning = evolutionTasks.some((task) => task.status === "RUNNING" || task.status === "PENDING");
  const repeatedFailure =
    item.qualityFailureCount >= 3 ||
    item.gapFillConversion.backtestFailedCount >= 3 ||
    item.gapFillConversion.generationFailedCount >= 3;
  const publishBlocked = item.gapFillSubmittedCount >= 3 && item.gapFillPublishedCount <= 0;
  const noReserve = item.shortageCount > 0 && item.reserveCandidateCount <= 0;
  const autoDecisionCode = item.latestAutoDecisionCode;
  const autoDecisionLabel = item.latestAutoDecisionLabel || "系统自动处理中";
  const autoMessage = item.latestAutoResultMessage || item.latestAutoDecisionReason || item.latestAutoOfflineMessage;

  if (autoDecisionCode === "REVIEW_PENDING_OFFLINE") {
    return {
      label: autoDecisionLabel || "等待下线完成",
      tone: "red",
      summary: "系统已经判断这条实盘策略要先下线，才能进入下一轮自动重建。",
      reason: autoMessage || autoReason || "复盘建议已要求暂停，但当前实盘策略还没下线。",
      systemAction: "系统会等待下线动作完成，再继续生成、回测和自动发布。",
      manualAction: "现在只需要下线当前实盘策略，之后让系统自动继续即可。",
      manualNeeded: true,
      autoRunning: false,
      attentionScore: 1200 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (autoDecisionCode === "MANUAL_REVIEW" || autoDecisionCode === "ATTEMPT_LIMIT") {
    return {
      label: autoDecisionLabel || "需要人工关注",
      tone: "red",
      summary: "这条策略已经超出系统放心自动重试的范围，需要你先确认方向。",
      reason: autoMessage || autoReason || latestReason || "最近多轮结果没有收敛。",
      systemAction: "系统会先保留失败经验，不会盲目继续自动重试。",
      manualAction:
        item.activeCount > 0
          ? "建议先下线当前实盘策略，再让系统按改进意见重新生成回测。"
          : "建议人工确认场景方向和策略方向，再继续生成回测。",
      manualNeeded: true,
      autoRunning: false,
      attentionScore: 1100 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (autoDecisionCode === "AUTO_RUNNING") {
    return {
      label: autoDecisionLabel || "系统自动处理中",
      tone: "blue",
      summary: "系统已经接手这条策略，正在走生成、回测或发布链路。",
      reason: autoMessage || autoReason || "当前自动进化任务仍在运行。",
      systemAction: "等这一轮自动任务结束，系统会根据回测结果决定是否继续发布到实盘。",
      manualAction: "当前不用重复操作，先看这一轮自动结果即可。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 850 + item.shortageCount * 50,
    };
  }

  if (autoDecisionCode === "REVIEW_AUTO_READY" || autoDecisionCode === "AUTO_READY") {
    return {
      label: autoDecisionLabel || "可自动进化",
      tone: "blue",
      summary:
        autoDecisionCode === "REVIEW_AUTO_READY"
          ? "旧实盘策略已下线，系统下一轮可以直接重建。"
          : "系统已经判断这条策略可以继续自动升级。",
      reason: autoMessage || autoReason || "当前条件满足自动生成、回测和自动发布。",
      systemAction:
        autoDecisionCode === "REVIEW_AUTO_READY"
          ? "系统会在下一轮直接发起重建。"
          : "系统会继续按计划自动升级，不需要人工改方向。",
      manualAction: "当前无需人工操作，只需要观察结果。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 760 + item.shortageCount * 40,
    };
  }

  if (autoDecisionCode === "COOLDOWN" || autoDecisionCode === "LIMIT_DEFERRED") {
    return {
      label: autoDecisionLabel || "等待下一轮",
      tone: "orange",
      summary: "系统知道这里要继续处理，但当前在冷却或排队中。",
      reason: autoMessage || autoReason || "当前轮次先观察，不做重复触发。",
      systemAction: "系统会在冷却结束或下一轮自动任务里继续处理。",
      manualAction: "现在先不要重复发起，等系统进入下一轮。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 650 + item.shortageCount * 30,
    };
  }

  if (isSevereReason(latestReasonCode) || repeatedFailure || publishBlocked) {
    return {
      label: "需要人工关注",
      tone: "red",
      summary: "这里已经不是简单补缺口的问题，最近结果显示质量或稳定性存在明显风险。",
      reason: latestReason || "最近失败次数偏多，自动链路暂时没有把质量拉回来。",
      systemAction: autoRunning
        ? "系统还会继续执行当前这轮生成或回测，但短期内不建议只靠自动重试。"
        : "系统会继续把失败经验沉淀进优化记忆，用于约束下一轮生成。",
      manualAction:
        item.activeCount > 0
          ? "建议去实盘运行页复核；如果这条策略已经持续拖累结果，优先下线，再让系统按改进意见重新生成。"
          : "建议人工确认场景方向和策略方向，判断是不是提示词或样本本身已经偏了。",
      manualNeeded: true,
      autoRunning,
      attentionScore: 1000 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (autoRunning) {
    return {
      label: "系统自动处理中",
      tone: "blue",
      summary: "系统已经识别到问题，并且正在走生成、回测或发布链路。",
      reason: latestReason || "这个场景已有自动进化任务在跑。",
      systemAction: "等当前这轮自动升级完成，系统会根据结果决定是否真的发布到实盘。",
      manualAction: "当前不用重复发起，先观察这一轮自动任务的结果即可。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 700 + item.shortageCount * 50,
    };
  }

  if (item.shortageCount > 0) {
    return {
      label: noReserve ? "需要补强" : "等待补齐",
      tone: "orange",
      summary: "当前活跃策略数量不够，系统会继续补齐这个场景的储备。",
      reason: latestReason || `当前活跃 ${item.activeCount}/${item.requiredActiveCount}，仍然存在缺口。`,
      systemAction:
        item.reserveCandidateCount > 0
          ? "系统会优先从已有候选继续回测和发布。"
          : "系统会在后续轮次继续生成新候选来补这个缺口。",
      manualAction: noReserve
        ? "如果这个场景长期没有候选补上来，建议人工确认它是否还值得保留，或补充更明确的策略方向。"
        : "当前先让系统自动补齐，通常不需要人工介入。",
      manualNeeded: noReserve,
      autoRunning: false,
      attentionScore: 400 + item.shortageCount * 80 + item.reserveShortageCount * 20,
    };
  }

  return {
    label: "运行正常",
    tone: "green",
    summary: "当前没有明显缺口，系统会继续监控、复盘并择优升级实盘策略。",
    reason: latestReason || "最近没有出现需要优先处理的异常信号。",
    systemAction: "系统当前以监控、复盘和退化时自动触发升级为主。",
    manualAction: "当前无需人工操作。",
    manualNeeded: false,
    autoRunning: false,
    attentionScore: item.qualityFailureCount * 10 + item.shortageCount * 10,
  };
}

function buildOptimizationDecisionV2(
  item: OptimizationItem,
  latestReasonCode: string,
  evolutionTasks: EvolutionTask[],
): OptimizationDecision {
  const latestReason = formatReasonCode(latestReasonCode);
  const actionReason = formatReasonCode(item.actionReason || item.latestAutoIssueCode || latestReasonCode);
  const sceneReason = item.tradeDecisionReason || latestReason || "当前没有新的异常说明";
  const autoRunning = evolutionTasks.some((task) => task.status === "RUNNING" || task.status === "PENDING");
  const repeatedFailure =
    item.qualityFailureCount >= 3 ||
    item.gapFillConversion.backtestFailedCount >= 3 ||
    item.gapFillConversion.generationFailedCount >= 3;
  const publishBlocked = item.gapFillSubmittedCount >= 3 && item.gapFillPublishedCount <= 0;
  const noReserve = item.shortageCount > 0 && item.reserveCandidateCount <= 0;
  const autoDecisionCode = item.latestAutoDecisionCode;
  const autoDecisionLabel = item.latestAutoDecisionLabel || "系统自动处理中";
  const autoMessage = item.latestAutoResultMessage || item.latestAutoDecisionReason || item.latestAutoOfflineMessage;

  if (item.actionDecision === "offline") {
    return {
      label: autoDecisionLabel || "等待下线完成",
      tone: "red",
      summary: "系统已经判断这条实盘策略要先下线，才能进入下一轮自动重建。",
      reason: autoMessage || actionReason || sceneReason,
      systemAction: "系统会等待下线动作完成，再继续生成、回测和自动发布。",
      manualAction: "现在只需要下线当前实盘策略，之后让系统自动继续即可。",
      manualNeeded: true,
      autoRunning: false,
      attentionScore: 1200 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (item.actionManualRequired || autoDecisionCode === "MANUAL_REVIEW" || autoDecisionCode === "ATTEMPT_LIMIT") {
    return {
      label: autoDecisionLabel || "需要人工关注",
      tone: "red",
      summary: "这条策略已经超出系统放心自动重试的范围，需要你先确认方向。",
      reason: autoMessage || actionReason || sceneReason || "最近多轮结果没有收敛。",
      systemAction: "系统会先保留失败经验，不会盲目继续自动重试。",
      manualAction:
        item.activeCount > 0
          ? "建议先下线当前实盘策略，再让系统按改进意见重新生成回测。"
          : "建议人工确认场景方向和策略方向，再继续生成回测。",
      manualNeeded: true,
      autoRunning: false,
      attentionScore: 1100 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (autoDecisionCode === "AUTO_RUNNING") {
    return {
      label: autoDecisionLabel || "系统自动处理中",
      tone: "blue",
      summary: "系统已经接手这条策略，正在走生成、回测或发布链路。",
      reason: autoMessage || actionReason || sceneReason || "当前自动进化任务仍在运行。",
      systemAction: "等这一轮自动任务结束，系统会根据回测结果决定是否继续发布到实盘。",
      manualAction: "当前不用重复操作，先看这一轮自动结果即可。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 850 + item.shortageCount * 50,
    };
  }

  if (item.actionAutoRunnable || autoDecisionCode === "REVIEW_AUTO_READY" || autoDecisionCode === "AUTO_READY") {
    return {
      label: autoDecisionLabel || "可自动推进",
      tone: "blue",
      summary:
        autoDecisionCode === "REVIEW_AUTO_READY"
          ? "旧实盘策略已下线，系统下一轮可以直接重建。"
          : "系统已经判断这条策略可以继续自动升级。",
      reason: autoMessage || actionReason || sceneReason || "当前条件满足自动生成、回测和自动发布。",
      systemAction:
        autoDecisionCode === "REVIEW_AUTO_READY"
          ? "系统会在下一轮直接发起重建。"
          : "系统会继续按计划自动升级，不需要人工改方向。",
      manualAction: "当前无需人工操作，只需要观察结果。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 760 + item.shortageCount * 40,
    };
  }

  if (autoDecisionCode === "COOLDOWN" || autoDecisionCode === "LIMIT_DEFERRED") {
    return {
      label: autoDecisionLabel || "等待下一轮",
      tone: "orange",
      summary: "系统知道这里要继续处理，但当前在冷却或排队中。",
      reason: autoMessage || actionReason || sceneReason || "当前轮次先观察，不做重复触发。",
      systemAction: "系统会在冷却结束或下一轮自动任务里继续处理。",
      manualAction: "现在先不要重复发起，等系统进入下一轮。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 650 + item.shortageCount * 30,
    };
  }

  if (item.actionDecision === "watch" && item.tradeDecision === "watch") {
    return {
      label: "继续观察",
      tone: "orange",
      summary: "场景引擎当前更倾向先观察，不建议在这里强行推进。",
      reason: actionReason || sceneReason,
      systemAction: "系统会继续看下一轮场景与实盘结果，再决定是否升级。",
      manualAction: "当前先不动，等系统下一轮判断即可。",
      manualNeeded: false,
      autoRunning,
      attentionScore: 520 + item.shortageCount * 20,
    };
  }

  if (item.actionDecision === "no_trade" || item.tradeDecision === "no_trade") {
    return {
      label: "当前不交易",
      tone: "orange",
      summary: "场景引擎判断现在不适合开新仓，这里不是优先升级点。",
      reason: sceneReason,
      systemAction: "系统会维持观望，等市场结构重新变得可交易。",
      manualAction: "当前不需要人工干预。",
      manualNeeded: false,
      autoRunning: false,
      attentionScore: 300,
    };
  }

  if (isSevereReason(latestReasonCode) || repeatedFailure || publishBlocked) {
    return {
      label: "需要人工关注",
      tone: "red",
      summary: "这里已经不是简单补缺口的问题，最近结果显示质量或稳定性存在明显风险。",
      reason: actionReason || latestReason || sceneReason || "最近失败次数偏多，自动链路暂时没有把质量拉回来。",
      systemAction: autoRunning
        ? "系统还会继续执行当前这轮生成或回测，但短期内不建议只靠自动重试。"
        : "系统会继续把失败经验沉淀进优化记忆，用于约束下一轮生成。",
      manualAction:
        item.activeCount > 0
          ? "建议去实盘运行页复核；如果这条策略已经持续拖累结果，优先下线，再让系统按改进意见重新生成。"
          : "建议人工确认场景方向和策略方向，判断是不是提示词或样本本身已经偏了。",
      manualNeeded: true,
      autoRunning,
      attentionScore: 1000 + item.shortageCount * 100 + item.qualityFailureCount * 20,
    };
  }

  if (autoRunning) {
    return {
      label: "系统自动处理中",
      tone: "blue",
      summary: "系统已经识别到问题，并且正在走生成、回测或发布链路。",
      reason: actionReason || latestReason || sceneReason || "这个场景已有自动进化任务在跑。",
      systemAction: "等当前这轮自动升级完成，系统会根据结果决定是否真的发布到实盘。",
      manualAction: "当前不用重复发起，先观察这一轮自动任务的结果即可。",
      manualNeeded: false,
      autoRunning: true,
      attentionScore: 700 + item.shortageCount * 50,
    };
  }

  if (item.shortageCount > 0) {
    return {
      label: noReserve ? "需要补强" : "等待补齐",
      tone: "orange",
      summary: "当前活跃策略数量不够，系统会继续补齐这个场景的储备。",
      reason: actionReason || latestReason || `当前活跃 ${item.activeCount}/${item.requiredActiveCount}，仍然存在缺口。`,
      systemAction:
        item.reserveCandidateCount > 0
          ? "系统会优先从已有候选继续回测和发布。"
          : "系统会在后续轮次继续生成新候选来补这个缺口。",
      manualAction: noReserve
        ? "如果这个场景长期没有候选补上来，建议人工确认它是否还值得保留，或补充更明确的策略方向。"
        : "当前先让系统自动补齐，通常不需要人工介入。",
      manualNeeded: noReserve,
      autoRunning: false,
      attentionScore: 400 + item.shortageCount * 80 + item.reserveShortageCount * 20,
    };
  }

  return {
    label: "运行正常",
    tone: "green",
    summary: "当前没有明显缺口，系统会继续监控、复盘并择优升级实盘策略。",
    reason: actionReason || sceneReason || "最近没有出现需要优先处理的异常信号。",
    systemAction: "系统当前以监控、复盘和退化时自动触发升级为主。",
    manualAction: "当前无需人工操作。",
    manualNeeded: false,
    autoRunning: false,
    attentionScore: item.qualityFailureCount * 10 + item.shortageCount * 10,
  };
}

function buildAutoResultSummary(overview: OptimizationOverview) {
  const autoData = overview.autoEvolutionStatus.data ?? {};
  const conversion = overview.gapFillConversion;
  const lifecycleSummary = overview.candidateLifecycleSummary;
  const parts: string[] = [];
  const autoOfflinedCount = Number(autoData.autoOfflinedCount ?? 0) || 0;
  const submittedCount = Number(autoData.submittedCount ?? 0) || 0;
  const manualRequiredCount = Number(autoData.manualRequiredCount ?? 0) || 0;
  const waitingCount = Number(autoData.waitingCount ?? 0) || 0;
  const candidateReadyCount = Number(lifecycleSummary.candidate_ready ?? 0) || 0;
  const backtestQueueCount = Number(lifecycleSummary.backtest_created ?? 0) || 0;
  const forwardPassedCount = Number(lifecycleSummary.forward_passed ?? 0) || 0;
  const publishedPendingCount = Number(lifecycleSummary.published_live ?? 0) || 0;
  const activePublishedCount = Number(lifecycleSummary.live_eligible ?? 0) || 0;
  if (autoOfflinedCount > 0) {
    parts.push(`已自动下线 ${autoOfflinedCount}`);
  }
  if (submittedCount > 0) {
    parts.push(`已发起升级 ${submittedCount}`);
  }
  if (manualRequiredCount > 0) {
    parts.push(`转人工 ${manualRequiredCount}`);
  }
  if (waitingCount > 0) {
    parts.push(`等待下一轮 ${waitingCount}`);
  }
  if (conversion.submittedCount > 0) {
    parts.push(`累计提交 ${conversion.submittedCount}`);
  }
  if (candidateReadyCount > 0) {
    parts.push(`已生成候选 ${candidateReadyCount}`);
  }
  if (backtestQueueCount > 0) {
    parts.push(`已进回测 ${backtestQueueCount}`);
  }
  if (forwardPassedCount > 0) {
    parts.push(`回测通过 ${forwardPassedCount}`);
  }
  if (publishedPendingCount > 0) {
    parts.push(`已发布待观察 ${publishedPendingCount}`);
  }
  if (conversion.backtestSuccessCount > 0 || conversion.backtestFailedCount > 0) {
    parts.push(`回测成功 ${conversion.backtestSuccessCount} / 失败 ${conversion.backtestFailedCount}`);
  }
  if (activePublishedCount > 0) {
    parts.push(`已接管实盘 ${activePublishedCount}`);
  }
  if (!parts.length) {
    return "最近还没有新的自动升级结果。";
  }
  return parts.join("，");
}

function buildItemResultSummary(item: OptimizationItem) {
  const conversion = item.gapFillConversion;
  const parts: string[] = [];
  if (item.candidateLifecycleLabel) {
    parts.push(humanLifecycleLabel(item.candidateLifecycleStage, item.candidateLifecycleLabel));
  }
  if (item.actionDecision) {
    parts.push(actionDecisionText(item.actionDecision, item.actionDecisionLabel));
  }
  if (item.latestAutoOfflineTriggered) {
    parts.push("已自动下线");
  }
  if (item.latestAutoTaskStatus === "RUNNING" || item.latestAutoTaskStatus === "PENDING") {
    parts.push(`自动任务 ${item.latestAutoTaskStatus === "RUNNING" ? "运行中" : "已提交"}`);
  } else if (item.latestAutoDecisionLabel) {
    parts.push(item.latestAutoDecisionLabel);
  }
  if (conversion.livePublishedCount > 0) {
    parts.push(`已发布 ${conversion.livePublishedCount}`);
  } else if (conversion.backtestSuccessCount > 0 || conversion.backtestFailedCount > 0) {
    parts.push(`回测成功 ${conversion.backtestSuccessCount} / 失败 ${conversion.backtestFailedCount}`);
  } else if (conversion.submittedCount > 0) {
    parts.push(`已提交升级 ${conversion.submittedCount}`);
  }
  if (item.qualityFailureCount > 0) {
    parts.push(`失败事件 ${item.qualityFailureCount}`);
  }
  if (!parts.length) {
    return "最近没有新的处理结果。";
  }
  return parts.join("，");
}

type StrategyOptimizationWorkbenchProps = {
  evolutionSnapshot?: EvolutionLoopSnapshot;
  deferAuxiliaryLoadMs?: number;
};

function buildSceneEngineSummary(item: OptimizationItem) {
  const parts: string[] = [];
  if (item.tradeDecision) {
    parts.push(`场景判断 ${item.tradeDecision === "tradable" ? "可交易" : humanActionDecision(item.tradeDecision)}`);
  }
  if (item.marketStructure) {
    parts.push(humanMarketStructure(item.marketStructure));
  }
  if (item.volatilityState) {
    parts.push(humanVolatilityState(item.volatilityState));
  }
  if (item.signalStyleHint) {
    parts.push(humanSignalStyleHint(item.signalStyleHint));
  }
  if (item.maxTradeAggressiveness) {
    parts.push(`出手强度 ${humanAggressiveness(item.maxTradeAggressiveness)}`);
  }
  return parts.join(" / ") || "当前没有场景引擎摘要";
}

export function StrategyOptimizationWorkbench({
  evolutionSnapshot: providedEvolutionSnapshot,
  deferAuxiliaryLoadMs = 600,
}: StrategyOptimizationWorkbenchProps) {
  const navigate = useNavigate();
  const canRefresh = hasActionPermission("workflow.batchRerun") || hasActionPermission("workflow.rerun");
  const canOffline = hasActionPermission("live.offline");
  const canGenerate = hasActionPermission("generate.create");
  const requiredActiveCount = 2;
  const summaryDays = 90;

  const [overview, setOverview] = useState<OptimizationOverview>(emptyOverview);
  const [evolutionSnapshot, setEvolutionSnapshot] = useState<EvolutionLoopSnapshot>(
    providedEvolutionSnapshot ?? emptyEvolutionSnapshot,
  );
  const [reviewAiSnapshot, setReviewAiSnapshot] = useState<ReviewAiSnapshot>(emptyReviewAiSnapshot);
  const [detail, setDetail] = useState<OptimizationDetail>(emptyDetail);
  const [loading, setLoading] = useState(true);
  const [reviewAiLoading, setReviewAiLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastManualActionResult, setLastManualActionResult] = useState("");
  const [sceneFilter, setSceneFilter] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [detailTargetKey, setDetailTargetKey] = useState("");
  const [selectedStageKey, setSelectedStageKey] = useState<LoopStage["key"]>("monitor");
  const [queueView, setQueueView] = useState<"manual" | "auto">("manual");
  const [showAllQueue, setShowAllQueue] = useState(false);
  const [showSelectedInsight, setShowSelectedInsight] = useState(false);
  const [showOpsBriefing, setShowOpsBriefing] = useState(false);
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  const [manualActionConfirm, setManualActionConfirm] = useState<PendingManualAction | null>(null);
  const [manualActionSubmitting, setManualActionSubmitting] = useState(false);
  const [detailLoadFailed, setDetailLoadFailed] = useState(false);

  const loadOverview = useCallback(async (showInitialLoading = false, showError = false) => {
    if (showInitialLoading) {
      setLoading(true);
    }
    if (showError) {
      setError("");
    }
    try {
      const optimizationRaw = await fetchStrategyOptimizationOverview({
        text: "15m",
        requiredActiveCount,
        summaryDays,
      });
      setOverview(normalizeOverview(optimizationRaw));
    } catch (err: any) {
      setOverview(emptyOverview);
      if (!showError) {
        return;
      }
      setError(String(err?.message ?? err ?? "load overview failed"));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReviewAiSnapshot = useCallback(async () => {
    setReviewAiLoading(true);
    try {
      const listRaw = await fetchQuantDailyReviewList({ days: 7, limit: 1 });
      const rows = Array.isArray(listRaw?.items) ? listRaw.items.slice(0, 1) : [];
      if (!rows.length) {
        setReviewAiSnapshot(emptyReviewAiSnapshot);
        return;
      }
      const row = rows[0];
      try {
        const reviewRaw = await fetchQuantDailyReview({
          quantId: String(row?.quantId ?? "").trim(),
          tradeDate: String(row?.tradeDate ?? "").trim(),
        });
        setReviewAiSnapshot(normalizeReviewAiSnapshot([parseReviewAiInsight(row, reviewRaw)]));
      } catch {
        setReviewAiSnapshot(emptyReviewAiSnapshot);
      }
    } catch {
      setReviewAiSnapshot(emptyReviewAiSnapshot);
    } finally {
      setReviewAiLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (symbol: string, scene: string) => {
    if (!symbol || !scene) {
      setDetail(emptyDetail);
      setDetailLoadFailed(false);
      return;
    }
    setDetailLoading(true);
    setDetailLoadFailed(false);
    try {
      const raw = await fetchStrategyOptimizationDetail({
        symbol,
        scene,
        summaryDays,
        eventLimit: 30,
      });
      setDetail(normalizeDetail(raw));
    } catch (err: any) {
      void err;
      setDetail(emptyDetail);
      setDetailLoadFailed(true);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadEvolutionSnapshot = useCallback(async () => {
    const today = new Date();
    const dateTo = today.toISOString().slice(0, 10);
    const dateFrom = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    try {
      const raw = await fetchWorkflowOverview({
        mode: "evolution",
        inventoryMode: "problem",
        batchId: "",
        batchLimit: 8,
        taskLimit: 80,
        taskPage: 1,
        taskPageSize: 80,
        dateFrom,
        dateTo,
      });
      setEvolutionSnapshot(normalizeEvolutionSnapshot(raw));
    } catch {
      setEvolutionSnapshot((current) => current);
    }
  }, []);

  useEffect(() => {
    void loadOverview(true, false);
  }, [loadOverview]);

  useEffect(() => {
    setEvolutionSnapshot(providedEvolutionSnapshot ?? emptyEvolutionSnapshot);
  }, [providedEvolutionSnapshot]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!providedEvolutionSnapshot) {
        void loadEvolutionSnapshot();
      }
      void loadReviewAiSnapshot();
    }, deferAuxiliaryLoadMs);
    return () => window.clearTimeout(timer);
  }, [deferAuxiliaryLoadMs, loadEvolutionSnapshot, loadReviewAiSnapshot, providedEvolutionSnapshot]);

  const filteredItems = useMemo(() => {
    const wantedSymbol = symbolFilter.trim().toUpperCase();
    return overview.items.filter((item) => {
      if (sceneFilter && item.scene !== sceneFilter) return false;
      if (wantedSymbol && !item.symbol.includes(wantedSymbol)) return false;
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
          decision: buildOptimizationDecisionV2(item, item.latestQualityReasonCode, relatedTasks),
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
    if (!selectedItem) return [];
    return evolutionSnapshot.tasks.filter((task) => task.symbol === selectedItem.symbol && task.scene === selectedItem.scene);
  }, [evolutionSnapshot.tasks, selectedItem]);

  const selectedDecision = useMemo(() => {
    if (!selectedItem) return null;
    return buildOptimizationDecisionV2(selectedItem, fallbackLatestIssue(selectedItem, detail), selectedEvolutionTasks);
  }, [detail, selectedEvolutionTasks, selectedItem]);

  const manualAttentionCount = useMemo(
    () => prioritizedItems.filter((entry) => entry.decision.manualNeeded).length,
    [prioritizedItems],
  );

  const autoProcessingCount = useMemo(
    () => prioritizedItems.filter((entry) => entry.decision.autoRunning).length,
    [prioritizedItems],
  );

  const liveTakeoverCount = useMemo(
    () => Number(overview.candidateLifecycleSummary.live_eligible ?? 0) || 0,
    [overview.candidateLifecycleSummary],
  );

  const publishedPendingCount = useMemo(
    () => Number(overview.candidateLifecycleSummary.published_live ?? 0) || 0,
    [overview.candidateLifecycleSummary],
  );

  const latestReviewAdvice = reviewAiSnapshot.latest?.advice ?? null;
  const autoEvolutionSummary = useMemo(() => {
    const data = overview.autoEvolutionStatus.data ?? {};
    const manualRequiredCount = Number(data.manualRequiredCount ?? 0) || 0;
    const waitingCount = Number(data.waitingCount ?? 0) || 0;
    const autoRunningCount = Number(data.autoRunningCount ?? 0) || 0;
    const autoReadyCount = Number(data.autoReadyCount ?? 0) || 0;
    const parts: string[] = [];
    if (manualRequiredCount > 0) parts.push(`人工 ${manualRequiredCount}`);
    if (waitingCount > 0) parts.push(`等待 ${waitingCount}`);
    if (autoRunningCount > 0) parts.push(`处理中 ${autoRunningCount}`);
    if (autoReadyCount > 0) parts.push(`可自动 ${autoReadyCount}`);
    return parts.join(" / ");
  }, [overview.autoEvolutionStatus.data]);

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
        summary: `当前还有 ${overview.shortageSceneCount} 个场景没补齐，但闭环链路是通的。`,
      };
    }
    if (liveTakeoverCount > 0 || publishedPendingCount > 0) {
      return {
        label: "闭环运行正常",
        tone: "green" as LoopTone,
        summary: `最近有 ${publishedPendingCount} 个场景处于发布观察，${liveTakeoverCount} 个场景已经由新版本接管实盘。`,
      };
    }
    return {
      label: "闭环运行正常",
      tone: "green" as LoopTone,
      summary: "当前没有明显缺口，系统会继续监控、复盘并择优升级实盘策略。",
    };
  }, [autoProcessingCount, liveTakeoverCount, manualAttentionCount, overview.shortageSceneCount, publishedPendingCount]);

  const compactRecentEvents = useMemo(() => detail.recentEvents.slice(0, 4), [detail.recentEvents]);
  const selectedDetailKey = selectedItem ? `${selectedItem.symbol}|${selectedItem.scene}` : "";
  const detailMatchesSelection =
    Boolean(selectedItem)
    && detail.symbol === selectedItem?.symbol
    && detail.scene === selectedItem?.scene;
  const detailRequestedForSelection = Boolean(selectedDetailKey) && detailTargetKey === selectedDetailKey;

  const manualQueue = useMemo<OptimizationQueueEntry[]>(
    () => prioritizedItems.filter((entry) => entry.decision.manualNeeded).slice(0, 6),
    [prioritizedItems],
  );

  const autoQueue = useMemo<OptimizationQueueEntry[]>(
    () =>
      prioritizedItems
        .filter((entry) => {
          if (entry.decision.manualNeeded) {
            return false;
          }
          if (entry.decision.autoRunning || entry.item.actionAutoRunnable) {
            return true;
          }
          return (
            entry.item.actionDecision === "watch" ||
            entry.item.actionDecision === "no_trade" ||
            entry.item.shortageCount > 0
          );
        })
        .slice(0, 6),
    [prioritizedItems],
  );

  useEffect(() => {
    if (queueView === "manual" && manualQueue.length <= 0 && autoQueue.length > 0) {
      setQueueView("auto");
      return;
    }
    if (queueView === "auto" && autoQueue.length <= 0 && manualQueue.length > 0) {
      setQueueView("manual");
    }
  }, [autoQueue.length, manualQueue.length, queueView]);

  const displayedQueue = queueView === "manual" ? manualQueue : autoQueue;
  const visibleQueue = showAllQueue ? displayedQueue : displayedQueue.slice(0, 3);

  useEffect(() => {
    if (!selectedItem) {
      setDetailTargetKey("");
      setDetail(emptyDetail);
      setDetailLoadFailed(false);
      return;
    }
    if (!detailRequestedForSelection) {
      setDetail(emptyDetail);
      setDetailLoadFailed(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void loadDetail(selectedItem.symbol, selectedItem.scene);
    }, deferAuxiliaryLoadMs);
    return () => window.clearTimeout(timer);
  }, [deferAuxiliaryLoadMs, detailRequestedForSelection, loadDetail, selectedItem]);

  useEffect(() => {
    setShowAllQueue(false);
  }, [queueView, sceneFilter, symbolFilter]);

  const handleReloadOverview = async () => {
    await loadOverview(false, true);
    if (!providedEvolutionSnapshot) {
      await loadEvolutionSnapshot();
    }
  };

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
        `系统经验已刷新，新增事件 ${Number(data?.insertedEvents ?? 0) || 0}，更新摘要 ${Number(data?.refreshedSummaryCount ?? 0) || 0}`,
      );
      await loadOverview(false, false);
      if (!providedEvolutionSnapshot) {
        await loadEvolutionSnapshot();
      }
      await loadReviewAiSnapshot();
      if (selectedItem && detailRequestedForSelection) {
        await loadDetail(selectedItem.symbol, selectedItem.scene);
      }
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "刷新策略优化经验失败"));
    } finally {
      setRefreshing(false);
    }
  };

  async function fetchActionableLiveStrategies(item: OptimizationItem) {
    const requestBase = {
      date: localDateText(),
      page: 1,
      pageSize: 100,
      strategyName: "",
      symbol: item.symbol,
      scene: item.scene,
    };
    const activeRaw = await fetchLiveStrategyList({
      ...requestBase,
      status: "ACTIVE",
    });
    const activeRows = (Array.isArray(activeRaw?.items) ? activeRaw.items : [])
      .map(normalizeLiveStrategyActionRow)
      .filter((row: LiveStrategyActionRow) => row.strategyName !== "-");
    if (activeRows.length > 0) {
      return activeRows;
    }
    const fallbackRaw = await fetchLiveStrategyList({
      ...requestBase,
      status: "",
    });
    return (Array.isArray(fallbackRaw?.items) ? fallbackRaw.items : [])
      .map(normalizeLiveStrategyActionRow)
      .filter((row: LiveStrategyActionRow) => row.strategyName !== "-");
  }

  async function submitRegenerate(row: LiveStrategyActionRow) {
    const text = resolveRegenerateText(row);
    const symbol = resolveRegenerateSymbol(row);
    const description = row.description === "-" ? "" : row.description;
    if (!description.trim()) {
      throw new Error(`${row.strategyName} 缺少策略描述`);
    }
    if (!text) {
      throw new Error(`${row.strategyName} 缺少回测频率`);
    }
    if (!symbol) {
      throw new Error(`${row.strategyName} 缺少回测品种`);
    }
    const endDate = localDateText();
    const beginDate = shiftDate(endDate, -(resolveRegenerateDefaultDays(text) - 1));
    await createGeneration({
      sourceType: "MANUAL",
      scene: row.scene || "",
      strategyName: row.strategyName,
      description: description.trim(),
      provider: "deepseek",
      generationEngine: "full_java",
      parentVersion: row.strategyVersion,
      payload: {
        symbols: symbol,
        text,
        beginDate,
        endDate,
      },
    });
  }

  async function executeOfflineAndRegenerate(entries: OptimizationQueueEntry[]) {
    let sceneSuccessCount = 0;
    let offlineCount = 0;
    let generateCount = 0;
    const failures: string[] = [];

    for (const entry of entries) {
      try {
        const liveRows = await fetchActionableLiveStrategies(entry.item);
        if (!liveRows.length) {
          throw new Error("当前没有可操作的实盘策略");
        }
        const itemFailures: string[] = [];
        const rowsReadyForGenerate: LiveStrategyActionRow[] = [];

        for (const row of liveRows) {
          if (row.status === "ACTIVE") {
            try {
              const offlineResult = await offlineLiveStrategy({
                strategyName: row.strategyName,
                strategyVersion: row.strategyVersion,
                symbol: row.symbolScope,
                text: row.textScope,
              });
              offlineCount += 1;
              const closeSignalCount = Number(offlineResult?.closeSignalCount ?? 0) || 0;
              const offlineExecutionStatus = String(offlineResult?.offlineExecutionStatus ?? "").trim();
              if (closeSignalCount <= 0 || (offlineExecutionStatus && offlineExecutionStatus !== "signal_sent")) {
                itemFailures.push(`${row.strategyName} 下线后平仓信号状态异常`);
              }
            } catch (error: any) {
              itemFailures.push(`${row.strategyName} 下线失败：${error?.message || "unknown error"}`);
              continue;
            }
          }
          rowsReadyForGenerate.push(row);
        }

        for (const row of rowsReadyForGenerate) {
          try {
            await submitRegenerate(row);
            generateCount += 1;
          } catch (error: any) {
            itemFailures.push(`${row.strategyName} 生成回测失败：${error?.message || "unknown error"}`);
          }
        }

        if (itemFailures.length > 0) {
          failures.push(`${entry.item.symbol} / ${sceneLabel(entry.item.scene)}：${itemFailures.slice(0, 3).join("；")}`);
        } else {
          sceneSuccessCount += 1;
        }
      } catch (error: any) {
        failures.push(`${entry.item.symbol} / ${sceneLabel(entry.item.scene)}：${error?.message || "处理失败"}`);
      }
    }

    const summary =
      failures.length > 0
        ? `本次处理部分完成：场景成功 ${sceneSuccessCount} 个，下线 ${offlineCount} 条，已提交生成回测 ${generateCount} 条；失败 ${failures.length} 个场景。${failures.slice(0, 3).join("；")}`
        : `处理完成：场景成功 ${sceneSuccessCount} 个，下线 ${offlineCount} 条，已提交生成回测 ${generateCount} 条。`;
    setLastManualActionResult(summary);
    setNotice(summary);
    await loadOverview(false, false);
    if (!providedEvolutionSnapshot) {
      await loadEvolutionSnapshot();
    }
    await loadReviewAiSnapshot();
    if (selectedItem && detailRequestedForSelection) {
      await loadDetail(selectedItem.symbol, selectedItem.scene);
    }
  }

  function focusItem(key: string, loadDetailNow = false) {
    setSelectedKey(key);
    if (!loadDetailNow) {
      setShowSelectedInsight(false);
      setDetailTargetKey("");
      return;
    }
    setShowSelectedInsight(true);
    setDetailTargetKey(key);
  }

  function openManualActionConfirm(entries: OptimizationQueueEntry[], mode: PendingManualAction["mode"]) {
    if (!entries.length) {
      setError("当前没有可执行的策略。");
      return;
    }
    setManualActionConfirm({ entries, mode });
  }

  async function confirmManualAction() {
    if (!manualActionConfirm || manualActionSubmitting) {
      return;
    }
    const keys = manualActionConfirm.entries.map((entry) => entry.key);
    setManualActionSubmitting(true);
    setBusyKeys((current) => Array.from(new Set([...current, ...keys])));
    setError("");
    setNotice("");
    try {
      await executeOfflineAndRegenerate(manualActionConfirm.entries);
      setManualActionConfirm(null);
    } catch (error: any) {
      setError(String(error?.message ?? error ?? "执行人工处理失败"));
    } finally {
      setManualActionSubmitting(false);
      setBusyKeys((current) => current.filter((key) => !keys.includes(key)));
    }
  }

  const loopStages = useMemo<LoopStage[]>(() => {
    const conversion = overview.gapFillConversion;
    return [
      {
        key: "monitor",
        title: "实盘运行",
        metric: `${overview.trackedSymbolCount} 个品种`,
        tone: manualAttentionCount > 0 ? "red" : overview.shortageSceneCount > 0 ? "orange" : "green",
        description:
          manualAttentionCount > 0
            ? `当前有 ${manualAttentionCount} 个场景已经进入需要人工关注的区间。`
            : "系统正在持续监控当前已上线策略的运行结果。",
        actionLabel: "去实盘运行页",
        actionKind: "navigate",
        actionPath: "/live",
      },
      {
        key: "review",
        title: "日末复盘",
        metric: latestReviewAdvice ? "已有最新建议" : "等待新复盘",
        tone: reviewAdviceTone(latestReviewAdvice),
        description: latestReviewAdvice?.summary || "系统会在复盘后给出暂停、升级或继续观察建议。",
        actionLabel: "去复盘报告页",
        actionKind: "navigate",
        actionPath: "/review",
      },
      {
        key: "memory",
        title: "经验沉淀",
        metric: `${overview.generationMemoryReadyCount + overview.sceneMemoryReadyCount + overview.selectionMemoryReadyCount} 份记忆`,
        tone: automationTone(overview.memoryRefreshStatus),
        description:
          overview.memoryRefreshStatus.running
            ? "系统正在把失败原因和有效经验沉淀回提示词记忆。"
            : "生成、场景、选择三类经验会约束下一轮自动生成。",
        actionLabel: "刷新系统经验",
        actionKind: "refresh",
      },
      {
        key: "generate",
        title: "生成升级",
        metric: `${conversion.generationSuccessCount}/${conversion.submittedCount}`,
        tone:
          conversion.generationFailedCount > conversion.generationSuccessCount
            ? "red"
            : autoProcessingCount > 0
              ? "blue"
              : conversion.generationSuccessCount > 0
                ? "green"
                : "orange",
        description:
          conversion.submittedCount > 0
            ? `最近已提交 ${conversion.submittedCount} 次升级尝试。`
            : "系统还没有产生新的升级提交。",
        actionLabel: "去策略生成页",
        actionKind: "navigate",
        actionPath: "/generate",
      },
      {
        key: "backtest",
        title: "回测验证",
        metric: `${conversion.backtestSuccessCount}/${conversion.backtestCreatedCount}`,
        tone:
          conversion.backtestFailedCount > conversion.backtestSuccessCount
            ? "red"
            : conversion.backtestCreatedCount > 0
              ? "green"
              : "orange",
        description:
          conversion.backtestCreatedCount > 0
            ? "生成后的候选会先经过回测和质量门控。"
            : "当前没有新的升级候选进入回测验证。",
        actionLabel: "去回测发布页",
        actionKind: "navigate",
        actionPath: "/backtest",
      },
      {
        key: "publish",
        title: "自动发布",
        metric: `${liveTakeoverCount}/${publishedPendingCount + liveTakeoverCount}`,
        tone: liveTakeoverCount > 0 ? "green" : autoProcessingCount > 0 ? "blue" : "orange",
        description:
          liveTakeoverCount > 0
            ? "最近已经有升级版本真正接管实盘，说明生成、回测、发布链路已经走通。"
            : publishedPendingCount > 0
              ? "最近已有版本发布到实盘，但还在观察期，尚未形成稳定接管结论。"
            : "当前还没有新的升级真正发布到实盘。",
        actionLabel: "去回测发布页",
        actionKind: "navigate",
        actionPath: "/backtest",
      },
    ];
  }, [
    autoProcessingCount,
    latestReviewAdvice,
    manualAttentionCount,
    overview.gapFillConversion,
    overview.generationMemoryReadyCount,
    overview.memoryRefreshStatus,
    overview.sceneMemoryReadyCount,
    overview.selectionMemoryReadyCount,
    overview.shortageSceneCount,
    overview.trackedSymbolCount,
    liveTakeoverCount,
    publishedPendingCount,
  ]);

  const selectedStage = useMemo(
    () => loopStages.find((stage) => stage.key === selectedStageKey) ?? loopStages[0] ?? null,
    [loopStages, selectedStageKey],
  );

  const handleRetryDetail = () => {
    if (!selectedItem) {
      return;
    }
    setDetailTargetKey(`${selectedItem.symbol}|${selectedItem.scene}`);
    void loadDetail(selectedItem.symbol, selectedItem.scene);
  };

  return (
    <div className="workflow-band-card opt-workbench-card">
      <PageLoadingOverlay visible={loading} text="正在加载策略优化数据..." />

      <div className="workflow-band-head">
        <div>
          <h2>策略优化工作台</h2>
        </div>
        <div className="workflow-toolbar-group">
          <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
          {liveTakeoverCount > 0 ? <span className="tag green">已接管实盘 {liveTakeoverCount}</span> : null}
          {publishedPendingCount > 0 ? <span className="tag blue">发布观察 {publishedPendingCount}</span> : null}
          <span className="tag blue">自动处理中 {autoProcessingCount}</span>
          <span className="tag orange">待人工关注 {manualAttentionCount}</span>
        </div>
      </div>

      <div className="workflow-filter-panel opt-filter-panel">
        <div className="workflow-filter-grid opt-filter-grid opt-filter-grid-simple">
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

          <div className="field field-actions">
            <button type="button" className="btn light" onClick={() => void handleReloadOverview()} disabled={loading}>
              刷新页面
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void handleRefresh()}
              disabled={refreshing || !canRefresh}
            >
              {refreshing ? "刷新中..." : "刷新系统经验"}
            </button>
          </div>
        </div>
      </div>

      <section className="opt-loop-shell">
        <article className="opt-loop-visual-card">
          <div className="workflow-section-head">
            <div>
              <h3>自我闭环流程</h3>
              <p>点圆圈节点，就看这一段当前在做什么，以及你现在能按什么按钮。</p>
            </div>
            <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
          </div>

          <div className="opt-loop-ring" style={{ "--loop-gradient": buildLoopGradient(loopStages) } as CSSProperties}>
            <div className="opt-loop-center">
              <span>闭环状态</span>
              <strong>{overallDecision.label}</strong>
              <small>{overallDecision.summary}</small>
            </div>

            {loopStages.map((stage, index) => (
              <button
                key={stage.key}
                type="button"
                className={`opt-loop-node${selectedStageKey === stage.key ? " active" : ""}`}
                style={{ "--loop-angle": `${-90 + index * (360 / loopStages.length)}deg` } as CSSProperties}
                onClick={() => setSelectedStageKey(stage.key)}
              >
                <span className="opt-loop-node-dot" style={{ background: toneHex(stage.tone) }} />
                <strong>{stage.title}</strong>
                <small>{stage.metric}</small>
              </button>
            ))}
          </div>

          <div className="opt-loop-mobile-list">
            {loopStages.map((stage) => (
              <button
                key={`${stage.key}-mobile`}
                type="button"
                className={`opt-loop-mobile-card${selectedStageKey === stage.key ? " active" : ""}`}
                onClick={() => setSelectedStageKey(stage.key)}
              >
                <div className="opt-loop-mobile-top">
                  <div className="opt-loop-mobile-title">
                    <span className="opt-loop-node-dot" style={{ background: toneHex(stage.tone) }} />
                    <strong>{stage.title}</strong>
                  </div>
                  <span className={`tag ${toneClassName(stage.tone)}`}>{stage.metric}</span>
                </div>
                <div className="opt-loop-mobile-body">
                  <span>{stage.description}</span>
                </div>
              </button>
            ))}
          </div>
        </article>

        <article className="opt-loop-detail-card">
          <div className="workflow-section-head">
            <div>
              <h3>操作总览</h3>
              <p>只看手动按钮、系统自动状态，以及最近结果。</p>
            </div>
            <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
          </div>

          <div className="opt-action-card-grid opt-action-card-grid-compact">
            <article className="opt-action-card">
              <h4>需要你手动</h4>
              <p>{manualAttentionCount > 0 ? `当前有 ${manualAttentionCount} 个场景需要你处理。` : "当前没有必须你手动处理的场景。"}</p>
              <p>{manualQueue[0]?.decision.manualAction || "默认让系统自动跑即可。"}</p>
              <div className="opt-action-row">
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => openManualActionConfirm(manualQueue, "batch")}
                  disabled={!manualQueue.length || !canOffline || !canGenerate || manualActionSubmitting}
                >
                  批量下线并生成回测{manualQueue.length ? `（${manualQueue.length}）` : ""}
                </button>
              </div>
            </article>

          <article className="opt-action-card">
            <h4>系统自动处理</h4>
            <p>{autoProcessingCount > 0 ? `当前有 ${autoProcessingCount} 个场景由系统自动推进。` : "当前没有系统自动推进中的场景。"}</p>
            <p>
              自动进化：{automationStateLabel(overview.autoEvolutionStatus)}
              {autoEvolutionSummary ? `，${autoEvolutionSummary}` : ""}
              </p>
              <div className="opt-action-row">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => void handleRefresh()}
                  disabled={refreshing || !canRefresh}
                >
                  {refreshing ? "刷新中..." : "刷新系统经验"}
                </button>
              </div>
            </article>

            <article className="opt-action-card">
              <h4>手动结果</h4>
              <p>{lastManualActionResult || "本次会话还没有新的手动处理结果。"}</p>
            </article>

            <article className="opt-action-card">
              <h4>自动结果</h4>
              <p>{buildAutoResultSummary(overview)}</p>
              <p>已发布待观察：{publishedPendingCount}</p>
              <p>已接管实盘：{liveTakeoverCount}</p>
            </article>
          </div>

          <div style={{ display: "none" }}>
          <div className="workflow-section-head">
            <div>
              <h3>当前阶段说明</h3>
              <p>这一块只回答两件事：系统现在在做什么，你接下来能怎么做。</p>
            </div>
            {selectedStage ? <span className={`tag ${toneClassName(selectedStage.tone)}`}>{selectedStage.title}</span> : null}
          </div>

          {selectedStage ? (
            <>
              <div className="opt-stage-hero">
                <strong>{selectedStage.metric}</strong>
                <p>{selectedStage.description}</p>
              </div>

              <div className="opt-loop-metric-grid">
                <div className="opt-loop-metric">
                  <span>需人工处理</span>
                  <strong>{manualAttentionCount}</strong>
                </div>
                <div className="opt-loop-metric">
                  <span>自动处理中</span>
                  <strong>{autoProcessingCount}</strong>
                </div>
                <div className="opt-loop-metric">
                  <span>场景缺口</span>
                  <strong>{overview.shortageSceneCount}</strong>
                </div>
                <div className="opt-loop-metric">
                  <span>真实发布到实盘</span>
                  <strong>{overview.gapFillConversion.livePublishedCount}</strong>
                </div>
              </div>

              <div className="opt-loop-stage-strip">
                {loopStages.map((stage) => (
                  <button
                    key={`${stage.key}-pill`}
                    type="button"
                    className={`opt-loop-stage-pill${selectedStageKey === stage.key ? " active" : ""}`}
                    onClick={() => setSelectedStageKey(stage.key)}
                  >
                    <span className="opt-loop-node-dot" style={{ background: toneHex(stage.tone) }} />
                    {stage.title}
                  </button>
                ))}
              </div>

              <div className="opt-action-row">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    if (selectedStage.actionKind === "refresh") {
                      void handleRefresh();
                    } else if (selectedStage.actionPath) {
                      navigate(selectedStage.actionPath);
                    }
                  }}
                  disabled={selectedStage.actionKind === "refresh" && (refreshing || !canRefresh)}
                >
                  {selectedStage.actionKind === "refresh" && refreshing ? "刷新中..." : selectedStage.actionLabel}
                </button>
                <button
                  type="button"
                  className="btn light"
                  onClick={() => {
                    if (manualQueue[0]) {
                      focusItem(manualQueue[0].key, true);
                    }
                  }}
                  disabled={!manualQueue.length}
                >
                  查看最需要人工处理的策略
                </button>
              </div>
            </>
          ) : (
            <div className="workflow-board-empty">当前没有可展示的闭环阶段。</div>
          )}
          </div>
        </article>
      </section>

      <section className="opt-simple-panel" style={{ display: "none" }}>
        <div className="workflow-section-head">
          <div>
            <h3>现在你能做什么</h3>
            <p>默认让系统自动跑。只有这里明确提示时，才需要你人工介入。</p>
          </div>
          <div className="opt-head-actions">
            <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
            <button type="button" className="btn light sm" onClick={() => setShowOpsBriefing(true)}>
              查看辅助说明
            </button>
          </div>
        </div>

        <div className="opt-ops-summary">
          <div className="opt-ops-summary-text">
            <strong>{overallDecision.summary}</strong>
            <p>
              自动进化：{automationStateLabel(overview.autoEvolutionStatus)}
              {autoEvolutionSummary ? `（${autoEvolutionSummary}）` : ""}
              ；经验刷新：{automationStateLabel(overview.memoryRefreshStatus)}。
            </p>
          </div>
          <div className="opt-ops-summary-tags">
            <span className={`tag ${toneClassName(overallDecision.tone)}`}>{overallDecision.label}</span>
            {latestReviewAdvice ? <span className={`tag ${toneClassName(reviewAdviceTone(latestReviewAdvice))}`}>有最新复盘建议</span> : null}
          </div>
        </div>

        <div className="opt-action-card-grid opt-action-card-grid-compact">
          <article className="opt-action-card">
            <h4>系统当前结论</h4>
            <p>{overallDecision.summary}</p>
            <p>{selectedDecision?.reason || "当前没有需要额外解释的异常，系统会继续监控与复盘。"}</p>
          </article>

          <article className="opt-action-card">
            <h4>人工现在要不要动</h4>
            <p>{selectedDecision?.manualAction || "当前没有必须立刻人工处理的场景。"}</p>
            <div className="opt-action-row">
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  const target = selectedItem
                    ? prioritizedItems.find((entry) => entry.key === `${selectedItem.symbol}|${selectedItem.scene}`) ?? null
                    : null;
                  if (target) {
                    openManualActionConfirm([target], "single");
                  }
                }}
                disabled={!selectedItem || !selectedDecision?.manualNeeded || !canOffline || !canGenerate || busyKeys.includes(`${selectedItem.symbol}|${selectedItem.scene}`)}
              >
                {selectedItem && busyKeys.includes(`${selectedItem.symbol}|${selectedItem.scene}`) ? "处理中..." : "下线并生成回测"}
              </button>
              <button
                type="button"
                className="btn light"
                onClick={() => openManualActionConfirm(manualQueue, "batch")}
                disabled={!manualQueue.length || !canOffline || !canGenerate || manualActionSubmitting}
              >
                批量处理当前人工队列{manualQueue.length ? `（${manualQueue.length}）` : ""}
              </button>
            </div>
          </article>

        </div>
      </section>

      <section className="opt-simple-panel">
        <div className="workflow-section-head">
          <div>
            <h3>你现在能操作的</h3>
            <p>只保留需要你点的按钮，以及系统已经自动处理到哪一步。</p>
          </div>
        </div>

        <div className="opt-action-card-grid opt-action-card-grid-compact">
          <article className="opt-action-card">
            <h4>需要你手动处理</h4>
            {manualQueue.length ? (
              <div className="opt-confirm-list">
                {manualQueue.slice(0, 3).map(({ key, item, decision }) => (
                  <div key={`manual-${key}`} className="opt-confirm-item">
                    <strong>
                      {item.symbol} / {sceneLabel(item.scene)}
                    </strong>
                    <span>{decision.reason}</span>
                    <span>{buildSceneEngineSummary(item)}</span>
                    <span>{buildItemResultSummary(item)}</span>
                    <button
                      type="button"
                      className="btn danger sm"
                      onClick={() => openManualActionConfirm([{ key, item, decision }], "single")}
                      disabled={!canOffline || !canGenerate || busyKeys.includes(key)}
                    >
                      {busyKeys.includes(key) ? "处理中..." : "下线并生成回测"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p>当前没有必须你手动处理的场景。</p>
            )}
            {manualQueue.length > 1 ? (
              <div className="opt-action-row">
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => openManualActionConfirm(manualQueue, "batch")}
                  disabled={!canOffline || !canGenerate || manualActionSubmitting}
                >
                  批量下线并生成回测（{manualQueue.length}）
                </button>
              </div>
            ) : null}
          </article>

          <article className="opt-action-card">
            <h4>系统自动处理中的</h4>
            {autoQueue.length ? (
              <div className="opt-confirm-list">
                {autoQueue.slice(0, 3).map(({ key, item, decision }) => (
                  <div key={`auto-${key}`} className="opt-confirm-item">
                    <strong>
                      {item.symbol} / {sceneLabel(item.scene)}
                    </strong>
                    <span>{decision.systemAction}</span>
                    <span>{buildSceneEngineSummary(item)}</span>
                    <span>{buildItemResultSummary(item)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p>当前没有需要你额外关注的自动处理场景。</p>
            )}
          </article>
        </div>
      </section>

      <section className="opt-simple-panel" style={{ display: "none" }}>
        <div className="workflow-section-head">
          <div>
            <h3>处理队列</h3>
            <p>{queueView === "manual" ? "这里只放需要你处理的策略。" : "这里只放系统自动推进中的策略。"}</p>
          </div>
          <div className="opt-queue-toolbar">
            <div className="opt-queue-switch" role="tablist" aria-label="处理队列视图">
              <button
                type="button"
                className={`opt-queue-switch-btn${queueView === "manual" ? " active" : ""}`}
                onClick={() => setQueueView("manual")}
              >
                人工处理
                <span>{manualQueue.length}</span>
              </button>
              <button
                type="button"
                className={`opt-queue-switch-btn${queueView === "auto" ? " active" : ""}`}
                onClick={() => setQueueView("auto")}
              >
                自动处理中
                <span>{autoQueue.length}</span>
              </button>
            </div>
            {queueView === "manual" && manualQueue.length ? (
              <button
                type="button"
                className="btn danger sm"
                onClick={() => openManualActionConfirm(manualQueue, "batch")}
                disabled={!canOffline || !canGenerate || manualActionSubmitting}
              >
                批量下线并生成回测（{manualQueue.length}）
              </button>
            ) : null}
          </div>
        </div>

        <div className="opt-queue-list">
          {visibleQueue.map(({ key, item, decision }) => (
            <article key={key} className="opt-queue-card">
              <div className="opt-queue-card-top">
                <strong>
                  {item.symbol} / {sceneLabel(item.scene)}
                </strong>
                <span className={`tag ${toneClassName(decision.tone)}`}>{decision.label}</span>
              </div>

              <div className="opt-queue-card-body">
                <p>
                  <strong>为什么看它：</strong>
                  {decision.reason}
                </p>
                <p>
                  <strong>现在怎么做：</strong>
                  {decision.manualAction}
                </p>
              </div>

              <div className="opt-queue-card-actions">
                <button type="button" className="btn light" onClick={() => focusItem(key, true)}>
                  展开详情
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => openManualActionConfirm([{ key, item, decision }], "single")}
                  disabled={!decision.manualNeeded || !canOffline || !canGenerate || busyKeys.includes(key)}
                >
                  {busyKeys.includes(key) ? "处理中..." : "下线并生成回测"}
                </button>
              </div>
            </article>
          ))}

          {displayedQueue.length > 3 ? (
            <div className="opt-list-toggle">
              <button type="button" className="btn light" onClick={() => setShowAllQueue((current) => !current)}>
                {showAllQueue ? "鏀惰捣澶勭悊闃熷垪" : `灞曞紑鍏ㄩ儴澶勭悊闃熷垪锛?${displayedQueue.length}锛?`}
              </button>
            </div>
          ) : null}

          {!loading && !displayedQueue.length ? (
            <div className="workflow-board-empty">当前筛选条件下没有需要展示的策略。</div>
          ) : null}
        </div>
      </section>

      <section className="opt-simple-panel" style={{ display: "none" }}>
        <div className="workflow-section-head">
          <div>
            <h3>当前策略怎么处理</h3>
            <p>只保留你现在要判断和要操作的内容。</p>
          </div>
          {selectedItem ? <span className="tag blue">{selectedItem.symbol} / {sceneLabel(selectedItem.scene)}</span> : null}
        </div>

        {selectedItem && selectedDecision ? (
          <>
            <div className="opt-selected-summary">
              <div className="opt-selected-summary-text">
                <strong>{selectedDecision.summary}</strong>
                <p>{selectedDecision.reason}</p>
              </div>
              <div className="opt-action-row">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setShowSelectedInsight((current) => !current)}
                >
                  {showSelectedInsight ? "鏀惰捣绛栫暐璇存槑" : "灞曞紑绛栫暐璇存槑"}
                </button>
                {!detailRequestedForSelection ? (
                  <button
                    type="button"
                    className="btn light"
                    onClick={() => {
                      if (selectedDetailKey) {
                        focusItem(selectedDetailKey, true);
                      }
                    }}
                  >
                    鍔犺浇鏈€杩戠粨鏋?
                  </button>
                ) : null}
              </div>
            </div>

            {showSelectedInsight ? (
          <div className="opt-action-card-grid opt-action-card-grid-selected">
            <article className="opt-action-card">
              <h4>为什么现在看它</h4>
              <p>{selectedDecision.summary}</p>
              <p>{selectedDecision.reason}</p>
              <div className="opt-loop-metric-grid">
                <div className="opt-loop-metric">
                  <span>当前活跃</span>
                  <strong>{selectedItem.activeCount}</strong>
                </div>
                <div className="opt-loop-metric">
                  <span>场景缺口</span>
                  <strong>{selectedItem.shortageCount}</strong>
                </div>
                <div className="opt-loop-metric">
                  <span>候选储备</span>
                  <strong>{selectedItem.reserveCandidateCount}</strong>
                </div>
                <div className="opt-loop-metric">
                  <span>已发布到实盘</span>
                  <strong>{selectedItem.gapFillPublishedCount}</strong>
                </div>
              </div>
            </article>

            <article className="opt-action-card">
              <h4>现在建议怎么做</h4>
              <p>{selectedDecision.manualAction}</p>
              {detailLoading ? <p>详情加载中...</p> : null}
              {!detailLoading && !detailLoadFailed && !detailRequestedForSelection ? (
                <div className="opt-detail-state">
                  <p>需要确认最近一次结果时，再点按钮加载，不让首屏变重。</p>
                  <button
                    type="button"
                    className="btn light"
                    onClick={() => {
                      if (selectedDetailKey) {
                        focusItem(selectedDetailKey, true);
                      }
                    }}
                  >
                    加载最近结果
                  </button>
                </div>
              ) : null}
              {!detailLoading && detailLoadFailed ? (
                <div className="opt-detail-state">
                  <p>最近结果暂时没拿到，可以重试。</p>
                  <button type="button" className="btn light" onClick={handleRetryDetail}>
                    重试
                  </button>
                </div>
              ) : null}
              {!detailLoading && !detailLoadFailed && detailRequestedForSelection && detailMatchesSelection && compactRecentEvents.length ? (
                <div className="opt-manual-hints">
                  {compactRecentEvents.map((item, index) => (
                    <div key={`${item.eventTime}-${item.reasonCode}-${index}`} className="opt-manual-hint">
                      {item.eventTime || "-"} / {formatReasonCode(item.reasonCode) || item.reasonCode || "-"} / {item.reasonText || "暂无补充说明"}
                    </div>
                  ))}
                </div>
              ) : null}
              {!detailLoading && !detailLoadFailed && detailRequestedForSelection && !compactRecentEvents.length ? <p>当前没有最近事件记录。</p> : null}
            </article>
          </div>
            ) : null}
          </>
        ) : (
          <div className="workflow-board-empty">{loading ? "总览加载中..." : "请先从上面的策略列表里选一个场景。"}</div>
        )}
      </section>
      <WorkbenchModal
        open={Boolean(error || notice)}
        title={error ? "错误提示" : "操作完成"}
        width="medium"
        onClose={() => {
          setError("");
          setNotice("");
        }}
      >
        <div className="reason" style={{ marginTop: 0 }}>{error || notice}</div>
      </WorkbenchModal>
      <WorkbenchModal
        open={Boolean(manualActionConfirm)}
        title={manualActionConfirm?.mode === "batch" ? "确认批量处理" : "确认处理当前策略"}
        width="medium"
        onClose={() => {
          if (!manualActionSubmitting) {
            setManualActionConfirm(null);
          }
        }}
        actions={
          <button className="btn danger" onClick={() => void confirmManualAction()} disabled={manualActionSubmitting}>
            {manualActionSubmitting ? "执行中..." : "确认执行"}
          </button>
        }
      >
        {manualActionConfirm ? (
          <div className="opt-confirm-stack">
            <div className="reason" style={{ marginTop: 0 }}>
              {manualActionConfirm.mode === "batch"
                ? `会对当前人工队列中的 ${manualActionConfirm.entries.length} 个场景执行“下线并生成回测”。如果某个场景已没有在线策略，系统会直接用现有实盘策略记录发起重新生成。`
                : "会先尝试下线当前场景对应的在线实盘策略，然后立刻提交下一轮策略生成与回测。"}
            </div>
            <div className="opt-confirm-list">
              {manualActionConfirm.entries.map((entry) => (
                <div key={`confirm-${entry.key}`} className="opt-confirm-item">
                  <strong>
                    {entry.item.symbol} / {sceneLabel(entry.item.scene)}
                  </strong>
                  <span>{entry.decision.reason}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </WorkbenchModal>
      <WorkbenchModal
        open={false && showOpsBriefing}
        title="辅助说明"
        width="large"
        onClose={() => setShowOpsBriefing(false)}
      >
        <div className="opt-briefing-stack">
          <section className="opt-briefing-section">
            <h4>系统自动化状态</h4>
            <div className="opt-manual-hints">
              <div className="opt-manual-hint">
                自动进化：{automationStateLabel(overview.autoEvolutionStatus)}
                {autoEvolutionSummary ? `（${autoEvolutionSummary}）` : ""}
              </div>
              <div className="opt-manual-hint">经验刷新：{automationStateLabel(overview.memoryRefreshStatus)}</div>
            </div>
          </section>

          <section className="opt-briefing-section">
            <h4>最新复盘建议</h4>
            <p>{latestReviewAdvice?.summary || "最近还没有新的 AI 复盘建议。"}</p>
            <div className="opt-manual-hints">
              {(latestReviewAdvice?.operationSuggestions.length
                ? latestReviewAdvice.operationSuggestions.slice(0, 3)
                : ["如果策略持续亏损且系统提示需人工关注，优先去实盘运行页下线，再让系统按改进意见重新生成回测。"]
              ).map((suggestion) => (
                <div key={suggestion} className="opt-manual-hint">
                  {suggestion}
                </div>
              ))}
            </div>
          </section>

          <section className="opt-briefing-section">
            <h4>默认操作原则</h4>
            <div className="opt-manual-hints">
              <div className="opt-manual-hint">首屏如果没有明确红色提示，默认先让系统自动跑，不需要手动干预。</div>
              <div className="opt-manual-hint">只有进入人工队列的策略，才建议使用“下线并生成回测”或“批量处理”按钮。</div>
              <div className="opt-manual-hint">更深的经验摘要和最近事件，按需点开单条策略再看即可，不占首屏。</div>
            </div>
          </section>
        </div>
      </WorkbenchModal>
    </div>
  );
}
