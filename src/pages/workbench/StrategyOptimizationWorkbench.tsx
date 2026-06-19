import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { hasActionPermission } from "../../lib/permission";
import {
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
  shortageSceneCount: number;
  satisfiedSceneCount: number;
  generationMemoryReadyCount: number;
  sceneMemoryReadyCount: number;
  selectionMemoryReadyCount: number;
  qualitySnapshotReadyCount: number;
  gapFillConversion: GapFillConversion;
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
  shortageSceneCount: 0,
  satisfiedSceneCount: 0,
  generationMemoryReadyCount: 0,
  sceneMemoryReadyCount: 0,
  selectionMemoryReadyCount: 0,
  qualitySnapshotReadyCount: 0,
  gapFillConversion: emptyGapFillConversion,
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

function normalizeOverview(raw: any): OptimizationOverview {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  const overviewGapFillConversion = normalizeGapFillConversion(raw?.gapFillConversion);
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
    gapFillConversion: overviewGapFillConversion,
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

function sourceLabel(value: string) {
  const source = String(value || "").toUpperCase();
  if (source === "CLASSIC_TEMPLATE") return "经典";
  if (source === "NEAR_PASS_REPAIR") return "修复";
  if (source === "LIVE_DERIVED") return "实盘参考";
  if (source === "EXPLORATION") return "探索";
  return "未知";
}

function fallbackLatestIssue(item: OptimizationItem | null, detail: OptimizationDetail) {
  return detail.qualitySnapshot.latestReasonCode || item?.latestQualityReasonCode || "-";
}

export function StrategyOptimizationWorkbench() {
  const canRefresh = hasActionPermission("workflow.batchRerun") || hasActionPermission("workflow.rerun");
  const [overview, setOverview] = useState<OptimizationOverview>(emptyOverview);
  const [detail, setDetail] = useState<OptimizationDetail>(emptyDetail);
  const [loading, setLoading] = useState(true);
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
      const data = normalizeOverview(
        await fetchStrategyOptimizationOverview({
          text: "15m",
          requiredActiveCount,
          summaryDays,
        }),
      );
      setOverview(data);
    } catch (err: any) {
      setOverview(emptyOverview);
      setError(String(err?.message ?? err ?? "加载策略优化总览失败"));
    } finally {
      setLoading(false);
    }
  }, [requiredActiveCount, summaryDays]);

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
  }, [loadOverview]);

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

  const memorySections = useMemo(() => {
    const sections: MemorySection[] = [
      { key: "generation", title: "生成建议", text: detail.generationMemorySummary },
      { key: "scene", title: "场景提醒", text: detail.sceneMemorySummary },
      { key: "selection", title: "选择提醒", text: detail.selectionMemorySummary },
    ];
    return sections.filter((item) => item.text);
  }, [detail.generationMemorySummary, detail.sceneMemorySummary, detail.selectionMemorySummary]);

  const compactRecentEvents = useMemo(() => detail.recentEvents.slice(0, 8), [detail.recentEvents]);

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

              {memorySections.length ? (
                <div className="opt-memory-grid opt-memory-grid-compact">
                  {memorySections.map((item) => (
                    <section key={item.key} className="opt-memory-block">
                      <h4>{item.title}</h4>
                      <pre>{item.text}</pre>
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
