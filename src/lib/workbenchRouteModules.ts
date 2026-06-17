type LazyModule<T> = Promise<{ default: T }>;
import { resolveWorkbenchNav, type WorkbenchRouteKey } from "./workbenchNav";

const moduleLoaders: Record<WorkbenchRouteKey, () => LazyModule<any>> = {
  layout: () => import("../layout/AppLayout").then((module) => ({ default: module.AppLayout })),
  generate: () => import("../pages/workbench/GeneratePage").then((module) => ({ default: module.WorkbenchGeneratePage })),
  backtest: () => import("../pages/workbench/BacktestPage").then((module) => ({ default: module.WorkbenchBacktestPage })),
  live: () => import("../pages/workbench/LivePage").then((module) => ({ default: module.WorkbenchLivePage })),
  review: () => import("../pages/workbench/ReviewPage").then((module) => ({ default: module.WorkbenchReviewPage })),
  system: () => import("../pages/workbench/SystemPage").then((module) => ({ default: module.WorkbenchSystemPage })),
  settings: () => import("../pages/workbench/SettingsPage").then((module) => ({ default: module.WorkbenchSettingsPage })),
  workflow: () => import("../pages/workbench/WorkflowPage").then((module) => ({ default: module.WorkbenchWorkflowPage })),
};

const preloadCache = new Map<WorkbenchRouteKey, LazyModule<any>>();

export function loadWorkbenchRouteModule(routeKey: WorkbenchRouteKey): LazyModule<any> {
  const cached = preloadCache.get(routeKey);
  if (cached) {
    return cached;
  }
  const request = moduleLoaders[routeKey]();
  preloadCache.set(routeKey, request);
  return request;
}

function normalizeRouteKey(pathname: string): WorkbenchRouteKey | null {
  return resolveWorkbenchNav(pathname)?.routeKey ?? null;
}

export function preloadWorkbenchRouteByPath(pathname: string) {
  const routeKey = normalizeRouteKey(pathname);
  if (!routeKey) {
    return Promise.resolve();
  }
  return loadWorkbenchRouteModule(routeKey).then(() => undefined);
}

export function preloadWorkbenchCoreRoutes(routeKeys?: Array<Exclude<WorkbenchRouteKey, "layout">>) {
  const targets = routeKeys && routeKeys.length > 0
    ? routeKeys
    : (["generate", "backtest", "live", "review", "settings", "workflow"] as Array<Exclude<WorkbenchRouteKey, "layout">>);
  return Promise.all(targets.map((routeKey) => loadWorkbenchRouteModule(routeKey))).then(() => undefined);
}
