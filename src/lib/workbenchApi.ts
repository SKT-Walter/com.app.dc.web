import { postGateway } from "./gatewayClient";

export const workbenchMethods = {
  generationCreate: { serverName: "INDSvr", method: "dc.ind.strategy.candidate.generate" },
  generationList: { serverName: "INDSvr", method: "dc.ind.workbench.generation.list.query" },
  generationDetail: { serverName: "INDSvr", method: "dc.ind.workbench.generation.detail.query" },
  generationPrompt: { serverName: "INDSvr", method: "dc.ind.workbench.generation.prompt.query" },
  generationResponse: { serverName: "INDSvr", method: "dc.ind.workbench.generation.response.query" },

  backtestCreate: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.create" },
  backtestList: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.list.query" },
  backtestDetail: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.detail.query" },
  backtestReport: { serverName: "SIMSvr", method: "dc.sim.workbench.backtest.report.query" },
  publishRecordList: { serverName: "SIMSvr", method: "dc.sim.workbench.publish.record.list.query" },

  liveSelectionList: { serverName: "INDSvr", method: "dc.ind.workbench.live.selection.list.query" },
  liveSelectionDetail: { serverName: "INDSvr", method: "dc.ind.workbench.live.selection.detail.query" },
  liveStrategyOnline: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.online" },
  liveStrategyOffline: { serverName: "INDSvr", method: "dc.ind.workbench.live.strategy.offline" },
  runningStrategyList: { serverName: "QuantSvr", method: "dc.quant.workbench.live.strategy.list.query" },

  reviewDailyList: { serverName: "BatchSvr", method: "dc.batch.workbench.review.daily.list.query" },
  reviewDailyDetail: { serverName: "BatchSvr", method: "dc.batch.workbench.review.daily.detail.query" },
  reviewYesterday: { serverName: "BatchSvr", method: "dc.batch.workbench.review.system.yesterday.query" },
  reviewRuntime: { serverName: "BatchSvr", method: "dc.batch.workbench.review.system.runtime.query" },

  systemOverview: { serverName: "BatchSvr", method: "dc.batch.workbench.system.overview.query" },
  systemErrorList: { serverName: "BatchSvr", method: "dc.batch.workbench.system.error.list.query" },
  systemErrorDetail: { serverName: "BatchSvr", method: "dc.batch.workbench.system.error.detail.query" },
  systemErrorFile: { serverName: "BatchSvr", method: "dc.batch.workbench.system.error.file.query" },
} as const;

export async function postWorkbench<TReq extends object, TResp>(key: keyof typeof workbenchMethods, content: TReq) {
  const def = workbenchMethods[key];
  return postGateway<TReq, TResp>({
    serverName: def.serverName,
    method: def.method,
    content,
  });
}
