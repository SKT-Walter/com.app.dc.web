export type WorkbenchRouteKey =
  | "layout"
  | "generate"
  | "backtest"
  | "live"
  | "review"
  | "system"
  | "settings"
  | "workflow";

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
    label: "\u7b56\u7565\u751f\u6210",
    title:
      "\u8f93\u5165\u7b56\u7565\u60f3\u6cd5\uff0c\u67e5\u770b\u751f\u6210\u7ed3\u679c\u3001\u7f16\u8bd1\u72b6\u6001\u3001\u56de\u6d4b\u4efb\u52a1\u4e0e\u5904\u7406\u8fdb\u5ea6\u3002",
  },
  {
    routeKey: "backtest",
    path: "/backtest",
    moduleId: "backtest",
    label: "\u56de\u6d4b\u9a8c\u8bc1",
    title:
      "\u67e5\u770b\u5f53\u5929\u56de\u6d4b\u4efb\u52a1\u3001\u53d1\u5e03\u8bb0\u5f55\uff0c\u5e76\u901a\u8fc7\u5f39\u7a97\u67e5\u770b\u56de\u6d4b\u62a5\u544a\u3002",
  },
  {
    routeKey: "live",
    path: "/live",
    moduleId: "live",
    label: "\u5b9e\u76d8\u8fd0\u884c",
    title:
      "\u67e5\u770b\u5f53\u524d\u5b9e\u76d8\u9009\u62e9\u3001\u5df2\u4e0a\u7ebf\u4e0e\u5df2\u4e0b\u7ebf\u7b56\u7565\uff0c\u4ee5\u53ca\u4eca\u65e5\u8fd0\u884c\u60c5\u51b5\u3002",
  },
  {
    routeKey: "review",
    path: "/review",
    moduleId: "review",
    label: "\u590d\u76d8\u62a5\u544a",
    title:
      "\u67e5\u770b\u6700\u8fd1\u590d\u76d8\u7ed3\u679c\uff0c\u4ee5\u53ca\u6628\u65e5\u548c\u5f53\u524d\u7684\u7cfb\u7edf\u8fd0\u884c\u62a5\u544a\u3002",
  },
  {
    routeKey: "system",
    path: "/system",
    moduleId: "system",
    label: "\u7cfb\u7edf\u72b6\u6001",
    title:
      "\u67e5\u770b\u7cfb\u7edf\u6982\u51b5\u3001\u6a21\u5757\u8fd0\u884c\u72b6\u6001\u548c\u5f53\u5929\u9519\u8bef\u65e5\u5fd7\u3002",
  },
  {
    routeKey: "settings",
    path: "/settings",
    moduleId: "system",
    label: "\u7cfb\u7edf\u8bbe\u7f6e",
    title:
      "\u7edf\u4e00\u7ba1\u7406 DeepSeek\u3001Telegram \u901a\u77e5\u53c2\u6570\u3001\u914d\u7f6e\u8349\u7a3f\u5bfc\u5165\u5bfc\u51fa\u4e0e\u7b56\u7565\u5907\u4efd\u6062\u590d\u5165\u53e3\u3002",
  },
  {
    routeKey: "workflow",
    path: "/workflow",
    moduleId: "workflow",
    label: "\u7b56\u7565\u4f18\u5316",
    title:
      "\u96c6\u4e2d\u67e5\u770b\u7b56\u7565\u751f\u6210\u6539\u8fdb\u3001Near-pass \u4fee\u590d\u3001\u81ea\u52a8\u53d1\u5e03\u4e0e\u5b9e\u76d8\u5347\u7ea7\u7684\u5b8c\u6574\u95ed\u73af\u3002",
  },
];

export function resolveWorkbenchNav(pathname: string): WorkbenchNavItem | null {
  return WORKBENCH_NAV_ITEMS.find((item) => pathname.startsWith(item.path)) ?? null;
}
