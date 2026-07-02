import { useEffect, useMemo, useRef, useState } from "react";
import { PageLoadingOverlay } from "../../components/PageLoadingOverlay";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { hasActionPermission } from "../../lib/permission";
import { useDocumentVisible } from "../../lib/useDocumentVisible";
import { useResizableColumns } from "../../lib/useResizableColumns";
import {
  createBacktest,
  fetchBacktestDetail,
  fetchBacktestList,
  fetchBacktestReport,
  fetchPublishRecordList,
  fetchSubscribedSymbols,
  fetchSupportedKlineTexts,
} from "../../lib/workbenchApi";

type BacktestTaskRow = {
  time: string;
  taskId: string;
  strategyName: string;
  strategyDescription: string;
  strategyVersion: string;
  symbol: string;
  text: string;
  beginDate: string;
  endDate: string;
  elapsed: string;
  status: string;
  statusCode: string;
  publishLiveStatus: string;
  publishLiveTone: "green" | "blue" | "orange" | "light";
  publishLiveDetail: string;
  statusDetail: string;
  resultCount: string;
  runningProgress: string;
  runningProgressDetail: string;
};

type PublishRecordRow = {
  publishTime: string;
  publishId: string;
  strategyName: string;
  strategyDescription: string;
  version: string;
  eventType: string;
  scene: string;
  symbol: string;
  text: string;
  sourceTask: string;
};

type PaginationState = {
  page: number;
  pageSize: number;
  total: number;
};

type RecordTab = "task" | "publish";

function padDatePart(value: number) {
  return String(value).padStart(2, "0");
}

function formatLocalDate(value: Date) {
  return `${value.getFullYear()}-${padDatePart(value.getMonth() + 1)}-${padDatePart(value.getDate())}`;
}

function parseLocalDate(dateText: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText ?? "").trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const value = new Date(year, month - 1, day);
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 || value.getDate() !== day) {
    return null;
  }
  return value;
}

function isValidDateInput(value?: string) {
  return parseLocalDate(String(value ?? "")) !== null;
}

const browserToday = formatLocalDate(new Date());
const fallbackSupportedTexts = ["1m", "5m", "15m", "30m", "1h", "1d"];
const maxBacktestBarsByText: Record<string, number> = {
  "1m": 525600,
  "5m": 525600,
  "15m": 175200,
  "30m": 87600,
  "1h": 43800,
  "1d": 1825,
};
const defaultBacktestDaysByText: Record<string, number> = {
  "1m": 365,
  "5m": 730,
  "15m": 730,
  "30m": 730,
  "1h": 730,
  "1d": 730,
};
const barsPerDayByText: Record<string, number> = {
  "1m": 1440,
  "5m": 288,
  "15m": 96,
  "30m": 48,
  "1h": 24,
  "1d": 1,
};
const fallbackDefaultText = "15m";
const BACKTEST_POLL_INTERVAL_MS = 15000;

function normalizeTextValue(value?: string) {
  return String(value ?? "").trim().toLowerCase();
}

function resolveMaxBars(text?: string) {
  const normalized = normalizeTextValue(text);
  return maxBacktestBarsByText[normalized] ?? 175200;
}

function resolveBarsPerDay(text?: string) {
  const normalized = normalizeTextValue(text);
  return barsPerDayByText[normalized] ?? 96;
}

function resolveMaxDays(text?: string) {
  const maxBars = resolveMaxBars(text);
  const barsPerDay = resolveBarsPerDay(text);
  return Math.max(1, Math.floor((maxBars - 1) / barsPerDay) + 1);
}

function resolveDefaultDays(text?: string) {
  const normalized = normalizeTextValue(text);
  return defaultBacktestDaysByText[normalized] ?? 730;
}

function shiftDate(dateText: string, days: number) {
  const value = parseLocalDate(dateText);
  if (!value) return browserToday;
  value.setDate(value.getDate() + days);
  return formatLocalDate(value);
}

function suggestDefaultBeginDate(text: string, endDate: string) {
  return shiftDate(endDate, -(resolveDefaultDays(text) - 1));
}

function suggestMaxBeginDate(text: string, endDate: string) {
  return shiftDate(endDate, -(resolveMaxDays(text) - 1));
}

function estimateBacktestBars(text: string, beginDate: string, endDate: string) {
  const begin = parseLocalDate(beginDate)?.getTime() ?? Number.NaN;
  const end = parseLocalDate(endDate)?.getTime() ?? Number.NaN;
  if (!Number.isFinite(begin) || !Number.isFinite(end)) return 0;
  const orderedBegin = Math.min(begin, end);
  const orderedEnd = Math.max(begin, end);
  const days = Math.floor((orderedEnd - orderedBegin) / 86400000) + 1;
  return Math.max(0, days * resolveBarsPerDay(text));
}

const defaultBacktestEndDate = shiftDate(browserToday, -1);
const defaultBacktestBeginDate = suggestDefaultBeginDate(fallbackDefaultText, defaultBacktestEndDate);

function parseTime(value?: string) {
  return new Date(String(value ?? "").replace(" ", "T")).getTime() || 0;
}

function sortByTimeDesc<T extends { time?: string; publishTime?: string }>(items: T[]) {
  return [...items].sort((left, right) => parseTime(right.time || right.publishTime) - parseTime(left.time || left.publishTime));
}

