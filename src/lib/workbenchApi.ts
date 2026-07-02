import { postGateway } from "./gatewayClient";

export const workbenchMethods = {
  generationCreate: { serverName: "INDSvr", method: "dc.ind.strategy.candidate.generate" },
  generationList: { serverName: "INDSvr", method: "dc.ind.workbench.generation.list.query" },
  generationDetail: { serverName: "INDSvr", method: "dc.ind.workbench.generation.detail.query" },
  generationPrompt: { serverName: "INDSvr", method: "dc.ind.workbench.generation.prompt.query" },
  generationResponse: { serverName: "INDSvr", method: "dc.ind.workbench.generation.response.query" },
  workflowOverview: { serverName: "INDSvr", method: "dc.ind.workbench.workflow.overview.query" },
  workflowRerun: { serverName: "INDSvr", method: "dc.ind.workbench.workflow.rerun" },
  workflowPromptCatalog: { serverName: "INDSvr", method: "dc.ind.workbench.workflow.prompt.catalog.query" },
  workflowPromptSave: { serverName: "INDSvr", method: "dc.ind.workbench.workflow.prompt.save" },
  strategyOptimizationOverview: { serverName: "INDSvr", method: "dc.ind.workbench.strategy.optimization.overview.query" },
  strategyOptimizationDetail: { serverName: "INDSvr", method: "dc.ind.workbench.strategy.optimization.detail.query" },
  strategyOptimizationRefresh: { serverName: "INDSvr", method: "dc.ind.workbench.strategy.optimization.refresh" },
  externalStrategyQualityList: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.list.query" },
  externalStrategyQualityDetail: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.detail.query" },
  externalStrategyQualityPrompt: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.prompt.query" },
  externalStrategyQualityResponse: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.response.query" },
  externalStrategyQualityAnalyze: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.analyze.query" },
  externalStrategyQualitySubmit: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.submit.query" },
  externalStrategyQualityExport: { serverName: "BatchSvr", method: "dc.batch.workbench.external.strategy.quality.export.query" },

  backtestCreate: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.create" },
  backtestList: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.list.query" },
  backtestDetail: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.detail.query" },
  backtestReport: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.report.query" },
  publishRecordList: { serverName: "SIMSvr", method: "dc.sim.workbench.publish.record.list.query" },

  klineSupportedTexts: { serverName: "INDSvr", method: "dc.ind.kline.supported.texts.query" },
  liveSelectionList: { serverName: "INDSvr", method: "dc.ind.workbench.live.selection.list.query" },
  liveSelectionDetail: { serverName: "INDSvr", method: "dc.ind.workbench.live.selection.detail.query" },
  liveStrategyList: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.list.query" },
  liveSignalList: { serverName: "INDSvr", method: "dc.ind.workbench.live.signal.list.query" },
  liveOrderList: { serverName: "INDSvr", method: "dc.ind.workbench.live.order.list.query" },
  liveTradeList: { serverName: "INDSvr", method: "dc.ind.workbench.live.trade.list.query" },
  livePositionSnapshotList: { serverName: "INDSvr", method: "dc.ind.workbench.live.position.snapshot.list.query" },
  liveBalanceSnapshotList: { serverName: "INDSvr", method: "dc.ind.workbench.live.balance.snapshot.list.query" },
  liveStrategyOnline: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.online" },
  liveStrategyOffline: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.offline" },
  liveStrategyOfflineStatus: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.offline.status" },
  liveStrategyBatchDelete: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.batch.delete" },
  liveStrategyGapFill: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.gap.fill" },
  liveStrategyBackupExport: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.backup.export" },
  liveStrategyBackupRestore: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.backup.restore" },
  systemDeepSeekSettingsQuery: { serverName: "INDSvr", method: "dc.ind.workbench.system.deepseek.settings.query" },
  systemDeepSeekSettingsSave: { serverName: "INDSvr", method: "dc.ind.workbench.system.deepseek.settings.save" },
  systemTelegramSettingsQuery: { serverName: "QuantSvr", method: "dc.quant.workbench.system.telegram.settings.query" },
  systemTelegramSettingsSave: { serverName: "QuantSvr", method: "dc.quant.workbench.system.telegram.settings.save" },
  systemTelegramTestSend: { serverName: "QuantSvr", method: "dc.quant.workbench.system.telegram.test.send" },

  reviewYesterday: { serverName: "BatchSvr", method: "dc.batch.workbench.review.system.yesterday.query" },
  reviewRuntime: { serverName: "BatchSvr", method: "dc.batch.workbench.review.system.runtime.query" },
  quantDailyReviewList: { serverName: "QuantSvr", method: "dc.quant.workbench.review.daily.list.query" },
  quantIdList: { serverName: "QuantSvr", method: "dc.quant.workbench.quantid.list.query" },

  systemOverview: { serverName: "BatchSvr", method: "dc.batch.workbench.system.overview.query" },
  systemErrorList: { serverName: "BatchSvr", method: "dc.batch.workbench.system.error.list.query" },
  systemErrorDetail: { serverName: "BatchSvr", method: "dc.batch.workbench.system.error.detail.query" },
  systemErrorFile: { serverName: "BatchSvr", method: "dc.batch.workbench.system.error.file.query" },
  systemServerMonitorSnapshot: { serverName: "BatchSvr", method: "dc.batch.workbench.system.server.monitor.snapshot.query" },
  systemServerMonitorHistory: { serverName: "BatchSvr", method: "dc.batch.workbench.system.server.monitor.history.query" },
  systemProcessMonitorSnapshot: { serverName: "BatchSvr", method: "dc.batch.workbench.system.process.monitor.snapshot.query" },
  systemProcessMonitorHistory: { serverName: "BatchSvr", method: "dc.batch.workbench.system.process.monitor.history.query" },

  quantDailyReviewQuantIds: { serverName: "QuantSvr", method: "dc.quant.daily.review.quantid.list" },
  quantDailyReviewQuery: { serverName: "QuantSvr", method: "dc.quant.daily.review.query" },
  quantDailyReviewGenerate: { serverName: "QuantSvr", method: "dc.quant.daily.review.generate" },
} as const;

