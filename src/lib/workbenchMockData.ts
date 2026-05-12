export const generationTasks = [
  {
    submitTime: "10:21",
    taskId: "GEN-001",
    strategyName: "ema_pullback_v1",
    scene: "trend",
    text: "15m",
    symbol: "BTCUSDT",
    provider: "DeepSeek",
    duration: "8.2s",
    tokens: "4830",
    status: "SUCCESS",
    backtestTaskId: "BT-001",
  },
  {
    submitTime: "10:05",
    taskId: "GEN-002",
    strategyName: "range_reversal_v1",
    scene: "range",
    text: "15m",
    symbol: "ETHUSDT",
    provider: "DeepSeek",
    duration: "1.1s",
    tokens: "0",
    status: "FAILED",
    backtestTaskId: "-",
  },
];

export const backtestTasks = [
  {
    time: "10:25",
    taskId: "BT-001",
    strategyName: "ema_pullback_v1",
    symbol: "BTCUSDT",
    text: "15m",
    status: "SUCCESS",
    returnPct: "12.8",
    drawdown: "1.14",
    winRate: "4",
  },
  {
    time: "10:19",
    taskId: "BT-002",
    strategyName: "range_box_v2",
    symbol: "ETHUSDT",
    text: "15m",
    status: "SUCCESS",
    returnPct: "6.4",
    drawdown: "0.87",
    winRate: "3",
  },
];

export const publishRecords = [
  {
    publishTime: "11:20",
    publishId: "PUB-001",
    strategyName: "ema_pullback_v1",
    version: "v1",
    symbol: "BTCUSDT",
    text: "15m",
    operator: "simulation_auto_publish",
  },
];

export const liveSelections = [
  {
    symbol: "BTCUSDT",
    text: "15m",
    scene: "trend",
    risk: "MEDIUM",
    strategy: "docx_t3 v2",
    action: "SELECT",
    reason: "1h 趋势结构仍有效，15m 回踩确认，适合保守趋势跟随。",
  },
  {
    symbol: "SOLUSDT",
    text: "15m",
    scene: "channel",
    risk: "HIGH",
    strategy: "WATCH",
    action: "WATCH",
    reason: "弱确认上行，风险偏高，等待更明确的突破或回踩后再决定。",
  },
];

export const liveRunning = [
  {
    quantId: "Q-BTC-001",
    strategyName: "docx_t3",
    strategyVersion: "v2",
    symbol: "BTCUSDT",
    text: "15m",
    scene: "trend",
    runtimeStatus: "RUNNING",
    todaySignalCount: 6,
    todayOrderCount: 3,
    todayTradeCount: 2,
    todayPnl: "+18.21",
  },
  {
    quantId: "Q-ETH-002",
    strategyName: "binanceRange",
    strategyVersion: "v6",
    symbol: "ETHUSDT",
    text: "15m",
    scene: "range",
    runtimeStatus: "PAUSED",
    todaySignalCount: 3,
    todayOrderCount: 1,
    todayTradeCount: 1,
    todayPnl: "-3.11",
  },
];

export const reviewCards = [
  {
    title: "最近 10 天日末复盘",
    desc: "按 quantId 查看日末交易表现、异常记录和策略调整建议。",
    values: ["2026-05-12", "2026-05-11", "2026-05-10"],
  },
  {
    title: "前一日系统运行报告",
    desc: "汇总生成、回测、实盘和异常统计，适合运营复盘。",
    values: ["生成成功 12", "回测成功 6", "异常 3"],
  },
  {
    title: "当前系统运行报告",
    desc: "基于 BatchSvr 聚合的实时状态，适合值班和巡检。",
    values: ["ACTIVE 8", "今日信号 42", "今日成交 9"],
  },
];

export const systemMetrics = [
  { label: "ACTIVE 策略", value: "8", hint: "当前 QuantSvr 运行中" },
  { label: "今日信号", value: "42", hint: "signal 统计" },
  { label: "今日订单", value: "17", hint: "order 统计" },
  { label: "今日成交", value: "9", hint: "trade 统计" },
];

export const moduleStatus = [
  { service: "INDSvr", status: "正常", detail: "生成/选择链路可用" },
  { service: "SIMSvr", status: "正常", detail: "回测队列运行中" },
  { service: "QuantSvr", status: "正常", detail: "实盘运行稳定" },
  { service: "BatchSvr", status: "正常", detail: "报表和日志扫描正常" },
];

export const errorLogs = [
  {
    time: "2026-05-13 09:12:21",
    level: "ERROR",
    service: "INDSvr",
    summary: "java source validation failed",
    file: "INDSvr.errors.json",
    index: 0,
  },
  {
    time: "2026-05-13 08:41:03",
    level: "WARN",
    service: "SIMSvr",
    summary: "kline backfill queue busy",
    file: "SIMSvr.errors.json",
    index: 1,
  },
];