function formatElapsed(value?: unknown) {
  const ms = Number(value ?? 0);
  if (!Number.isFinite(ms) || ms <= 0) return "-";
  if (ms < 60000) {
    const totalSeconds = Math.max(1, Math.round(ms / 1000));
    return `${totalSeconds}秒`;
  }
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${totalMinutes}分钟`;
  if (minutes === 0) return `${hours}小时`;
  return `${hours}小时${minutes}分钟`;
}

function parseDisplayTime(value?: string) {
  const text = String(value ?? "").trim();
  if (!text) return 0;
  const normalized = text.replace(" ", "T");
  const time = Date.parse(normalized);
  return Number.isFinite(time) ? time : 0;
}

function isFinishedStatus(code?: string) {
  const upper = String(code ?? "").toUpperCase();
  return upper.includes("SUCCESS") || upper.includes("FAIL");
}

function isRunningStatus(code?: string) {
  const upper = String(code ?? "").toUpperCase();
  return upper.includes("RUN");
}

function isPendingLikeStatus(code?: string) {
  const upper = String(code ?? "").toUpperCase();
  return upper.includes("PEND") || upper.includes("QUEUE") || upper.includes("RETRY") || upper.includes("SUSPEND");
}

function resolveElapsedText(
  elapsedMs: unknown,
  createTime?: string,
  updateTime?: string,
  statusCode?: string,
  serverTime?: string,
) {
  const createdAt = parseDisplayTime(createTime);
  const updatedAt = parseDisplayTime(updateTime);
  const now = parseDisplayTime(serverTime) || Date.now();
  if (isFinishedStatus(statusCode)) {
    const totalElapsed = createdAt > 0 && updatedAt >= createdAt ? updatedAt - createdAt : Number(elapsedMs ?? 0);
    return formatElapsed(totalElapsed);
  }
  if (isPendingLikeStatus(statusCode)) {
    return "0分钟";
  }
  if (isRunningStatus(statusCode)) {
    if (createdAt <= 0) {
      return formatElapsed(elapsedMs);
    }
    if (now <= createdAt) {
      return "0分钟";
    }
    return formatElapsed(now - createdAt);
  }
  const fallbackElapsed = formatElapsed(elapsedMs);
  return fallbackElapsed === "-" ? "-" : fallbackElapsed;
}

function statusClass(code: string) {
  const upper = String(code || "").toUpperCase();
  if (upper.includes("FAIL")) return "red";
  if (upper.includes("RUN")) return "blue";
  if (upper.includes("SUSPEND") || upper.includes("PEND") || upper.includes("QUEUE") || upper.includes("RETRY")) return "orange";
  return "green";
}

function canShowTaskReport(row: BacktestTaskRow) {
  return String(row.statusCode || "").toUpperCase().includes("SUCCESS");
}

function isSuccessStatus(code?: string) {
  return String(code || "").toUpperCase().includes("SUCCESS");
}

function humanPublishReason(value?: unknown) {
  const text = String(value ?? "").trim();
  if (!text) return "-";
  const normalized = text.toLowerCase();
  const reasonMap: Record<string, string> = {
    published_to_live: "已真实发布到实盘",
    same_version_active: "当前实盘已是同版本，保留旧版",
    oos_failed: "样本外校验未通过",
    forward_negative: "forward 收益为负",
    cost_not_covered: "手续费后收益不成立",
    too_few_trades: "有效成交过少",
    validate_unstable: "验证结果不稳定",
    live_eligible_pending_publish: "候选版本合格，但本次没有触发替换",
    evolution_triggered: "已进入进化流程，尚未发布",
    summary_missing: "缺少回测汇总结果",
  };
  return reasonMap[normalized] || text;
}

function resolvePublishLiveState(
  publish: Record<string, any> | null | undefined,
  statusCode?: string,
): { label: string; tone: "green" | "blue" | "orange" | "light"; detail: string } {
  if (!isSuccessStatus(statusCode)) {
    return { label: "", tone: "light", detail: "-" };
  }
  const source = publish ?? {};
  const published =
    Boolean(source?.publishedToLive)
    || String(source?.releaseEventType ?? "").trim() !== ""
    || String(source?.releaseEventTime ?? "").trim() !== "";
  const decision = String(source?.publishDecision ?? "").trim().toLowerCase();
  const eligibility = String(source?.liveEligibility ?? "").trim().toLowerCase();
  const detail = humanPublishReason(source?.publishReason);

  if (published) {
    return { label: "已发布实盘", tone: "green", detail };
  }
  if (decision === "keep_old" && eligibility === "live_eligible") {
    return { label: "保留旧版", tone: "blue", detail };
  }
  if (decision === "keep_old" && eligibility === "watch_only") {
    return { label: "观察中", tone: "orange", detail };
  }
  if (eligibility === "live_eligible" || eligibility === "publish_ready") {
    return { label: "可发布", tone: "blue", detail };
  }
  if (eligibility === "watch_only") {
    return { label: "观察中", tone: "orange", detail };
  }
  return { label: "未发布", tone: "light", detail };
}

function buildRunningProgress(progress?: Record<string, any>) {
  if (!progress || typeof progress !== "object") {
    return { display: "-", detail: "-" };
  }
  const phase = String(progress.phase ?? "").trim().toUpperCase();
  const completed = Number(progress.completedTrialCount ?? 0);
  const planned = Number(progress.plannedTrialCount ?? 0);
  const currentTrial = Number(progress.currentTrialNo ?? 0);
  const coarse = Number(progress.coarseCandidateCount ?? 0);
  const fine = Number(progress.fineCandidateCount ?? 0);
  const trialBudget = Number(progress.trialBudget ?? 0);

  const detailParts: string[] = [];
  if (phase) detailParts.push(`阶段 ${phase === "FINE" ? "细筛" : "粗筛"}`);
  if (coarse > 0 || fine > 0) detailParts.push(`参数组合 ${coarse}${fine > 0 ? ` + ${fine}` : ""}`);
  if (planned > 0) detailParts.push(`进度 ${Math.max(0, completed)} / ${planned}`);
  if (currentTrial > 0) detailParts.push(`当前试算 ${currentTrial}`);
  if (trialBudget > 0) detailParts.push(`试算预算 ${trialBudget}`);

  let percent = 0;
  if (planned > 0) {
    percent = Math.floor((Math.max(0, completed) * 100) / planned);
  } else if (trialBudget > 0) {
    percent = Math.floor((Math.max(0, currentTrial) * 100) / trialBudget);
  }
  if (percent > 100) percent = 100;

  return {
    display: detailParts.length > 0 ? `${percent}%` : "-",
    detail: detailParts.length > 0 ? detailParts.join("，") : "-",
  };
}

function buildRecoveryProgress(recoveryPlan?: Record<string, any>) {
  if (!recoveryPlan || typeof recoveryPlan !== "object") {
    return { display: "-", detail: "-" };
  }
  const stage = String(recoveryPlan.autofillStage ?? "").trim().toUpperCase();
  const actual = Number(recoveryPlan.actualBars ?? 0);
  const required = Number(recoveryPlan.requiredBars ?? 0);
  const missing = Number(recoveryPlan.missingBars ?? 0);
  const nextRetryTime = String(recoveryPlan.nextRetryTime ?? "").trim();
  const message = String(recoveryPlan.autofillMessage ?? "").trim();
  const stageLabelMap: Record<string, string> = {
    WAITING_THROTTLE: "等待补数",
    IMPORTING: "补数中",
    VALIDATING: "校验中",
    READY_FOR_RETRY: "补数完成",
    FINAL_NOT_ENOUGH: "补数后仍不足",
    FINAL_IMPORT_FAILED: "补数失败",
    IMPORT_FAILED: "补数失败",
    PARTIAL: "补数中",
  };
  const stageLabel = stageLabelMap[stage] || (stage ? "补数中" : "");

  let percent = 0;
  if (required > 0) {
    percent = Math.floor((Math.max(0, actual) * 100) / required);
    if (percent > 100) percent = 100;
  }
  if (stage === "READY_FOR_RETRY") {
    percent = 100;
  }

  const detailParts: string[] = [];
  if (stageLabel) detailParts.push(`阶段 ${stageLabel}`);
  if (required > 0) detailParts.push(`K线 ${Math.max(0, actual)} / ${required}`);
  if (missing > 0) detailParts.push(`仍缺 ${missing}`);
  if (nextRetryTime) detailParts.push(`下次重试 ${nextRetryTime}`);
  if (message) detailParts.push(message);

  return {
    display: stageLabel ? `${percent}%` : "-",
    detail: detailParts.length > 0 ? detailParts.join("；") : "-",
  };
}

function normalizeTaskRow(item: any, serverTime?: string): BacktestTaskRow {
  const payloadSummary = item?.payloadSummary ?? {};
  const statusCode = String(item.statusCode ?? item.status ?? "");
  const publish = item?.publish ?? {};
  const publishState = resolvePublishLiveState(publish, statusCode);
  const runningProgress = buildRunningProgress(payloadSummary?.runningProgress);
  const recoveryProgress = buildRecoveryProgress(payloadSummary?.recoveryPlan);
  const normalizedProgress = isSuccessStatus(statusCode) && runningProgress.display === "-"
    ? {
        display: "100%",
        detail: "回测任务已完成",
      }
    : (runningProgress.display !== "-" ? runningProgress : recoveryProgress);
  return {
    time: String(item.updateTime ?? item.createTime ?? item.task?.updateTime ?? ""),
    taskId: String(item.backtestTaskId ?? item.taskId ?? ""),
    strategyName: String(item.strategyName ?? ""),
    strategyDescription: String(item.strategyDescription ?? item.candidate?.description ?? ""),
    strategyVersion: String(item.strategyVersion ?? ""),
    symbol: String(payloadSummary?.symbol || payloadSummary?.symbols || ""),
    text: String(payloadSummary?.text ?? ""),
    beginDate: String(payloadSummary?.beginDate ?? ""),
    endDate: String(payloadSummary?.endDate ?? ""),
    elapsed: resolveElapsedText(
      item.elapsedMs,
      item.createTime ?? item.task?.createTime,
      item.updateTime ?? item.task?.updateTime,
      item.statusCode ?? item.status,
      serverTime,
    ),
    status: String(item.status ?? ""),
    statusCode,
    publishLiveStatus: publishState.label,
    publishLiveTone: publishState.tone,
    publishLiveDetail: publishState.detail,
    statusDetail: String(item.statusDetail ?? ""),
    resultCount: String(item.report?.resultCount ?? item.summary?.resultCount ?? "-"),
    runningProgress: normalizedProgress.display,
    runningProgressDetail: normalizedProgress.detail,
  };
}

function firstNonBlank(...values: unknown[]) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function formatBacktestDetail(data: any) {
  const payloadSummary = data?.payloadSummary ?? {};
  const payload = data?.payload ?? {};
  const task = data?.task ?? {};
  const beginDate = firstNonBlank(
    payloadSummary?.beginDate,
    payload?.beginDate,
    payload?.backtestParam?.beginDate,
    payload?.requestPayload?.beginDate,
    task?.beginDate,
  );
  const endDate = firstNonBlank(
    payloadSummary?.endDate,
    payload?.endDate,
    payload?.backtestParam?.endDate,
    payload?.requestPayload?.endDate,
    task?.endDate,
  );
  const text = firstNonBlank(payloadSummary?.text, payload?.text, payload?.backtestParam?.text, task?.text);
  const symbol = firstNonBlank(
    payloadSummary?.symbol,
    payloadSummary?.symbols,
    payload?.symbol,
    payload?.symbols,
    payload?.backtestParam?.symbol,
    payload?.backtestParam?.symbols,
    task?.symbol,
  );
  const stopPrice = firstNonBlank(
    payloadSummary?.stopPrice,
    payload?.stopPrice,
    payload?.backtestParam?.stopPrice,
    task?.stopPrice,
  );
  const takerPrice = firstNonBlank(
    payloadSummary?.takerPrice,
    payload?.takerPrice,
    payload?.backtestParam?.takerPrice,
    task?.takerPrice,
  );
  const firstStep = firstNonBlank(
    payloadSummary?.firstStep,
    payload?.firstStep,
    payload?.backtestParam?.firstStep,
    task?.firstStep,
  );
  const step = firstNonBlank(
    payloadSummary?.step,
    payload?.step,
    payload?.backtestParam?.step,
    task?.step,
  );
  const underTriggerProfitPrice = firstNonBlank(
    payloadSummary?.underTriggerProfitPrice,
    payload?.underTriggerProfitPrice,
    payload?.backtestParam?.underTriggerProfitPrice,
    task?.underTriggerProfitPrice,
  );
  const underTakerProfitPrice = firstNonBlank(
    payloadSummary?.underTakerProfitPrice,
    payload?.underTakerProfitPrice,
    payload?.backtestParam?.underTakerProfitPrice,
    task?.underTakerProfitPrice,
  );
  return [
    `任务ID: ${firstNonBlank(data?.backtestTaskId, task?.backtestTaskId, task?.id) || "-"}`,
    `策略名称: ${firstNonBlank(data?.strategyName, task?.strategyName) || "-"}`,
    `策略版本: ${firstNonBlank(data?.strategyVersion, task?.strategyVersion) || "-"}`,
    `品种: ${symbol || "-"}`,
    `频率: ${text || "-"}`,
    `开始日期: ${beginDate || "-"}`,
    `结束日期: ${endDate || "-"}`,
    `固定止损价: ${stopPrice || "-"}`,
    `固定止盈价: ${takerPrice || "-"}`,
    `移动止盈触发价: ${firstStep || "-"}`,
    `移动止盈步长: ${step || "-"}`,
    `兜底止盈触发价: ${underTriggerProfitPrice || "-"}`,
    `兜底止盈价: ${underTakerProfitPrice || "-"}`,
    "",
    "原始详情 JSON",
    JSON.stringify(data, null, 2),
  ].join("\n");
}

function normalizePublishRecordRow(item: any): PublishRecordRow {
  return {
    publishTime: String(item.eventTime ?? ""),
    publishId: String(item.id ?? ""),
    strategyName: String(item.strategyName ?? ""),
    strategyDescription: String(item.strategyDescription ?? ""),
    version: String(item.toVersion ?? ""),
    eventType: String(item.eventType ?? ""),
    scene: String(item.scene ?? item.summary?.scene ?? "-"),
    symbol: String(item.symbol ?? item.summary?.symbol ?? "-"),
    text: String(item.text ?? item.summary?.text ?? "-"),
    sourceTask: String(item.summary?.sid ?? item.summary?.strategyVersion ?? "-"),
  };
}

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function resolveServerDate(value: any, fallbackDate: string) {
  const dateText = String(value?.date ?? "").trim();
  if (isValidDateInput(dateText)) {
    return dateText;
  }
  const serverTime = String(value?.serverTime ?? "").trim();
  if (serverTime.length >= 10) {
    const serverDate = serverTime.slice(0, 10);
    if (isValidDateInput(serverDate)) {
      return serverDate;
    }
  }
  return fallbackDate;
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
        <button className="btn light" onClick={onPrev} disabled={pagination.page <= 1}>
          上一页
        </button>
        <button className="btn light" onClick={onNext} disabled={pagination.page >= totalPages}>
          下一页
        </button>
      </div>
    </div>
  );
}

export function WorkbenchBacktestPage() {
  const documentVisible = useDocumentVisible();
  const canCreateBacktest = hasActionPermission("backtest.create");
  const taskColumns = useResizableColumns([168, 188, 104, 104, 108, 132, 176, 280, 88, 120, 88, 120, 120, 108, 300], 88);
  const publishColumns = useResizableColumns([168, 176, 120, 88, 280, 88, 120, 88, 168, 132], 88);
  const [tasks, setTasks] = useState<BacktestTaskRow[]>([]);
  const [records, setRecords] = useState<PublishRecordRow[]>([]);
  const [taskSummary, setTaskSummary] = useState({ total: 0, success: 0, running: 0, suspended: 0, failed: 0 });
  const [symbols, setSymbols] = useState<string[]>([]);
  const [beginDate, setBeginDate] = useState(defaultBacktestBeginDate);
  const [endDate, setEndDate] = useState(defaultBacktestEndDate);
  const [text, setText] = useState("15m");
  const [supportedTexts, setSupportedTexts] = useState<string[]>(fallbackSupportedTexts);
  const [defaultText, setDefaultText] = useState("15m");
  const [symbol, setSymbol] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [strategyVersion, setStrategyVersion] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");

  const [serverToday, setServerToday] = useState(browserToday);
  const [taskStartDate, setTaskStartDate] = useState(browserToday);
  const [taskEndDate, setTaskEndDate] = useState(browserToday);
  const [taskQuery, setTaskQuery] = useState({ start: browserToday, end: browserToday });
  const [taskPagination, setTaskPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });

  const [publishStartDate, setPublishStartDate] = useState(browserToday);
  const [publishEndDate, setPublishEndDate] = useState(browserToday);
  const [publishQuery, setPublishQuery] = useState({ start: browserToday, end: browserToday });
  const [publishPagination, setPublishPagination] = useState<PaginationState>({ page: 1, pageSize: 20, total: 0 });

  const [recordTab, setRecordTab] = useState<RecordTab>("task");
  const [reportTitle, setReportTitle] = useState("");
  const [reportHtml, setReportHtml] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const initialDataLoadedRef = useRef(false);
  const listLoadNoticeRef = useRef(false);
  const taskQueryTouchedRef = useRef(false);
  const publishQueryTouchedRef = useRef(false);
  const [initialDataLoading, setInitialDataLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const kline = await fetchSupportedKlineTexts();
      if (cancelled) return;
      setSupportedTexts(kline.supportedTexts);
      setDefaultText(kline.defaultText);
      const resolvedText = kline.supportedTexts.includes(text) ? text : kline.defaultText;
      setText(resolvedText);
      setBeginDate(suggestDefaultBeginDate(resolvedText, defaultBacktestEndDate));
      const items = await fetchSubscribedSymbols(kline.defaultText, 200);
      if (cancelled) return;
      setSymbols(items);
      setSymbol((current) => current || items[0] || "");
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isValidDateInput(endDate)) {
      setEndDate(defaultBacktestEndDate);
    }
  }, [endDate]);

  useEffect(() => {
    if (!isValidDateInput(beginDate)) {
      setBeginDate(suggestDefaultBeginDate(text || defaultText || fallbackDefaultText, isValidDateInput(endDate) ? endDate : defaultBacktestEndDate));
    }
  }, [beginDate, defaultText, endDate, text]);

  useEffect(() => {
    let cancelled = false;

    const loadData = () => {
      const shouldNotify = listLoadNoticeRef.current;
      listLoadNoticeRef.current = false;
      let firstLoadPending = initialDataLoadedRef.current ? 0 : 2;
      const markFirstLoadSettled = () => {
        if (initialDataLoadedRef.current || firstLoadPending <= 0) return;
        firstLoadPending -= 1;
        if (firstLoadPending <= 0 && !cancelled) {
          initialDataLoadedRef.current = true;
          setInitialDataLoading(false);
        }
      };
      fetchBacktestList({
        dateFrom: taskQuery.start,
        dateTo: taskQuery.end,
        page: taskPagination.page,
        pageSize: taskPagination.pageSize,
      })
        .then((data) => {
          if (cancelled) return;
          const resolvedServerToday = resolveServerDate(data, browserToday);
          setServerToday((current) => (current === resolvedServerToday ? current : resolvedServerToday));
          if (
            !taskQueryTouchedRef.current
            && resolvedServerToday !== taskQuery.start
            && taskQuery.start === browserToday
            && taskQuery.end === browserToday
          ) {
            setTaskStartDate(resolvedServerToday);
            setTaskEndDate(resolvedServerToday);
            setTaskQuery({ start: resolvedServerToday, end: resolvedServerToday });
            return;
          }
          const items = Array.isArray(data?.items) ? data.items : [];
          setTasks(sortByTimeDesc(items.map((item: any) => normalizeTaskRow(item, String(data?.serverTime ?? "")))));
          setTaskPagination((current) => ({
            ...current,
            total: Number(data?.total ?? items.length),
            page: Number(data?.page ?? current.page),
            pageSize: Number(data?.pageSize ?? current.pageSize),
          }));
          setTaskSummary({
            total: Number(data?.summary?.total ?? data?.total ?? items.length),
            success: Number(data?.summary?.success ?? 0),
            running: Number(data?.summary?.running ?? 0),
            suspended: Number(data?.summary?.suspended ?? 0),
            failed: Number(data?.summary?.failed ?? 0),
          });
        })
        .catch((error: any) => {
          if (!cancelled && shouldNotify) openNotice("提示", `回测任务列表获取失败：${error?.message || "unknown error"}`);
        })
        .finally(markFirstLoadSettled);

      fetchPublishRecordList({
        dateFrom: publishQuery.start,
        dateTo: publishQuery.end,
        page: publishPagination.page,
        pageSize: publishPagination.pageSize,
      })
        .then((data) => {
          if (cancelled) return;
          const resolvedServerToday = resolveServerDate(data, serverToday);
          setServerToday((current) => (current === resolvedServerToday ? current : resolvedServerToday));
          if (
            !publishQueryTouchedRef.current
            && resolvedServerToday !== publishQuery.start
            && publishQuery.start === browserToday
            && publishQuery.end === browserToday
          ) {
            setPublishStartDate(resolvedServerToday);
            setPublishEndDate(resolvedServerToday);
            setPublishQuery({ start: resolvedServerToday, end: resolvedServerToday });
            return;
          }
          const items = Array.isArray(data?.items) ? data.items : [];
          setRecords(sortByTimeDesc(items.map(normalizePublishRecordRow)));
          setPublishPagination((current) => ({
            ...current,
            total: Number(data?.total ?? items.length),
            page: Number(data?.page ?? current.page),
            pageSize: Number(data?.pageSize ?? current.pageSize),
          }));
        })
        .catch((error: any) => {
          if (!cancelled && shouldNotify) openNotice("提示", `发布记录获取失败：${error?.message || "unknown error"}`);
        })
        .finally(markFirstLoadSettled);
    };

    loadData();
    const isTodayTaskQuery = taskQuery.start === serverToday && taskQuery.end === serverToday;
    const isTodayPublishQuery = publishQuery.start === serverToday && publishQuery.end === serverToday;
    const timer = (isTodayTaskQuery || isTodayPublishQuery) && documentVisible
      ? window.setInterval(loadData, BACKTEST_POLL_INTERVAL_MS)
      : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [documentVisible, serverToday, taskPagination.page, taskPagination.pageSize, taskQuery, publishPagination.page, publishPagination.pageSize, publishQuery]);

  const taskOptions = useMemo(
    () =>
      tasks.map((row) => ({
        value: row.taskId,
        label: `${(row.time || "").slice(11, 16) || "--:--"} | ${row.strategyName || "-"} | ${row.taskId || "-"}`,
        row,
      })),
    [tasks],
  );

  useEffect(() => {
    if (selectedTaskId) return;
    if (taskOptions.length === 0) return;
    const first = taskOptions[0].row;
    const nextText = first.text || defaultText;
    setSelectedTaskId(first.taskId);
    setStrategyName(first.strategyName || "");
    setStrategyVersion(first.strategyVersion || "");
    setSymbol((current) => current || first.symbol || "");
    setText(nextText);
    setBeginDate(suggestDefaultBeginDate(nextText, endDate));
  }, [defaultText, endDate, selectedTaskId, taskOptions]);

  const metrics = useMemo(
    () => [
      { label: "回测任务总数", value: String(taskSummary.total), hint: "默认显示今天提交的回测任务" },
      { label: "回测成功", value: String(taskSummary.success), hint: "可以直接查看报告" },
      { label: "回测失败", value: String(taskSummary.failed), hint: "未通过或执行失败的任务会汇总在这里" },
      { label: "已挂起", value: String(taskSummary.suspended), hint: "等待重试等任务会显示在这里" },
      { label: "发布记录", value: String(publishPagination.total), hint: "当前查询范围内的发布记录" },
      { label: "运行中", value: String(taskSummary.running), hint: "等待任务处理完成" },
    ],
    [publishPagination.total, taskSummary],
  );

  function openNotice(title: string, content: string) {
    setNoticeTitle(title);
    setNoticeContent(content);
  }

  function closeNotice() {
    setNoticeTitle("");
    setNoticeContent("");
  }

  function closeReport() {
    setReportTitle("");
    setReportHtml("");
    setReportLoading(false);
  }

  async function openTaskReport(taskId: string) {
    setReportTitle(`回测报告 - ${taskId}`);
    setReportHtml("");
    setReportLoading(true);
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      const html = String(data?.htmlContent ?? "");
      setReportHtml(html);
      if (!html) openNotice("提示", "当前任务还没有可展示的回测报告。");
    } catch (error: any) {
      openNotice("提示", `回测报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setReportLoading(false);
    }
  }

  async function openTaskDetail(taskId: string) {
    try {
      const data = await fetchBacktestDetail({ backtestTaskId: taskId });
      openNotice(`回测任务详情 - ${taskId}`, formatBacktestDetail(data));
    } catch (error: any) {
      openNotice("提示", `回测任务详情获取失败：${error?.message || "unknown error"}`);
    }
  }

  async function downloadTaskReport(taskId: string) {
    try {
      const data = await fetchBacktestReport({ backtestTaskId: taskId });
      const html = String(data?.htmlContent ?? "");
      if (!html) {
        openNotice("提示", "当前任务还没有可下载的回测报告。");
        return;
      }
      downloadHtml(`${taskId}.html`, html);
    } catch (error: any) {
      openNotice("提示", `回测报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function openPublishReport(row: PublishRecordRow) {
    setReportTitle(`发布对应报告 - ${row.strategyName} ${row.version}`);
    setReportHtml("");
    setReportLoading(true);
    try {
      const data = await fetchBacktestReport({ strategyName: row.strategyName, strategyVersion: row.version });
      const html = String(data?.htmlContent ?? "");
      setReportHtml(html);
      if (!html) openNotice("提示", "当前发布记录还没有可展示的回测报告。");
    } catch (error: any) {
      openNotice("提示", `报告获取失败：${error?.message || "unknown error"}`);
    } finally {
      setReportLoading(false);
    }
  }

  async function downloadPublishReport(row: PublishRecordRow) {
    try {
      const data = await fetchBacktestReport({ strategyName: row.strategyName, strategyVersion: row.version });
      const html = String(data?.htmlContent ?? "");
      if (!html) {
        openNotice("提示", "当前发布记录还没有可下载的回测报告。");
        return;
      }
      downloadHtml(`${row.strategyName}_${row.version}.html`, html);
    } catch (error: any) {
      openNotice("提示", `报告下载失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleCreateBacktest() {
    const estimatedBars = estimateBacktestBars(text, beginDate, endDate);
    const maxBars = resolveMaxBars(text);
    if (estimatedBars > maxBars) {
      const adjustedBeginDate = suggestMaxBeginDate(text, endDate);
      setBeginDate(adjustedBeginDate);
      openNotice("提示", `${text} 时间段太长，最多支持约 ${maxBars} 根K线，已自动调整开始日期到 ${adjustedBeginDate}。请确认后重新提交。`);
      return;
    }
    try {
      await createBacktest({
        strategyName,
        strategyVersion,
        symbol,
        text,
        beginDate,
        endDate,
      });
      openNotice("回测任务已创建", "任务已提交，稍后会出现在回测任务记录里。");
      setTaskPagination((current) => ({ ...current, page: 1 }));
      setTaskQuery({ start: serverToday, end: serverToday });
      setTaskStartDate(serverToday);
      setTaskEndDate(serverToday);
      taskQueryTouchedRef.current = false;
      setRecordTab("task");
    } catch (error: any) {
      openNotice("回测创建失败", error?.message || "unknown error");
    }
  }

  function renderTaskTable(rows: BacktestTaskRow[], emptyText: string) {
    const headers = [
      "\u65f6\u95f4",
      "\u56de\u6d4b\u4efb\u52a1",
      "\u72b6\u6001",
      "\u8fd0\u884c\u8fdb\u5ea6",
      "\u56de\u6d4b\u8017\u65f6",
      "\u53d1\u5e03\u5b9e\u76d8",
      "\u64cd\u4f5c",
      "\u7b56\u7565\u540d\u79f0",
      "\u7b56\u7565\u63cf\u8ff0",
      "\u7248\u672c",
      "\u54c1\u79cd",
      "\u9891\u7387",
      "\u5f00\u59cb\u65e5\u671f",
      "\u7ed3\u675f\u65e5\u671f",
      "\u8bf4\u660e",
    ];
    return (
      <div className="table">
        <table className="resizable-table">
          <colgroup>
            {Array.from({ length: headers.length }).map((_, index) => (
              <col key={index} style={taskColumns.colStyle(index)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {headers.map((title, index) => (
                <th key={title}>
                  <div className="th-content">
                    <span>{title}</span>
                    {index < headers.length - 1 ? (
                      <span className="col-resize-handle" onMouseDown={(event) => taskColumns.startResize(index, event)} />
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <tr key={row.taskId || `${row.strategyName}-${row.time}`}>
                  <td title={row.time}>{row.time || "-"}</td>
                  <td title={row.taskId}>
                    {row.taskId || "-"}
                  </td>
                  <td title={row.status || row.statusCode}>
                    <span className={`tag ${statusClass(row.statusCode)}`}>{row.status || row.statusCode || "-"}</span>
                  </td>
                  <td title={row.runningProgressDetail}>{row.runningProgress}</td>
                  <td title={row.elapsed}>{row.elapsed}</td>
                  <td title={row.publishLiveDetail}>
                    {row.publishLiveStatus ? (
                      <span className={`tag ${row.publishLiveTone}`}>{row.publishLiveStatus}</span>
                    ) : null}
                  </td>
<td>
                    {canShowTaskReport(row) ? (
                      <div className="row-actions">
                        <button className="btn light" onClick={() => openTaskReport(row.taskId)}>
                          查看
                        </button>
                        <button className="btn light" onClick={() => downloadTaskReport(row.taskId)}>
                          下载
                        </button>
                      </div>
                    ) : null}
                  </td>
                  <td title={row.strategyDescription || row.strategyName}>{row.strategyName || "-"}</td>
                  <td title={row.strategyDescription || "-"}>{row.strategyDescription || "-"}</td>
                  <td title={row.strategyVersion}>{row.strategyVersion || "-"}</td>
                  <td title={row.symbol}>{row.symbol || "-"}</td>
                  <td title={row.text}>{row.text || "-"}</td>
                  <td title={row.beginDate}>{row.beginDate || "-"}</td>
                  <td title={row.endDate}>{row.endDate || "-"}</td>
                  <td className="table-subtext" title={row.statusDetail}>{row.statusDetail || "-"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={headers.length}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  function renderPublishTable(rows: PublishRecordRow[], emptyText: string) {
    const headers = [
      "\u65f6\u95f4",
      "\u7b56\u7565\u540d\u79f0",
      "\u8bb0\u5f55\u7c7b\u578b",
      "\u573a\u666f",
      "\u7b56\u7565\u63cf\u8ff0",
      "\u7248\u672c",
      "\u54c1\u79cd",
      "\u9891\u7387",
      "\u6765\u6e90\u4efb\u52a1",
      "\u64cd\u4f5c",
    ];
    return (
      <div className="table">
        <table className="resizable-table">
          <colgroup>
            {Array.from({ length: headers.length }).map((_, index) => (
              <col key={index} style={publishColumns.colStyle(index)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {headers.map((title, index) => (
                <th key={title}>
                  <div className="th-content">
                    <span>{title}</span>
                    {index < headers.length - 1 ? (
                      <span className="col-resize-handle" onMouseDown={(event) => publishColumns.startResize(index, event)} />
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <tr key={row.publishId || `${row.strategyName}-${row.version}-${row.publishTime}`}>
                  <td title={row.publishTime}>{row.publishTime || "-"}</td>
                  <td title={row.strategyDescription || row.strategyName}>{row.strategyName || "-"}</td>
                  <td title={row.eventType}>{row.eventType || "-"}</td>
                  <td title={row.scene}>{row.scene || "-"}</td>
                  <td title={row.strategyDescription || "-"}>{row.strategyDescription || "-"}</td>
                  <td title={row.version}>{row.version || "-"}</td>
                  <td title={row.symbol}>{row.symbol || "-"}</td>
                  <td title={row.text}>{row.text || "-"}</td>
                  <td title={row.sourceTask}>{row.sourceTask || "-"}</td>
                  <td>
                    <div className="row-actions">
                      <button className="btn light" onClick={() => openPublishReport(row)}>
                        查看
                      </button>
                      <button className="btn light" onClick={() => downloadPublishReport(row)}>
                        下载
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={headers.length}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="section active">
      <PageLoadingOverlay visible={initialDataLoading} text="正在加载回测数据..." />
      <div className="grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
            <div className="hint">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>回测条件</h2>
        <div className="backtest-form">
          <div className="backtest-condition-grid">
            <div className="field">
              <label>开始日期</label>
              <input type="date" value={beginDate} onChange={(event) => setBeginDate(event.target.value)} />
            </div>
            <div className="field">
              <label>结束日期</label>
              <input
                type="date"
                value={endDate}
                onChange={(event) => {
                  const nextEndDate = event.target.value;
                  setEndDate(nextEndDate);
                  if (estimateBacktestBars(text, beginDate, nextEndDate) > resolveMaxBars(text)) {
                    setBeginDate(suggestMaxBeginDate(text, nextEndDate));
                  }
                }}
              />
            </div>
            <div className="field">
              <label>频率</label>
              <select
                value={text}
                onChange={(event) => {
                  const nextText = event.target.value;
                  setText(nextText);
                  setBeginDate(suggestDefaultBeginDate(nextText, endDate));
                }}
              >
                {supportedTexts.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>交易品种</label>
              <select value={symbol} onChange={(event) => setSymbol(event.target.value)} disabled={symbols.length <= 0}>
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
          </div>
          <div className="field">
            <label>策略名称</label>
            <select
              value={selectedTaskId}
              onChange={(event) => {
                const value = event.target.value;
                setSelectedTaskId(value);
                const option = taskOptions.find((item) => item.value === value)?.row;
                if (!option) return;
                setStrategyName(option.strategyName || "");
                setStrategyVersion(option.strategyVersion || "");
                setSymbol(option.symbol || "");
                const nextText = option.text || defaultText;
                setText(nextText);
                setBeginDate(suggestDefaultBeginDate(nextText, endDate));
              }}
            >
              <option value="">今天还没有可选的回测任务</option>
              {taskOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="backtest-actions">
          <button className="btn primary" onClick={handleCreateBacktest} disabled={!canCreateBacktest}>
            开始回测
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button className={`tab ${recordTab === "task" ? "active" : ""}`} type="button" onClick={() => setRecordTab("task")}>
            回测任务记录
          </button>
          <button className={`tab ${recordTab === "publish" ? "active" : ""}`} type="button" onClick={() => setRecordTab("publish")}>
            发布实盘记录
          </button>
        </div>

        {recordTab === "task" ? (
          <>
            <div className="compact-form">
              <div className="field">
                <label>开始日期</label>
                <input
                  type="date"
                  value={taskStartDate}
                  onChange={(event) => {
                    taskQueryTouchedRef.current = true;
                    setTaskStartDate(event.target.value);
                  }}
                />
              </div>
              <div className="field">
                <label>结束日期</label>
                <input
                  type="date"
                  value={taskEndDate}
                  onChange={(event) => {
                    taskQueryTouchedRef.current = true;
                    setTaskEndDate(event.target.value);
                  }}
                />
              </div>
              <div className="field field-actions">
                <button
                  className="btn primary"
                  onClick={() => {
                    taskQueryTouchedRef.current = true;
                    listLoadNoticeRef.current = true;
                    setTaskPagination((current) => ({ ...current, page: 1 }));
                    setTaskQuery({ start: taskStartDate, end: taskEndDate });
                  }}
                >
                  查询
                </button>
              </div>
            </div>
            {renderTaskTable(tasks, "当前查询范围内还没有回测任务。")}
            <PaginationBar
              pagination={taskPagination}
              onPrev={() => {
                listLoadNoticeRef.current = true;
                setTaskPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
              }}
              onNext={() =>
                {
                  listLoadNoticeRef.current = true;
                  setTaskPagination((current) => {
                    const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                    return { ...current, page: Math.min(totalPages, current.page + 1) };
                  });
                }
              }
            />
          </>
        ) : (
          <>
            <div className="compact-form">
              <div className="field">
                <label>开始日期</label>
                <input
                  type="date"
                  value={publishStartDate}
                  onChange={(event) => {
                    publishQueryTouchedRef.current = true;
                    setPublishStartDate(event.target.value);
                  }}
                />
              </div>
              <div className="field">
                <label>结束日期</label>
                <input
                  type="date"
                  value={publishEndDate}
                  onChange={(event) => {
                    publishQueryTouchedRef.current = true;
                    setPublishEndDate(event.target.value);
                  }}
                />
              </div>
              <div className="field field-actions">
                <button
                  className="btn primary"
                  onClick={() => {
                    publishQueryTouchedRef.current = true;
                    listLoadNoticeRef.current = true;
                    setPublishPagination((current) => ({ ...current, page: 1 }));
                    setPublishQuery({ start: publishStartDate, end: publishEndDate });
                  }}
                >
                  查询
                </button>
              </div>
            </div>
            {renderPublishTable(records, "当前查询范围内还没有发布记录。")}
            <PaginationBar
              pagination={publishPagination}
              onPrev={() => {
                listLoadNoticeRef.current = true;
                setPublishPagination((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
              }}
              onNext={() =>
                {
                  listLoadNoticeRef.current = true;
                  setPublishPagination((current) => {
                    const totalPages = Math.max(1, Math.ceil(current.total / current.pageSize));
                    return { ...current, page: Math.min(totalPages, current.page + 1) };
                  });
                }
              }
            />
          </>
        )}
      </div>

      <WorkbenchModal open={Boolean(reportTitle)} title={reportTitle} width="xlarge" onClose={closeReport}>
        {reportLoading ? (
          <div className="reason">内容加载中...</div>
        ) : reportHtml ? (
          <iframe
            title={reportTitle}
            srcDoc={reportHtml}
            style={{ width: "100%", minHeight: "72vh", border: 0, borderRadius: 12, background: "#fff" }}
          />
        ) : (
          <div className="reason">暂无可展示内容。</div>
        )}
      </WorkbenchModal>

      <WorkbenchModal open={Boolean(noticeTitle)} title={noticeTitle} width="medium" onClose={closeNotice}>
        <div className="reason" style={{ marginTop: 0 }}>{noticeContent}</div>
      </WorkbenchModal>
    </section>
  );
}
