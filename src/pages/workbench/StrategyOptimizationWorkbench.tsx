import { useCallback, useEffect, useMemo, useState } from "react";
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
    maxSeverity?: number;
    latestReasonCode?: string;
    latestEventTime?: string;
  };
  recentEvents: OptimizationEvent[];
};

const SCENE_OPTIONS = [
  { value: "", label: "全部场景" },
  { value: "trend", label: "趋势" },
  { value: "channel", label: "通道" },
  { value: "breakout", label: "突破" },
  { value: "range", label: "震荡" },
  { value: "reversal", label: "反转" },
];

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

function scoreText(value: number) {
  if (!Number.isFinite(value)) {
    return "-";
  }
  return value > 0 ? `+${value}` : `${value}`;
}

function memoryText(value: string, fallback: string) {
  return value || fallback;
}

export function StrategyOptimizationWorkbench() {
  const canRefresh = hasActionPermission("workflow.batchRerun") || hasActionPermission("workflow.rerun");
  const [overview, setOverview] = useState<OptimizationOverview>(emptyOverview);
  const [detail, setDetail] = useState<OptimizationDetail>(emptyDetail);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [sceneFilter, setSceneFilter] = useState("");
  const [symbolFilter, setSymbolFilter] = useState("");
  const [requiredActiveCount, setRequiredActiveCount] = useState(2);
  const [summaryDays, setSummaryDays] = useState(30);
  const [selectedKey, setSelectedKey] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = normalizeOverview(await fetchStrategyOptimizationOverview({
        text: "15m",
        requiredActiveCount,
        summaryDays,
      }));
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
      const data = normalizeDetail(await fetchStrategyOptimizationDetail({
        symbol,
        scene,
        summaryDays,
        eventLimit: 30,
      }));
      setDetail(data);
    } catch (err: any) {
      setDetail(emptyDetail);
      setDetailError(String(err?.message ?? err ?? "加载策略优化详情失败"));
    } finally {
      setDetailLoading(false);
    }
  }, [summaryDays]);

  useEffect(() => {
    void loadOverview();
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
      setNotice(`优化记忆已刷新，事件 ${Number(data?.insertedEvents ?? 0) || 0}，摘要 ${Number(data?.refreshedSummaryCount ?? 0) || 0}`);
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

  return (
    <div className="workflow-band-card opt-workbench-card">
      <div className="workflow-band-head">
        <div>
          <h2>策略优化工作台</h2>
          <p>把武器库缺口、场景记忆、策略选择记忆和最近质量事件放在一个工作台里，直接看清哪里缺、哪里弱、下一步该补什么。</p>
        </div>
        <div className="workflow-toolbar-group">
          <span className="tag blue">订阅品种 {overview.trackedSymbolCount}</span>
          <span className="tag orange">缺口场景 {overview.shortageSceneCount}</span>
          <span className="tag green">已满足 {overview.satisfiedSceneCount}</span>
        </div>
      </div>

      <div className="workflow-filter-panel opt-filter-panel">
        <div className="workflow-filter-grid opt-filter-grid">
          <label className="field">
            <span>场景</span>
            <select value={sceneFilter} onChange={(event) => setSceneFilter(event.target.value)}>
              {SCENE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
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

          <label className="field">
            <span>记忆窗口天数</span>
            <input
              type="number"
              min={7}
              max={365}
              value={summaryDays}
              onChange={(event) => setSummaryDays(Math.max(7, Math.min(365, Number(event.target.value) || 30)))}
            />
          </label>

          <div className="field field-actions">
            <button type="button" className="btn light" onClick={() => void loadOverview()} disabled={loading}>
              刷新总览
            </button>
            <button type="button" className="btn primary" onClick={() => void handleRefresh()} disabled={refreshing || !canRefresh}>
              {refreshing ? "刷新中..." : "刷新优化记忆"}
            </button>
          </div>
        </div>

        <div className="workflow-summary-strip">
          <span className="tag blue">生成记忆 {overview.generationMemoryReadyCount}</span>
          <span className="tag purple">场景记忆 {overview.sceneMemoryReadyCount}</span>
          <span className="tag orange">选择记忆 {overview.selectionMemoryReadyCount}</span>
          <span className="tag red">质量快照 {overview.qualitySnapshotReadyCount}</span>
        </div>
      </div>

      {error ? <p className="danger-text">{error}</p> : null}
      {notice ? <p className="success-text">{notice}</p> : null}

      <div className="opt-summary-grid">
        <article className="workflow-metric-card">
          <div className="workflow-card-head"><span className="workflow-dot workflow-tone-orange" />当前缺口</div>
          <strong>{overview.shortageSceneCount}</strong>
          <p className="workflow-tone-orange">至少补到每场景 {overview.requiredActiveCount} 个活跃策略</p>
        </article>
        <article className="workflow-metric-card">
          <div className="workflow-card-head"><span className="workflow-dot workflow-tone-green" />已满足</div>
          <strong>{overview.satisfiedSceneCount}</strong>
          <p className="workflow-tone-green">当前已达到武器库要求的 symbol + scene 组合</p>
        </article>
        <article className="workflow-metric-card">
          <div className="workflow-card-head"><span className="workflow-dot workflow-tone-purple" />当前筛选</div>
          <strong>{filteredItems.length}</strong>
          <p className="workflow-tone-purple">按当前场景 / 品种筛选后的工作项数量</p>
        </article>
        <article className="workflow-metric-card">
          <div className="workflow-card-head"><span className="workflow-dot workflow-tone-blue" />记忆窗口</div>
          <strong>{overview.summaryDays}</strong>
          <p className="workflow-tone-blue">最近 {overview.summaryDays} 天的场景与策略优化沉淀</p>
        </article>
      </div>

      <div className="opt-main-grid">
        <div className="opt-list-panel">
          <div className="workflow-section-head">
            <div>
              <h3>缺口与覆盖清单</h3>
              <p>先从这里看每个品种每个场景当前缺了多少，以及最近是不是已经积累了足够的优化记忆。</p>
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
                    <span>活跃 {item.activeCount}/{item.requiredActiveCount}</span>
                  </div>
                  <div className="opt-list-card-stats">
                    <span className="tag orange">缺口 {item.shortageCount}</span>
                    <span className="tag red">失败 {item.qualityFailureCount}</span>
                    <span className="tag green">成功 {item.qualitySuccessCount}</span>
                    <span className="tag purple">临近通过 {item.qualityNearPassCount}</span>
                  </div>
                  <p>{item.latestQualityReasonCode || "最近没有明显失败聚类"}</p>
                </button>
              );
            })}
            {!loading && !filteredItems.length ? <div className="workflow-board-empty">当前筛选下暂无优化工作项</div> : null}
          </div>
        </div>

        <div className="opt-detail-panel">
          <div className="workflow-section-head">
            <div>
              <h3>策略优化详情</h3>
              <p>这里直接看场景记忆、策略选择记忆和最近质量事件，不用再去手工翻表。</p>
            </div>
            {selectedItem ? <span className="tag purple">{selectedItem.symbol} / {sceneLabel(selectedItem.scene)}</span> : null}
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
                  <span>目标活跃</span>
                  <strong>{selectedItem.requiredActiveCount}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>最近事件</span>
                  <strong>{detail.qualitySnapshot.eventCount ?? 0}</strong>
                </div>
                <div className="workflow-mini-stat">
                  <span>最大严重度</span>
                  <strong>{detail.qualitySnapshot.maxSeverity ?? 0}</strong>
                </div>
              </div>

              <div className="opt-memory-grid">
                <section className="opt-memory-block">
                  <h4>生成记忆</h4>
                  <pre>{memoryText(detail.generationMemorySummary, "当前还没有可用的生成记忆。")}</pre>
                </section>
                <section className="opt-memory-block">
                  <h4>场景记忆</h4>
                  <pre>{memoryText(detail.sceneMemorySummary, "当前还没有可用的场景记忆。")}</pre>
                </section>
                <section className="opt-memory-block">
                  <h4>选择记忆</h4>
                  <pre>{memoryText(detail.selectionMemorySummary, "当前还没有可用的策略选择记忆。")}</pre>
                </section>
              </div>

              <section className="opt-quality-block">
                <div className="workflow-detail-head">
                  <strong>质量快照</strong>
                  <span className="tag blue">{detail.qualitySnapshot.latestEventTime || "-"}</span>
                </div>
                <div className="workflow-detail-meta">
                  <span>成功 {detail.qualitySnapshot.successCount ?? 0}</span>
                  <span>失败 {detail.qualitySnapshot.failureCount ?? 0}</span>
                  <span>临近通过 {detail.qualitySnapshot.nearPassCount ?? 0}</span>
                  <span>最新原因 {detail.qualitySnapshot.latestReasonCode || "-"}</span>
                </div>
              </section>

              <section className="opt-event-block">
                <div className="workflow-detail-head">
                  <strong>最近质量事件</strong>
                  <span className="tag orange">{detail.recentEvents.length} 条</span>
                </div>
                <div className="opt-event-list">
                  {detailLoading ? <div className="workflow-board-empty">详情加载中...</div> : null}
                  {!detailLoading && detail.recentEvents.map((item, index) => (
                    <article key={`${item.eventTime}-${item.reasonCode}-${index}`} className="opt-event-row">
                      <div className="opt-event-row-top">
                        <span className={`tag ${eventTone(item.eventType)}`}>{item.eventType || "-"}</span>
                        <strong>{item.reasonCode || "-"}</strong>
                        <span className="tag blue">{item.sourceStage || "-"}</span>
                      </div>
                      <div className="opt-event-row-meta">
                        <span>{item.strategyName || "-"}</span>
                        <span>{item.strategyVersion || "-"}</span>
                        <span>严重度 {item.severity}</span>
                        <span>影响 {scoreText(item.scoreImpact)}</span>
                        <span>{item.eventTime || "-"}</span>
                      </div>
                      <p>{item.reasonText || "-"}</p>
                    </article>
                  ))}
                  {!detailLoading && !detail.recentEvents.length ? <div className="workflow-board-empty">当前没有最近质量事件</div> : null}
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