export async function postWorkbench<TReq extends object, TResp>(key: keyof typeof workbenchMethods, content: TReq) {
  const def = workbenchMethods[key];
  return postGateway<TReq, TResp>({
    serverName: def.serverName,
    method: def.method,
    content,
  });
}

function unwrap<T>(value: any): T {
  return (value?.data ?? value) as T;
}

const fallbackSupportedKlineTexts = ["1m", "5m", "15m", "30m", "1h", "1d"];
const fallbackDefaultKlineText = "15m";

type SupportedKlineTexts = {
  supportedTexts: string[];
  defaultText: string;
};

let supportedKlineTextsCache: SupportedKlineTexts | null = null;
let supportedKlineTextsPromise: Promise<SupportedKlineTexts> | null = null;
const subscribedSymbolsCache = new Map<string, string[]>();
const subscribedSymbolsPromiseCache = new Map<string, Promise<string[]>>();

function normalizeKlineTexts(value: any): SupportedKlineTexts {
  const rawTexts = Array.isArray(value?.supportedTexts) ? value.supportedTexts : fallbackSupportedKlineTexts;
  const supportedTexts: string[] = Array.from(
    new Set(
      rawTexts
        .map((item: any) => String(item ?? "").trim())
        .filter(Boolean),
    ),
  );
  const defaultText: string = supportedTexts.includes(String(value?.defaultText ?? "").trim())
    ? String(value?.defaultText ?? "").trim()
    : (supportedTexts.includes(fallbackDefaultKlineText) ? fallbackDefaultKlineText : (supportedTexts[0] || fallbackDefaultKlineText));
  return {
    supportedTexts: supportedTexts.length > 0 ? supportedTexts : [...fallbackSupportedKlineTexts],
    defaultText,
  };
}

export async function fetchGenerationList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("generationList", content));
}

export async function fetchGenerationDetail(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("generationDetail", content));
}

export async function fetchGenerationPrompt(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("generationPrompt", content));
}

export async function fetchGenerationResponse(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("generationResponse", content));
}

export async function createGeneration(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("generationCreate", content));
}

export async function fetchWorkflowOverview(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("workflowOverview", content));
}

export async function rerunWorkflowTasks(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("workflowRerun", content));
}

export async function fetchWorkflowPromptCatalog(content: Record<string, unknown> = {}) {
  return unwrap<any>(await postWorkbench("workflowPromptCatalog", content));
}

export async function saveWorkflowPromptItem(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("workflowPromptSave", content));
}

export async function fetchStrategyOptimizationOverview(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("strategyOptimizationOverview", content));
}

export async function fetchStrategyOptimizationDetail(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("strategyOptimizationDetail", content));
}

export async function refreshStrategyOptimization(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("strategyOptimizationRefresh", content));
}

export async function fetchExternalStrategyQualityList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualityList", content));
}

export async function fetchExternalStrategyQualityDetail(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualityDetail", content));
}

export async function fetchExternalStrategyQualityPrompt(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualityPrompt", content));
}

export async function fetchExternalStrategyQualityResponse(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualityResponse", content));
}

export async function analyzeExternalStrategyQuality(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualityAnalyze", content));
}

export async function submitExternalStrategyQuality(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualitySubmit", content));
}

export async function exportExternalStrategyQuality(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("externalStrategyQualityExport", content));
}

export async function fetchBacktestList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("backtestList", content));
}

export async function fetchBacktestDetail(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("backtestDetail", content));
}

export async function fetchBacktestReport(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("backtestReport", content));
}

export async function fetchPublishRecordList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("publishRecordList", content));
}

