import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type Locale = "zh-CN" | "en-US";

type Dict = Record<string, string>;

const STORAGE_KEY = "dc.web.locale.v1";

const zhCN: Dict = {
  "app.menu.dashboard": "驾驶舱",
  "app.menu.selection": "场景选择",
  "app.menu.backtest": "回测中心",
  "app.menu.review": "复盘中心",
  "app.menu.strategyGenerate": "策略生成",
  "app.badge.gateway": "Gateway POST",
  "app.badge.servers": "INDSvr / SIMSvr / QuantSvr",
  "app.lang.zh": "中文",
  "app.lang.en": "English",

  "strategy.title": "策略生成中心",
  "strategy.lead": "手动输入策略逻辑，由 AI 生成候选策略。",
  "strategy.sourceType": "来源类型",
  "strategy.scene": "场景",
  "strategy.provider": "模型提供方",
  "strategy.manualContent": "策略描述",
  "strategy.sourceType.manual": "手动",
  "strategy.scene.range": "震荡",
  "strategy.scene.trend": "趋势",
  "strategy.scene.channel": "通道",
  "strategy.placeholder": "请输入策略逻辑说明",
  "strategy.submit": "提交生成",
  "strategy.processing": "处理中...",
  "strategy.reset": "重置",
  "strategy.inProgress": "请求已发送，后台处理中...",
  "strategy.submitFail": "提交失败",
  "strategy.copy": "复制",
  "strategy.copy.ok": "已复制",
  "strategy.copy.fail": "复制失败",
  "strategy.jumpBacktest": "跳转回测详情",
  "strategy.rawResponse": "查看原始响应 JSON",
  "strategy.runtime.title": "执行状态（轮询）",
  "strategy.runtime.polling": "正在轮询最新状态...",
  "strategy.runtime.queryFail": "状态查询失败",
  "strategy.runtime.source": "来源表",
  "strategy.runtime.status": "状态",
  "strategy.runtime.finished": "是否结束",
  "strategy.runtime.resultCount": "回测结果数",
  "strategy.runtime.generationTask": "strategy_generation_task",
  "strategy.runtime.candidate": "strategy_candidate",
  "strategy.runtime.backtestTask": "strategy_backtest_task",
  "strategy.runtime.backtestResult": "backtest_result",
  "strategy.runtime.rawGeneration": "查看 strategy_generation_task 原始记录",
  "strategy.runtime.rawCandidate": "查看 strategy_candidate 原始记录",
  "strategy.runtime.rawBacktestTask": "查看 strategy_backtest_task 原始记录",
  "strategy.runtime.rawBacktestResult": "查看 backtest_result 原始记录",
  "strategy.runtime.resultTable.title": "回测结果与参数（按 sid）",
  "strategy.runtime.resultTable.empty": "暂无回测结果",
  "strategy.runtime.col.sid": "sid",
  "strategy.runtime.col.runTime": "runTime",
  "strategy.runtime.col.symbol": "symbol",
  "strategy.runtime.col.text": "text",
  "strategy.runtime.col.trades": "trades",
  "strategy.runtime.col.winRate": "winRate",
  "strategy.runtime.col.pnl": "pnl",
  "strategy.runtime.col.drawdown": "drawdown",
  "strategy.runtime.col.params": "params",
  "strategy.runtime.params.view": "查看全部参数",
  "strategy.runtime.params.none": "无参数",
  "strategy.status.unknown": "未知",
  "strategy.status.success": "成功",
  "strategy.status.pending": "处理中",
  "strategy.status.failed": "失败",

  "strategy.field.generationTaskId": "生成任务ID",
  "strategy.field.candidateId": "候选策略ID",
  "strategy.field.strategyVersion": "策略版本",
  "strategy.field.compileStatus": "编译状态",
  "strategy.field.backtestTaskId": "回测任务ID",
};

