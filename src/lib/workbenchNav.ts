export type WorkbenchRouteKey = "layout" | "generate" | "backtest" | "live" | "review" | "system" | "workflow";

export type WorkbenchNavItem = {
  routeKey: Exclude<WorkbenchRouteKey, "layout">;
  path: string;
  moduleId: string;
  label: string;
  title: string;
};

export const WORKBENCH_NAV_ITEMS: WorkbenchNavItem[] = [
  {
    routeKey: "generate",
    path: "/generate",
    moduleId: "generate",
    label: "策略生成",
    title: "输入策略想法，查看生成结果、编译状态、回测任务与处理进度。",
  },
  {
    routeKey: "backtest",
    path: "/backtest",
    moduleId: "backtest",
    label: "回测验证",
    title: "查看当天回测任务、发布记录，并通过弹窗查看回测报告。",
  },
  {
    routeKey: "live",
    path: "/live",
    moduleId: "live",
    label: "实盘运行",
    title: "查看当前实盘选择、已上线与已下线策略，以及今日运行情况。",
  },
  {
    routeKey: "review",
    path: "/review",
    moduleId: "review",
    label: "复盘报告",
    title: "查看最近复盘结果，以及昨日和当前的系统运行报告。",
  },
  {
    routeKey: "system",
    path: "/system",
    moduleId: "system",
    label: "系统状态",
    title: "查看系统概况、模块运行状态和当天错误日志。",
  },
  {
    routeKey: "workflow",
    path: "/workflow",
    moduleId: "workflow",
    label: "策略优化",
    title: "集中查看策略生成改进、Near-pass 修复、自动发布与实盘升级的完整闭环。",
  },
];

export function resolveWorkbenchNav(pathname: string): WorkbenchNavItem | null {
  return WORKBENCH_NAV_ITEMS.find((item) => pathname.startsWith(item.path)) ?? null;
}
