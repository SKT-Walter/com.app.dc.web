import { useEffect, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import {
  fetchLiveSelectionDetail,
  fetchLiveSelectionList,
  fetchLiveStrategyList,
  offlineLiveStrategy,
  onlineLiveStrategy,
} from "../../lib/workbenchApi";

type SelectionRow = {
  symbol: string;
  text: string;
  scene: string;
  risk: string;
  strategyName: string;
  strategyVersion: string;
  decision: string;
  reason: string;
  online: boolean;
};

type LiveStrategyRow = {
  id: string;
  strategyName: string;
  strategyVersion: string;
  symbolScope: string;
  textScope: string;
  scene: string;
  status: string;
  effectiveTime: string;
  retireTime: string;
  source: string;
};

export function WorkbenchLivePage() {
  const [selections, setSelections] = useState<SelectionRow[]>([]);
  const [liveRows, setLiveRows] = useState<LiveStrategyRow[]>([]);
  const [message, setMessage] = useState("实盘运行页面统一对接 INDSvr 的 live 选择与 live registry 接口。");
  const [detailTitle, setDetailTitle] = useState("");
  const [detailContent, setDetailContent] = useState("");

  useEffect(() => {
    fetchLiveSelectionList({ text: "15m", limit: 50 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setSelections(
          items.map((item: any) => ({
            symbol: String(item.symbol ?? ""),
            text: String(item.text ?? ""),
            scene: String(item.sceneAnalysis?.scene ?? item.scene ?? ""),
            risk: String(item.sceneAnalysis?.riskLevel ?? item.sceneAnalysis?.risk ?? ""),
            strategyName: String(item.selection?.strategyName ?? ""),
            strategyVersion: String(item.selection?.strategyVersion ?? ""),
            decision: String(item.selection?.decision ?? ""),
            reason: String(item.selection?.reason ?? item.sceneAnalysis?.reason ?? ""),
            online: Boolean(item.online),
          })),
        );
      })
      .catch((error: any) => setMessage(`当前实盘选择列表获取失败：${error?.message || "unknown error"}`));

    fetchLiveStrategyList({ limit: 100 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setLiveRows(
          items.map((item: any) => ({
            id: String(item.id ?? ""),
            strategyName: String(item.strategyName ?? ""),
            strategyVersion: String(item.strategyVersion ?? ""),
            symbolScope: String(item.symbolScope ?? ""),
            textScope: String(item.textScope ?? ""),
            scene: String(item.scene ?? ""),
            status: String(item.status ?? ""),
            effectiveTime: String(item.effectiveTime ?? ""),
            retireTime: String(item.retireTime ?? ""),
            source: String(item.source ?? ""),
          })),
        );
      })
      .catch((error: any) => setMessage(`当前运行实盘策略获取失败：${error?.message || "unknown error"}`));
  }, []);

  async function openSelectionDetail(symbol: string, text: string) {
    try {
      const data = await fetchLiveSelectionDetail({ symbol, text });
      const lines = [
        `symbol: ${symbol}`,
        `text: ${text}`,
        `scene: ${data?.sceneAnalysis?.scene ?? "-"}`,
        `risk: ${data?.sceneAnalysis?.riskLevel ?? data?.sceneAnalysis?.risk ?? "-"}`,
        `strategy: ${data?.selection?.strategyName ?? "-"} ${data?.selection?.strategyVersion ?? ""}`.trim(),
        `decision: ${data?.selection?.decision ?? "-"}`,
        "",
        "selection reason:",
        String(data?.selection?.reason ?? data?.sceneAnalysis?.reason ?? "-"),
      ];
      setDetailTitle(`当前实盘选择详情 - ${symbol} ${text}`);
      setDetailContent(lines.join("\n"));
    } catch (error: any) {
      setMessage(`实盘选择详情获取失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleOnline(row: { strategyName: string; strategyVersion: string; symbol: string; text: string }) {
    try {
      await onlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbol,
        text: row.text,
      });
      setMessage(`已提交上线请求：${row.symbol} ${row.text} ${row.strategyName} ${row.strategyVersion}`);
    } catch (error: any) {
      setMessage(`上线失败：${error?.message || "unknown error"}`);
    }
  }

  async function handleOffline(row: { strategyName: string; strategyVersion: string; symbol: string; text: string }) {
    try {
      await offlineLiveStrategy({
        strategyName: row.strategyName,
        strategyVersion: row.strategyVersion,
        symbol: row.symbol,
        text: row.text,
      });
      setMessage(`已提交下线请求：${row.symbol} ${row.text} ${row.strategyName} ${row.strategyVersion}`);
    } catch (error: any) {
      setMessage(`下线失败：${error?.message || "unknown error"}`);
    }
  }

  function closeModal() {
    setDetailTitle("");
    setDetailContent("");
  }

  return (
    <section className="section active">
      <div className="card">
        <h2>当前实盘选择</h2>
        <p className="desc">这里展示每个订阅品种当前为什么被选中，以及对应策略是否已经进入 live。查看详情会以弹出框展示。</p>
        <div className="guide">{message}</div>
        <div className="live-list">
          {selections.map((row) => (
            <article key={`${row.symbol}-${row.text}`} className="live-item">
              <div className="live-head">
                <div>
                  <div className="live-title">{row.symbol}</div>
                  <div className="live-sub">{row.text} / {row.scene || "未识别场景"}</div>
                </div>
                <div className="strategy-row-actions">
                  <button className="btn light" onClick={() => openSelectionDetail(row.symbol, row.text)}>查看详情</button>
                  <button className="btn success" onClick={() => handleOnline(row)} disabled={!row.strategyName}>上线</button>
                  <button className="btn danger" onClick={() => handleOffline(row)} disabled={!row.strategyName}>下线</button>
                </div>
              </div>
              <div className="live-grid">
                <div className="live-block">
                  <h4>场景选择</h4>
                  <div className="kv"><span>当前场景</span><b>{row.scene || "-"}</b></div>
                  <div className="kv"><span>风险</span><b>{row.risk || "-"}</b></div>
                </div>
                <div className="live-block">
                  <h4>策略选择</h4>
                  <div className="kv"><span>策略</span><b>{[row.strategyName, row.strategyVersion].filter(Boolean).join(" ") || "-"}</b></div>
                  <div className="kv"><span>动作</span><b>{row.decision || "-"}</b></div>
                </div>
                <div className="live-block">
                  <h4>选择原因</h4>
                  <div className="reason">{row.reason || "-"}</div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>当前运行实盘策略</h2>
        <p className="desc">这里直接展示 `strategy_live_registry` 的数据，已上线和已下线的策略都会列出来。</p>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>策略</th>
                <th>版本</th>
                <th>品种范围</th>
                <th>频率范围</th>
                <th>场景</th>
                <th>状态</th>
                <th>生效时间</th>
                <th>下线时间</th>
                <th>来源</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {liveRows.length > 0 ? liveRows.map((row) => (
                <tr key={row.id || `${row.strategyName}-${row.strategyVersion}-${row.symbolScope}-${row.effectiveTime}`}>
                  <td>{row.strategyName}</td>
                  <td>{row.strategyVersion}</td>
                  <td>{row.symbolScope}</td>
                  <td>{row.textScope}</td>
                  <td>{row.scene || "-"}</td>
                  <td><span className={`tag ${row.status === "ACTIVE" ? "green" : "orange"}`}>{row.status}</span></td>
                  <td>{row.effectiveTime || "-"}</td>
                  <td>{row.retireTime || "-"}</td>
                  <td>{row.source || "-"}</td>
                  <td>
                    <div className="strategy-row-actions">
                      <button
                        className="btn danger"
                        onClick={() => handleOffline({
                          strategyName: row.strategyName,
                          strategyVersion: row.strategyVersion,
                          symbol: row.symbolScope,
                          text: row.textScope,
                        })}
                        disabled={row.status !== "ACTIVE"}
                      >
                        下线
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={10}>当前没有 live registry 记录</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WorkbenchModal open={Boolean(detailTitle)} title={detailTitle} width="large" onClose={closeModal}>
        <pre className="reason" style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{detailContent}</pre>
      </WorkbenchModal>
    </section>
  );
}
