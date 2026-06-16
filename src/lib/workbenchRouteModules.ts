type LazyModule<T> = Promise<{ default: T }>;

type RouteKey = "layout" | "generate" | "backtest" | "live" | "review" | "system" | "workflow";

const moduleLoaders: Record<RouteKey, () => LazyModule<any>> = {
  layout: () => import("../layout/AppLayout").then((module) => ({ default: module.AppLayout })),
  generate: () => import("../pages/workbench/GeneratePage").then((module) => ({ default: module.WorkbenchGeneratePage })),
  backtest: () => import("../pages/workbench/BacktestPage").then((module) => ({ default: module.WorkbenchBacktestPage })),
  live: () => import("../pages/workbench/LivePage").then((module) => ({ default: module.WorkbenchLivePage })),
  review: () => import("../pages/workbench/ReviewPage").then((module) => ({ default: module.WorkbenchReviewPage })),
  system: () => import("../pages/workbench/SystemPage").then((module) => ({ default: module.WorkbenchSystemPage })),
  workflow: () => import("../pages/workbench/WorkflowPage").then((module) => ({ default: module.WorkbenchWorkflowPage })),
};

const preloadCache = new Map<RouteKey, LazyModule<any>>();

export function loadWorkbenchRouteModule(routeKey: RouteKey): LazyModule<any> {
  const cached = preloadCache.get(routeKey);
  if (cached) {
    return cached;
  }
  const request = moduleLoaders[routeKey]();
  preloadCache.set(routeKey, request);
  return request;
}

function normalizeRouteKey(pathname: string): RouteKey | null {
  if (pathname.startsWith("/generate")) return "generate";
  if (pathname.startsWith("/backtest")) return "backtest";
  if (pathname.startsWith("/live")) return "live";
  if (pathname.startsWith("/review")) return "review";
  if (pathname.startsWith("/system")) return "system";
  if (pathname.startsWith("/workflow")) return "workflow";
  return null;
}

export function preloadWorkbenchRouteByPath(pathname: string) {
  const routeKey = normalizeRouteKey(pathname);
  if (!routeKey) {
    return Promise.resolve();
  }
  return loadWorkbenchRouteModule(routeKey).then(() => undefined);
}

export function preloadWorkbenchCoreRoutes() {
  return Promise.all([
    loadWorkbenchRouteModule("generate"),
    loadWorkbenchRouteModule("backtest"),
    loadWorkbenchRouteModule("live"),
    loadWorkbenchRouteModule("review"),
    loadWorkbenchRouteModule("workflow"),
  ]).then(() => undefined);
}