export async function fetchSupportedKlineTexts(): Promise<SupportedKlineTexts> {
  if (supportedKlineTextsCache) {
    return supportedKlineTextsCache;
  }
  if (!supportedKlineTextsPromise) {
    supportedKlineTextsPromise = postWorkbench("klineSupportedTexts", {})
      .then((value) => {
        const normalized = normalizeKlineTexts(unwrap<any>(value));
        supportedKlineTextsCache = normalized;
        return normalized;
      })
      .catch(() => {
        const fallback = {
          supportedTexts: [...fallbackSupportedKlineTexts],
          defaultText: fallbackDefaultKlineText,
        };
        supportedKlineTextsCache = fallback;
        return fallback;
      })
      .finally(() => {
        supportedKlineTextsPromise = null;
      });
  }
  return supportedKlineTextsPromise;
}

export async function createBacktest(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("backtestCreate", content));
}

export async function fetchLiveSelectionList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveSelectionList", content));
}

export async function fetchLiveSelectionDetail(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveSelectionDetail", content));
}

export async function fetchLiveStrategyList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyList", content));
}

export async function fetchLiveSignalList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveSignalList", content));
}

export async function fetchLiveOrderList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveOrderList", content));
}

export async function fetchLiveTradeList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveTradeList", content));
}

export async function fetchLivePositionSnapshotList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("livePositionSnapshotList", content));
}

export async function fetchLiveBalanceSnapshotList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveBalanceSnapshotList", content));
}

export async function fillLiveStrategyGaps(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyGapFill", content));
}

export async function exportLiveStrategyBackup(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyBackupExport", content));
}

export async function restoreLiveStrategyBackup(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyBackupRestore", content));
}

export async function fetchDeepSeekSettings(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemDeepSeekSettingsQuery", content));
}

export async function saveDeepSeekSettings(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemDeepSeekSettingsSave", content));
}

export async function fetchTelegramSettings(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemTelegramSettingsQuery", content));
}

export async function saveTelegramSettings(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemTelegramSettingsSave", content));
}

export async function sendTelegramTestMessage(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemTelegramTestSend", content));
}

export async function onlineLiveStrategy(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyOnline", content));
}

export async function offlineLiveStrategy(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyOffline", content));
}

export async function fetchLiveStrategyOfflineStatus(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyOfflineStatus", content));
}

export async function batchDeleteOfflineLiveStrategies(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("liveStrategyBatchDelete", content));
}

export async function fetchReviewYesterday(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("reviewYesterday", content));
}

export async function fetchReviewRuntime(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("reviewRuntime", content));
}

export async function fetchQuantDailyReviewList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("quantDailyReviewList", content));
}

export async function fetchQuantIdList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("quantIdList", content));
}

export async function fetchSystemOverview(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemOverview", content));
}

export async function fetchSystemErrorList(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemErrorList", content));
}

export async function fetchSystemErrorDetail(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemErrorDetail", content));
}

export async function fetchSystemErrorFile(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemErrorFile", content));
}

export async function fetchSystemServerMonitorSnapshot(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemServerMonitorSnapshot", content));
}

export async function fetchSystemServerMonitorHistory(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemServerMonitorHistory", content));
}

export async function fetchSystemProcessMonitorSnapshot(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemProcessMonitorSnapshot", content));
}

export async function fetchSystemProcessMonitorHistory(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("systemProcessMonitorHistory", content));
}

export async function fetchServerMonitorSnapshot() {
  return unwrap<any>(
    await postGateway<Record<string, never>, any>({
      serverName: "gateway",
      method: "getServerMonitorSnapshot",
      content: {},
    }),
  );
}

export async function fetchQuantDailyReviewQuantIds(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("quantDailyReviewQuantIds", content));
}

export async function fetchQuantDailyReview(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("quantDailyReviewQuery", content));
}

export async function generateQuantDailyReview(content: Record<string, unknown>) {
  return unwrap<any>(await postWorkbench("quantDailyReviewGenerate", content));
}

export async function fetchSubscribedSymbols(text?: string, limit = 200): Promise<string[]> {
  const supported = await fetchSupportedKlineTexts();
  const resolvedText = text && text.trim() ? text.trim() : supported.defaultText;
  const cacheKey = `${resolvedText}::${limit}`;
  const cached = subscribedSymbolsCache.get(cacheKey);
  if (cached) {
    return [...cached];
  }
  const pending = subscribedSymbolsPromiseCache.get(cacheKey);
  if (pending) {
    return pending.then((items) => [...items]);
  }
  const request = fetchLiveSelectionList({ text: resolvedText, limit })
    .then((data) => {
      const items = Array.isArray(data?.items) ? data.items : [];
      const selectionSymbols = items
        .map((item: any) => String(item?.symbol ?? "").trim().toUpperCase())
        .filter(Boolean);
      const unique = Array.from(new Set<string>(selectionSymbols));
      subscribedSymbolsCache.set(cacheKey, unique);
      return unique;
    })
    .finally(() => {
      subscribedSymbolsPromiseCache.delete(cacheKey);
    });
  subscribedSymbolsPromiseCache.set(cacheKey, request);
  return request.then((items) => [...items]);
}
