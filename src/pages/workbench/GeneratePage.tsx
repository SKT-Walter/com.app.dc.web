import { useEffect, useMemo, useRef, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { hasActionPermission } from "../../lib/permission";
import { useDocumentVisible } from "../../lib/useDocumentVisible";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  analyzeExternalStrategyQuality,
  createGeneration,
  fetchExternalStrategyQualityDetail,
  fetchExternalStrategyQualityList,
  fetchExternalStrategyQualityPrompt,
  fetchExternalStrategyQualityResponse,
  fetchGenerationDetail,
  fetchGenerationList,
  fetchGenerationPrompt,
  fetchGenerationResponse,
  fetchSubscribedSymbols,
  fetchSupportedKlineTexts,
  submitExternalStrategyQuality,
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

type QualityRow = {
  id: string;
  createTime: string;
  updateTime: string;
  sourceType: string;
  originalTitle: string;
  normalizedTitle: string;
  strategyTitle: string;
  strategyDescription: string;
  scene: string;
  recommendedText: string;
  recommendedSymbol: string;
  qualityScore: string;
  riskLevel: string;
  prefilterScore: string;
  prefilterReason: string;
  dedupeStatus: string;
  dedupeReason: string;
  llmCallLogId: string;
  totalTokens: string;
  duration: string;
  status: string;
  submitStatus: string;
  canonicalUrl: string;
  content: string;
  contentPreview: string;
};

type PaginationState = {
  page: number;
  pageSize: number;
  total: number;
};

const today = new Date().toISOString().slice(0, 10);
const fallbackSupportedTexts = ["1m", "5m", "15m", "30m", "1h", "1d"];
const defaultBacktestDaysByText: Record<string, number> = {
  "1m": 365,
  "5m": 730,
  "15m": 730,
  "30m": 730,
  "1h": 730,
  "1d": 730,
};
const fallbackDefaultText = "15m";
const GENERATION_POLL_INTERVAL_MS = 15000;
const QUALITY_POLL_INTERVAL_MS = 20000;
const defaultDescription =
  "EMA20 大于 EMA60 时只做多，价格回踩 EMA20 后重新收阳再开多；EMA20 小于 EMA60 时只做空。";

function daysAgo(days: number) {
  const value = new Date();
  value.setDate(value.getDate() - days);
  return value.toISOString().slice(0, 10);
}

function normalizeTextValue(value?: string) {
  return String(value ?? "").trim().toLowerCase();
}

function resolveDefaultDays(text?: string) {
  const normalized = normalizeTextValue(text);
  return defaultBacktestDaysByText[normalized] ?? 730;
}

function shiftDate(dateText: string, days: number) {
  const value = new Date(`${dateText}T00:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function suggestDefaultBeginDate(text: string, endDate: string) {
  return shiftDate(endDate, -(resolveDefaultDays(text) - 1));
}

function statusClass(status: string) {
  const upper = String(status ?? "").toUpperCase();
  if (upper.includes("FAIL") || upper.includes("REJECT")) return "red";
  if (upper.includes("RUN")) return "blue";
  if (upper.includes("PEND") || upper.includes("QUEUE") || upper.includes("READY")) return "orange";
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

function normalizePrefilterReason(value: string) {
  const valueText = String(value ?? "").trim();
  if (!valueText) return "";
  return valueText
    .replaceAll("??>=150", "\u6b63\u6587>=150")
    .replaceAll("??>=300", "\u6b63\u6587>=300")
    .replaceAll("?????:", "\u547d\u4e2d\u4f4e\u8d28\u5173\u952e\u8bcd:")
    .replaceAll("GitHub??", "\u6765\u6e90GitHub")
    .replaceAll("TradingView??", "\u6765\u6e90TradingView")
    .replaceAll("????/??", "\u5305\u542b\u5f00\u4ed3/\u5165\u573a")
    .replaceAll("\u6807\u9898\u8fc7\u77ed", "\u6807\u9898\u8fc7\u77ed")
    .replaceAll("\u6b63\u6587\u8fc7\u77ed", "\u6b63\u6587\u8fc7\u77ed")
    .replaceAll("\u5305\u542b\u98ce\u63a7", "\u5305\u542b\u98ce\u63a7")
    .replaceAll("\u5305\u542b\u6307\u6807", "\u5305\u542b\u6307\u6807")
    .replaceAll("\u5305\u542b\u9891\u7387", "\u5305\u542b\u9891\u7387")
    .replaceAll("\u5305\u542b\u54c1\u79cd", "\u5305\u542b\u54c1\u79cd");
}

function normalizeDedupeReason(value: string, dedupeStatus: string) {
  const valueText = String(value ?? "").trim();
  if (!valueText || valueText === "???" || valueText === "??" || valueText === "unique") {
    return dedupeStatus === "DEDUPED" ? "\u4e0e\u4e3b\u8bb0\u5f55\u91cd\u590d\uff0c\u5df2\u6298\u53e0" : "\u4e3b\u8bb0\u5f55";
  }
  if (valueText === "pending") return "\u4e3b\u8bb0\u5f55";
  if (valueText === "same fingerprint/url/title cluster") return "\u4e0e\u4e3b\u8bb0\u5f55\u91cd\u590d\uff0c\u5df2\u6298\u53e0";
  return valueText
    .replaceAll("???", "\u4e3b\u8bb0\u5f55")
    .replaceAll("\u4f18\u8d28\u7b56\u7565\u63cf\u8ff0????", "\u4e0e\u4e3b\u8bb0\u5f55\u91cd\u590d\uff0c\u5df2\u6298\u53e0");
}

function normalizeQualityRow(item: any): QualityRow {
  const contentText = String(item.content ?? item.contentPreview ?? "");
  const strategyLogic = String(item.strategyDescription ?? item.originalTitle ?? item.normalizedTitle ?? "");
  return {
    id: String(item.id ?? ""),
    createTime: String(item.createTime ?? item.updateTime ?? ""),
    updateTime: String(item.updateTime ?? item.createTime ?? ""),
    sourceType: String(item.sourceType ?? "-"),
    originalTitle: String(item.originalTitle ?? ""),
    normalizedTitle: String(item.normalizedTitle ?? ""),
    strategyTitle: strategyLogic,
    strategyDescription: contentText,
    scene: String(item.scene ?? ""),
    recommendedText: String(item.recommendedText ?? ""),
    recommendedSymbol: String(item.recommendedSymbol ?? ""),
    qualityScore: item.qualityScore == null || item.qualityScore === "" ? "-" : String(item.qualityScore),
    riskLevel: String(item.riskLevel ?? "-"),
    prefilterScore: item.prefilterScore == null || item.prefilterScore === "" ? "-" : String(item.prefilterScore),
    prefilterReason: normalizePrefilterReason(String(item.prefilterReason ?? "")),
    dedupeStatus: String(item.dedupeStatus ?? ""),
    dedupeReason: normalizeDedupeReason(String(item.dedupeReason ?? ""), String(item.dedupeStatus ?? "")),
    llmCallLogId: String(item.llmCallLogId ?? ""),
    totalTokens: item.totalTokens == null || item.totalTokens === "" ? "-" : String(item.totalTokens),
    duration: formatDuration(item.durationMs),
    status: String(item.status ?? ""),
    submitStatus: String(item.submitStatus ?? ""),
    canonicalUrl: String(item.canonicalUrl ?? ""),
    content: contentText,
    contentPreview: contentText,
  };
}

function canAnalyzeQualityRow(row: QualityRow) {
  return (row.status === "PREFILTER_READY" || row.status === "ANALYZE_FAILED") && row.dedupeStatus !== "DEDUPED";
}

function canSubmitQualityRow(row: QualityRow) {
  return row.status === "ANALYZED" && row.submitStatus === "PENDING_REVIEW";
}

function mergeQualityRowsPreserveOrder(current: QualityRow[], next: QualityRow[]) {
  if (current.length === 0) return next;
  const nextIds = new Set(next.map((row) => row.id));
  const sameIds = current.length === next.length && current.every((row) => nextIds.has(row.id));
  if (!sameIds) return next;
  const nextById = new Map(next.map((row) => [row.id, row] as const));
  return current.map((row) => nextById.get(row.id) ?? row);
}

function mergeQualityRow(current: QualityRow, next: QualityRow) {
  const prefer = (value: string, fallback: string) => {
    const text = String(value ?? "");
    return text && text !== "-" ? text : fallback;
  };
  return {
    ...current,
    ...next,
    id: prefer(next.id, current.id),
    createTime: prefer(next.createTime, current.createTime),
    updateTime: prefer(next.updateTime, current.updateTime),
    sourceType: prefer(next.sourceType, current.sourceType),
    originalTitle: prefer(next.originalTitle, current.originalTitle),
    normalizedTitle: prefer(next.normalizedTitle, current.normalizedTitle),
    strategyTitle: prefer(next.strategyTitle, current.strategyTitle),
    strategyDescription: prefer(next.strategyDescription, current.strategyDescription),
    scene: prefer(next.scene, current.scene),
    recommendedText: prefer(next.recommendedText, current.recommendedText),
    recommendedSymbol: prefer(next.recommendedSymbol, current.recommendedSymbol),
    qualityScore: prefer(next.qualityScore, current.qualityScore),
    riskLevel: prefer(next.riskLevel, current.riskLevel),
    prefilterScore: prefer(next.prefilterScore, current.prefilterScore),
    prefilterReason: prefer(next.prefilterReason, current.prefilterReason),
    dedupeStatus: prefer(next.dedupeStatus, current.dedupeStatus),
    dedupeReason: prefer(next.dedupeReason, current.dedupeReason),
    llmCallLogId: prefer(next.llmCallLogId, current.llmCallLogId),
    totalTokens: prefer(next.totalTokens, current.totalTokens),
    duration: prefer(next.duration, current.duration),
    status: prefer(next.status, current.status),
    submitStatus: prefer(next.submitStatus, current.submitStatus),
    canonicalUrl: prefer(next.canonicalUrl, current.canonicalUrl),
    content: prefer(next.content, current.content),
    contentPreview: prefer(next.contentPreview, current.contentPreview),
  };
}

function firstNonBlank(...values: unknown[]) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function formatGenerationDetail(data: any) {
  const task = data?.task ?? {};
  const payload = data?.payload ?? {};
  const beginDate = firstNonBlank(
    payload?.beginDate,
    payload?.backtestParam?.beginDate,
    payload?.payload?.beginDate,
    payload?.requestPayload?.beginDate,
    task?.beginDate,
  );
  const endDate = firstNonBlank(
    payload?.endDate,
    payload?.backtestParam?.endDate,
    payload?.payload?.endDate,
    payload?.requestPayload?.endDate,
    task?.endDate,
  );
  const text = firstNonBlank(data?.text, payload?.text, task?.text);
  const symbol = firstNonBlank(data?.symbol, payload?.symbol, payload?.symbols, task?.symbol);
  const firstStep = firstNonBlank(
    payload?.firstStep,
    payload?.backtestParam?.firstStep,
    payload?.payload?.firstStep,
    payload?.requestPayload?.firstStep,
    task?.firstStep,
  );
  const step = firstNonBlank(
    payload?.step,
    payload?.backtestParam?.step,
    payload?.payload?.step,
    payload?.requestPayload?.step,
    task?.step,
  );
  const underTriggerProfitPrice = firstNonBlank(
    payload?.underTriggerProfitPrice,
    payload?.backtestParam?.underTriggerProfitPrice,
    payload?.payload?.underTriggerProfitPrice,
    payload?.requestPayload?.underTriggerProfitPrice,
    task?.underTriggerProfitPrice,
  );
  const underTakerProfitPrice = firstNonBlank(
    payload?.underTakerProfitPrice,
    payload?.backtestParam?.underTakerProfitPrice,
    payload?.payload?.underTakerProfitPrice,
    payload?.requestPayload?.underTakerProfitPrice,
    task?.underTakerProfitPrice,
  );
  const summaryLines = [
    `任务ID: ${firstNonBlank(task?.id, data?.taskId) || "-"}`,
    `策略名称: ${firstNonBlank(task?.strategyName, data?.strategyName) || "-"}`,
    `频率: ${text || "-"}`,
    `品种: ${symbol || "-"}`,
    `开始日期: ${beginDate || "-"}`,
    `结束日期: ${endDate || "-"}`,
    `移动止盈触发价: ${firstStep || "-"}`,
    `移动止盈步长: ${step || "-"}`,
    `兜底止盈触发价: ${underTriggerProfitPrice || "-"}`,
    `兜底止盈价: ${underTakerProfitPrice || "-"}`,
    "",
    "原始详情 JSON",
    JSON.stringify(data, null, 2),
  ];
  return summaryLines.join("\n");
}

function resolveAnalyzeBlockReason(row: QualityRow) {
  if (row.status === "PREFILTER_REJECTED") {
    return "这条预筛结果已被拒绝，不会进入大模型分析。";
  }
  if (row.dedupeStatus === "DEDUPED" || row.status === "DEDUPED") {
    return "这条内容已被折叠为重复记录，请使用主记录发起分析。";
  }
  if (row.status === "ANALYZED") {
    return "这条策略已经完成过大模型分析了。";
  }
  if (row.status !== "PREFILTER_READY") {
    if (row.status === "ANALYZE_FAILED") {
      return "";
    }
    return `当前状态为 ${row.status || "-"}，暂时不能调用大模型。`;
  }
  return "";
}

function resolveSubmitBlockReason(row: QualityRow) {
  if (row.status !== "ANALYZED") {
    return "这条策略还没有完成大模型分析，暂时不能执行“策略生成并回测”。";
  }
  if (row.submitStatus !== "PENDING_REVIEW") {
    return row.submitStatus
      ? `当前提交状态为 ${row.submitStatus}，暂时不能再次提交。`
      : "当前提交状态不可用，暂时不能执行“策略生成并回测”。";
  }
  return "";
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
      <div className="pagination-summary">{`\u5171 ${pagination.total} \u6761\uff0c\u7b2c ${pagination.page} / ${totalPages} \u9875`}</div>
      <div className="pagination-actions">
        <button className="btn light" onClick={onPrev} disabled={pagination.page <= 1}>
          {"\u4e0a\u4e00\u9875"}
        </button>
        <button className="btn light" onClick={onNext} disabled={pagination.page >= totalPages}>
          {"\u4e0b\u4e00\u9875"}
        </button>
      </div>
    </div>
  );
}

export function WorkbenchGeneratePage() {
  const documentVisible = useDocumentVisible();
  const canCreateGeneration = hasActionPermission("generate.create");
  const canBatchGenerate = hasActionPermission("generate.batchCreate");
  const generationColumns = useResizableColumns([168, 176, 108, 120, 180, 300, 96, 88, 120, 96, 108, 88, 176, 136], 88);
  const qualityColumns = useResizableColumns([168, 108, 220, 280, 240, 320, 96, 96, 120, 92, 92, 92, 220, 120, 140, 168], 88);
  const [activeTab, setActiveTab] = useState<"generation" | "quality">("generation");
  const [rows, setRows] = useState<GenerationRow[]>([]);
  const [taskSummary, setTaskSummary] = useState({ total: 0, success: 0, failed: 0, running: 0 });
  const [qualityRows, setQualityRows] = useState<QualityRow[]>([]);
  const [queryStartDate, setQueryStartDate] = useState(today);
  const [queryEndDate, setQueryEndDate] = useState(today);
  const [queryRange, setQueryRange] = useState({ start: today, end: today });
  const [qualityStartDate, setQualityStartDate] = useState(daysAgo(30));
  const [qualityEndDate, setQualityEndDate] = useState(today);
  const [qualitySourceType, setQualitySourceType] = useState("");
  const [qualityRange, setQualityRange] = useState({ start: daysAgo(30), end: today });
  const [pagination, setPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [qualityPagination, setQualityPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });
  const [symbols, setSymbols] = useState<string[]>([]);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [scene, setScene] = useState("");
  const [text, setText] = useState("15m");
  const [supportedTexts, setSupportedTexts] = useState<string[]>(fallbackSupportedTexts);
  const [defaultText, setDefaultText] = useState("15m");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [qualityBusyId, setQualityBusyId] = useState("");
  const [qualityBusyAction, setQualityBusyAction] = useState<"" | "analyze" | "submit">("");
  const [batchAnalyzeQueue, setBatchAnalyzeQueue] = useState<string[]>([]);
  const [initialMetaLoaded, setInitialMetaLoaded] = useState(false);
  const [initialRowsLoaded, setInitialRowsLoaded] = useState(false);
  const generationLoadNoticeRef = useRef(false);
  const qualityLoadNoticeRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const kline = await fetchSupportedKlineTexts();
      if (cancelled) return;
      setSupportedTexts(kline.supportedTexts);
      setDefaultText(kline.defaultText);
      setText((current) => (kline.supportedTexts.includes(current) ? current : kline.defaultText));
      const items = await fetchSubscribedSymbols(kline.defaultText, 200);
      if (cancelled) return;
      setSymbols(items);
      setSymbol((current) => current || items[0] || "");
    })()
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setInitialMetaLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadRows = () => {
      const shouldNotify = generationLoadNoticeRef.current;
      generationLoadNoticeRef.current = false;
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
          setTaskSummary({
            total: Number(data?.summary?.total ?? data?.total ?? items.length),
            success: Number(data?.summary?.success ?? 0),
            failed: Number(data?.summary?.failed ?? 0),
            running: Number(data?.summary?.running ?? 0),
          });
        })
        .catch((error: any) => {
          if (!cancelled && shouldNotify) {
            openNotice("提示", `生成任务列表获取失败：${error?.message || "unknown error"}`);
          }
        })
        .finally(() => {
          if (!cancelled) setInitialRowsLoaded(true);
        });
    };
    loadRows();
    const isTodayQuery = queryRange.start === today && queryRange.end === today;
    const timer = isTodayQuery && documentVisible ? window.setInterval(loadRows, GENERATION_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [documentVisible, pagination.page, pagination.pageSize, queryRange]);

  useEffect(() => {
    if (activeTab !== "quality") {
      return;
    }
    let cancelled = false;
    const loadRows = () => {
      const shouldNotify = qualityLoadNoticeRef.current;
      qualityLoadNoticeRef.current = false;
      fetchExternalStrategyQualityList({
        dateFrom: qualityRange.start,
        dateTo: qualityRange.end,
        sourceType: qualitySourceType,
        page: qualityPagination.page,
        pageSize: qualityPagination.pageSize,
        onlyHighScore: false,
      })
        .then((data) => {
          if (cancelled) return;
          const items = Array.isArray(data?.items) ? data.items : [];
          setQualityRows((current) => mergeQualityRowsPreserveOrder(current, items.map(normalizeQualityRow)));
          setQualityPagination((current) => ({
            ...current,
            total: Number(data?.total ?? items.length),
            page: Number(data?.page ?? current.page),
            pageSize: Number(data?.pageSize ?? current.pageSize),
          }));
        })
        .catch((error: any) => {
          if (!cancelled && shouldNotify) {
            openNotice("提示", `优质策略列表获取失败：${error?.message || "unknown error"}`);
          }
        });
    };
    loadRows();
    const timer = documentVisible ? window.setInterval(loadRows, QUALITY_POLL_INTERVAL_MS) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [activeTab, documentVisible, qualityPagination.page, qualityPagination.pageSize, qualityRange, qualitySourceType]);

  useEffect(() => {
    if (activeTab !== "quality" || qualityBusyId || batchAnalyzeQueue.length <= 0) {
      return;
    }
    const nextId = batchAnalyzeQueue[0];
    void (async () => {
      try {
        await handleAnalyze(nextId, true);
      } finally {
        setBatchAnalyzeQueue((current) => (current[0] === nextId ? current.slice(1) : current.filter((item) => item !== nextId)));
      }
    })();
  }, [activeTab, batchAnalyzeQueue, qualityBusyId]);

  const metrics = useMemo(() => {
    return [
      { label: "今日生成任务", value: String(taskSummary.total) },
      { label: "生成成功", value: String(taskSummary.success) },
      { label: "生成失败", value: String(taskSummary.failed) },
      { label: "处理中", value: String(taskSummary.running) },
    ];
  }, [taskSummary]);

  function openNotice(title: string, content: string) {
    setNoticeTitle(title);
    setNoticeContent(content);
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
        return formatGenerationDetail(data);
      },
      "任务详情获取失败",
    );
  }

  async function openQualityDetail(id: string) {
    return openModalAndLoad(
      `原始策略 - ${id}`,
      async () => {
        const data = await fetchExternalStrategyQualityDetail({ id });
        return JSON.stringify(data?.item ?? data, null, 2);
      },
      "原始策略详情获取失败",
    );
  }

  async function openQualityPrompt(id: string) {
    return openModalAndLoad(
      `大模型请求 - ${id}`,
      async () => {
        const data = await fetchExternalStrategyQualityPrompt({ id });
        return String(data?.promptText ?? "暂无大模型请求内容");
      },
      "大模型请求获取失败",
    );
  }

  async function openQualityResponse(id: string) {
    return openModalAndLoad(
      `大模型响应 - ${id}`,
      async () => {
        const data = await fetchExternalStrategyQualityResponse({ id });
        return String(data?.responseText ?? "暂无大模型响应内容");
      },
      "大模型响应获取失败",
    );
  }

  async function handleCreate() {
    if (!symbol) {
      openNotice("提示", "当前没有可用的交易品种。");
      return;
    }
    if (!description.trim()) {
      openNotice("提示", "策略逻辑描述不能为空。");
      return;
    }
    try {
      const backtestEndDate = today;
      const backtestText = text || defaultText || fallbackDefaultText;
      const backtestBeginDate = suggestDefaultBeginDate(backtestText, backtestEndDate);
      await createGeneration({
        sourceType: "MANUAL",
        scene,
        description: description.trim(),
        strategyName: strategyName.trim(),
        provider: "deepseek",
        generationEngine: "full_java",
        payload: {
          symbols: symbol,
          text: backtestText,
          beginDate: backtestBeginDate,
          endDate: backtestEndDate,
        },
      });
      openNotice("成功", "策略生成并回测任务已提交。");
    } catch (error: any) {
      openNotice("失败", `策略生成并回测提交失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleAnalyze(id: string, silent = false) {
    setQualityBusyId(id);
    setQualityBusyAction("analyze");
    try {
      const data = await analyzeExternalStrategyQuality({ id });
      const normalized = normalizeQualityRow(data);
      setQualityRows((current) =>
        current.map((row) => (row.id === id ? mergeQualityRow(row, normalized) : row)),
      );
      if (!silent) {
        openNotice("成功", "优质策略大模型分析已完成。");
      }
    } catch (error: any) {
      if (!silent) {
        openNotice("失败", `调用大模型分析失败：${error?.message || "unknown error"}`);
      }
    } finally {
      setQualityBusyId("");
      setQualityBusyAction("");
    }
  }

  function handleBatchAnalyze() {
    if (qualityBusyId || batchAnalyzeQueue.length > 0) {
      openNotice("提示", "当前正在批量调用大模型分析，请等待当前队列完成。");
      return;
    }
    const pendingIds = qualityRows.filter(canAnalyzeQualityRow).map((row) => row.id);
    if (pendingIds.length <= 0) {
      openNotice("提示", "当前列表中没有需要调用大模型分析的策略。");
      return;
    }
    setBatchAnalyzeQueue(pendingIds);
    openNotice("提示", `已开始批量调用大模型分析，共 ${pendingIds.length} 条。`);
  }

  async function handleSubmitQuality(id: string) {
    setQualityBusyId(id);
    setQualityBusyAction("submit");
    try {
      const data = await submitExternalStrategyQuality({ id });
      const normalized = normalizeQualityRow(data);
      setQualityRows((current) =>
        current.map((row) => (row.id === id ? mergeQualityRow(row, normalized) : row)),
      );
      openNotice("成功", "优质策略已提交到策略生成与回测链路。");
    } catch (error: any) {
      openNotice("失败", `策略生成并回测失败：${error?.message || "unknown error"}`);
    } finally {
      setQualityBusyId("");
      setQualityBusyAction("");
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

  function renderGenerationRows(rows: GenerationRow[], emptyText: string) {
    const headers = [
      "提交时间",
      "任务 ID",
      "状态",
      "操作",
      "策略名称",
      "策略描述",
      "场景",
      "频率",
      "品种",
      "模型",
      "大模型耗时",
      "Token",
      "回测任务",
      "大模型请求 / 响应",
    ];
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
            {rows.length > 0 ? (
              rows.map((row) => (
                <tr key={row.taskId}>
                  <td>{row.submitTime || "-"}</td>
                  <td>{row.taskId}</td>
                  <td>
                    <span className={`tag ${statusClass(row.status)}`}>{row.status || "-"}</span>
                  </td>
                  <td>
                    <button className="btn primary sm" onClick={() => openDetail(row.taskId)}>{"查看详情"}</button>
                  </td>
                  <td title={row.strategyDescription || row.strategyName}>{row.strategyName}</td>
                  <td title={row.strategyDescription || "-"}>{row.strategyDescription || "-"}</td>
                  <td>{humanScene(row.scene)}</td>
                  <td>{row.text}</td>
                  <td>{row.symbol}</td>
                  <td>
                    <span className={`tag ${statusClass(row.status)}`}>{row.provider || "-"}</span>
                  </td>
                  <td>{row.duration}</td>
                  <td>{row.tokens}</td>
                  <td>{row.backtestTaskId}</td>
                  <td>
                      <div className="table-actions-wrap table-actions-nowrap">
                        <button className="btn light sm" onClick={() => openPrompt(row.taskId)}>{"查看请求"}</button>
                        <button className="btn light sm" onClick={() => openResponse(row.taskId)}>{"查看响应"}</button>
                      </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={14}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  function renderQualityRows(rows: QualityRow[], emptyText: string) {
    const headers = [
      "创建时间",
      "分析时间",
      "来源",
      "状态",
      "操作",
      "策略标题",
      "策略描述",
      "场景",
      "推荐频率",
      "推荐品种",
      "质量评分",
      "预筛分",
      "风险",
      "预筛/去重结论",
      "原始策略",
      "大模型请求 / 响应",
    ];
    return (
      <div className="table">
        <table className="resizable-table">
          <colgroup>
            {Array.from({ length: headers.length }).map((_, index) => (
              <col key={index} style={qualityColumns.colStyle(index)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {headers.map((title, index) => (
                <th key={title}>
                  <div className="th-content">
                    <span>{title}</span>
                    {index < headers.length - 1 ? (
                      <span className="col-resize-handle" onMouseDown={(event) => qualityColumns.startResize(index, event)} />
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? (
              rows.map((row) => {
                const canAnalyze = canAnalyzeQualityRow(row);
                const canSubmit = canSubmitQualityRow(row);
                const isBusyRow = qualityBusyId === row.id;
                const statusText =
                  row.status === "ANALYZED"
                    ? `${row.status}${row.submitStatus ? ` / ${row.submitStatus}` : ""}`
                    : row.status;
                const displayStatus = isBusyRow
                  ? `${statusText || "-"} / ${qualityBusyAction === "submit" ? "提交中" : "分析中"}`
                  : statusText;
                return (
                  <tr key={row.id}>
                    <td>{row.createTime || "-"}</td>
                    <td>{row.updateTime || "-"}</td>
                    <td>{row.sourceType || "-"}</td>
                    <td>
                      <span className={`tag ${statusClass(row.status === "ANALYZED" ? row.submitStatus || row.status : row.status)}`}>
                        {displayStatus}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions-wrap">
                        <button
                          className="btn primary sm"
                          onClick={() => {
                            if (qualityBusyId === row.id) return;
                            const reason = resolveAnalyzeBlockReason(row);
                            if (reason) {
                              openNotice("提示", reason);
                              return;
                            }
                            void handleAnalyze(row.id);
                          }}
                          disabled={Boolean(qualityBusyId) || batchAnalyzeQueue.length > 0}
                          title={canAnalyze ? "调用大模型分析这条优质策略" : resolveAnalyzeBlockReason(row) || "当前不可调用大模型"}
                        >
                          {isBusyRow && qualityBusyAction === "analyze" ? "分析中..." : "调用大模型"}
                        </button>
                        <button
                          className="btn success sm"
                          onClick={() => {
                            if (qualityBusyId === row.id) return;
                            const reason = resolveSubmitBlockReason(row);
                            if (reason) {
                              openNotice("提示", reason);
                              return;
                            }
                            void handleSubmitQuality(row.id);
                          }}
                          disabled={Boolean(qualityBusyId) || batchAnalyzeQueue.length > 0}
                          title={canSubmit ? "把这条优质策略提交到策略生成与回测链路" : resolveSubmitBlockReason(row) || "当前不可策略生成并回测"}
                        >
                          {isBusyRow && qualityBusyAction === "submit" ? "提交中..." : "策略生成并回测"}
                        </button>
                      </div>
                    </td>
                    <td title={row.strategyTitle || row.originalTitle || row.normalizedTitle || "-"}>{row.strategyTitle || row.originalTitle || row.normalizedTitle || "-"}</td>
                    <td title={row.content || row.strategyDescription || "-"}>{row.strategyDescription || row.content || "-"}</td>
                    <td>{humanScene(row.scene)}</td>
                    <td>{row.recommendedText || "-"}</td>
                    <td>{row.recommendedSymbol || "-"}</td>
                    <td>{row.qualityScore}</td>
                    <td>{row.prefilterScore}</td>
                    <td>{row.riskLevel || "-"}</td>
                    <td title={`${row.prefilterReason || "-"} / ${row.dedupeReason || "-"}`}>
                      {row.prefilterReason || "-"} / {row.dedupeStatus === "DEDUPED" ? "已折叠" : "主记录"}
                    </td>
                    <td>
                      <button className="btn light sm" onClick={() => openQualityDetail(row.id)}>{"原始策略"}</button>
                    </td>
                    <td>
                      <div className="table-actions-wrap table-actions-nowrap">
                        <button className="btn light sm" onClick={() => openQualityPrompt(row.id)} disabled={!row.llmCallLogId && !row.status.includes("ANALYZ")}>{"查看请求"}</button>
                        <button className="btn light sm" onClick={() => openQualityResponse(row.id)} disabled={!row.llmCallLogId && !row.status.includes("ANALYZ")}>{"查看响应"}</button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={headers.length} className="empty">{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="section active">
      <PageLoadingOverlay visible={!initialMetaLoaded && !initialRowsLoaded && rows.length === 0} text="正在加载策略生成数据..." />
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
              {supportedTexts.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>交易品种</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} disabled={symbols.length <= 0}>
              {symbols.length > 0 ? (
                symbols.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))
              ) : (
                <option value="">暂无可用品种</option>
              )}
            </select>
          </div>
          <div className="field wide">
            <label>策略逻辑描述</label>
            <textarea
              value={description}
              placeholder={defaultDescription}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <div className="actions">
          <button className="btn success" onClick={handleCreate} disabled={!canCreateGeneration}>
            策略生成并回测
          </button>
          <button
            className="btn light"
            onClick={() => {
              setStrategyName("");
              setDescription("");
              setText(defaultText);
            }}
          >
            清空
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button className={`tab ${activeTab === "generation" ? "active" : ""}`} type="button" onClick={() => setActiveTab("generation")}>
            生成任务记录
          </button>
          <button className={`tab ${activeTab === "quality" ? "active" : ""}`} type="button" onClick={() => setActiveTab("quality")}>
            自动采集的策略
          </button>
        </div>

        {activeTab === "generation" ? (
          <>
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
                <button
                  className="btn primary"
                  onClick={() => {
                    generationLoadNoticeRef.current = true;
                    setPagination((current) => ({ ...current, page: 1 }));
                    setQueryRange({ start: queryStartDate, end: queryEndDate });
                  }}
                >
                  查询
                </button>
              </div>
            </div>
            {renderGenerationRows(rows, "所选日期范围内暂无生成任务")}
            <PaginationBar
              pagination={pagination}
              onPrev={() => {
                generationLoadNoticeRef.current = true;
                setPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
              }}
              onNext={() =>
                {
                  generationLoadNoticeRef.current = true;
                  setPagination((current) => {
                    const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                    return { ...current, page: Math.min(totalPages, current.page + 1) };
                  });
                }
              }
            />
          </>
        ) : (
          <>
            <div className="form compact-form">
              <div className="field">
                <label>开始日期</label>
                <input type="date" value={qualityStartDate} onChange={(e) => setQualityStartDate(e.target.value)} />
              </div>
              <div className="field">
                <label>结束日期</label>
                <input type="date" value={qualityEndDate} onChange={(e) => setQualityEndDate(e.target.value)} />
              </div>
              <div className="field">
                <label>来源</label>
                <select value={qualitySourceType} onChange={(e) => setQualitySourceType(e.target.value)}>
                  <option value="">全部来源</option>
                  <option value="GITHUB">GITHUB</option>
                  <option value="TRADINGVIEW">TRADINGVIEW</option>
                  <option value="FMZ">FMZ</option>
                </select>
              </div>
              <div className="field field-actions">
                <button
                  className="btn primary"
                  onClick={() => {
                    qualityLoadNoticeRef.current = true;
                    setQualityPagination((current) => ({ ...current, page: 1 }));
                    setQualityRange({ start: qualityStartDate, end: qualityEndDate });
                  }}
                >
                  查询
                </button>
                <button className="btn success" onClick={handleBatchAnalyze} disabled={!canBatchGenerate || Boolean(qualityBusyId) || batchAnalyzeQueue.length > 0}>
                  {batchAnalyzeQueue.length > 0 ? `批量分析中 (${batchAnalyzeQueue.length})` : "批量调用大模型分析"}
                </button>
              </div>
            </div>
            {renderQualityRows(qualityRows, "所选日期范围内暂无预筛后的优质策略候选")}
            <PaginationBar
              pagination={qualityPagination}
              onPrev={() => {
                qualityLoadNoticeRef.current = true;
                setQualityPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
              }}
              onNext={() =>
                {
                  qualityLoadNoticeRef.current = true;
                  setQualityPagination((current) => {
                    const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                    return { ...current, page: Math.min(totalPages, current.page + 1) };
                  });
                }
              }
            />
          </>
        )}
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="xlarge" onClose={closeDetailModal}>
        {detailLoading ? (
          <div className="reason">内容加载中...</div>
        ) : (
          <pre className="reason" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>
            {detailContent}
          </pre>
        )}
      </WorkbenchModal>

      <WorkbenchModal open={Boolean(noticeTitle)} title={noticeTitle} width="medium" onClose={closeNoticeModal}>
        <div className="reason" style={{ marginTop: 0 }}>
          {noticeContent}
        </div>
      </WorkbenchModal>
    </section>
  );
}