const enUS: Dict = {
  "app.menu.dashboard": "Dashboard",
  "app.menu.selection": "Selection",
  "app.menu.backtest": "Backtest",
  "app.menu.review": "Review",
  "app.menu.strategyGenerate": "Strategy Generate",
  "app.badge.gateway": "Gateway POST",
  "app.badge.servers": "INDSvr / SIMSvr / QuantSvr",
  "app.lang.zh": "中文",
  "app.lang.en": "English",

  "strategy.title": "Strategy Generate",
  "strategy.lead": "Input strategy logic manually, then let AI generate candidates.",
  "strategy.sourceType": "Source Type",
  "strategy.scene": "Scene",
  "strategy.provider": "Provider",
  "strategy.manualContent": "Manual Content",
  "strategy.sourceType.manual": "Manual",
  "strategy.scene.range": "Range",
  "strategy.scene.trend": "Trend",
  "strategy.scene.channel": "Channel",
  "strategy.placeholder": "Describe your strategy logic",
  "strategy.submit": "Submit",
  "strategy.processing": "Processing...",
  "strategy.reset": "Reset",
  "strategy.inProgress": "Request sent. Processing on backend...",
  "strategy.submitFail": "Submit failed",
  "strategy.copy": "Copy",
  "strategy.copy.ok": "Copied",
  "strategy.copy.fail": "Copy failed",
  "strategy.jumpBacktest": "Open Backtest Detail",
  "strategy.rawResponse": "View raw response JSON",
  "strategy.runtime.title": "Runtime Status (Polling)",
  "strategy.runtime.polling": "Polling latest status...",
  "strategy.runtime.queryFail": "Status query failed",
  "strategy.runtime.source": "Source Table",
  "strategy.runtime.status": "Status",
  "strategy.runtime.finished": "Finished",
  "strategy.runtime.resultCount": "Backtest Result Count",
  "strategy.runtime.generationTask": "strategy_generation_task",
  "strategy.runtime.candidate": "strategy_candidate",
  "strategy.runtime.backtestTask": "strategy_backtest_task",
  "strategy.runtime.backtestResult": "backtest_result",
  "strategy.runtime.rawGeneration": "View strategy_generation_task raw row",
  "strategy.runtime.rawCandidate": "View strategy_candidate raw row",
  "strategy.runtime.rawBacktestTask": "View strategy_backtest_task raw row",
  "strategy.runtime.rawBacktestResult": "View backtest_result raw rows",
  "strategy.runtime.resultTable.title": "Backtest Results & Params (by sid)",
  "strategy.runtime.resultTable.empty": "No backtest results",
  "strategy.runtime.col.sid": "sid",
  "strategy.runtime.col.runTime": "runTime",
  "strategy.runtime.col.symbol": "symbol",
  "strategy.runtime.col.text": "text",
  "strategy.runtime.col.trades": "trades",
  "strategy.runtime.col.winRate": "winRate",
  "strategy.runtime.col.pnl": "pnl",
  "strategy.runtime.col.drawdown": "drawdown",
  "strategy.runtime.col.params": "params",
  "strategy.runtime.params.view": "View full params",
  "strategy.runtime.params.none": "No params",
  "strategy.status.unknown": "Unknown",
  "strategy.status.success": "Success",
  "strategy.status.pending": "Processing",
  "strategy.status.failed": "Failed",

  "strategy.field.generationTaskId": "generationTaskId",
  "strategy.field.candidateId": "candidateId",
  "strategy.field.strategyVersion": "strategyVersion",
  "strategy.field.compileStatus": "compileStatus",
  "strategy.field.backtestTaskId": "backtestTaskId",
};

const dictByLocale: Record<Locale, Dict> = {
  "zh-CN": zhCN,
  "en-US": enUS,
};

interface I18nValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function loadLocale(): Locale {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (raw === "zh-CN" || raw === "en-US") {
    return raw;
  }
  return "zh-CN";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => loadLocale());

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    sessionStorage.setItem(STORAGE_KEY, next);
  };

  const value = useMemo<I18nValue>(() => {
    const dict = dictByLocale[locale];
    return {
      locale,
      setLocale,
      t: (key: string) => dict[key] ?? key,
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
