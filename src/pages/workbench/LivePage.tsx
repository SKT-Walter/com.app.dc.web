import { useEffect, useMemo, useState } from "react";
import { fetchLiveSelectionDetail, fetchLiveSelectionList, offlineLiveStrategy, onlineLiveStrategy } from "../../lib/workbenchApi";

type SelectionRow = {
  symbol: string;
  text: string;
  scene: string;
  risk: string;
  strategyName: string;
  strategyVersion: string;
  decision: string;
  reason: string;
  activeLive: any;
  online: boolean;
};

export function WorkbenchLivePage() {
  const [selections, setSelections] = useState<SelectionRow[]>([]);
  const [message, setMessage] = useState("实盘运行页面统一对接 INDSvr live 策略列表和上下线方法。");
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
            activeLive: item.activeLive ?? {},
            online: Boolean(item.online),
          })),
        );
      })
      .catch((error: any) => setMessage(`实盘选择列表获取失败：${error?.message || "unknown error"}`));
  }, []);

  const liveRows = useMemo(() => {
    const seen = new Set<string>();
    return selections
      .filter((row) => row.activeLive && Object.keys(row.activeLive).length > 0)
      .map((row) => {
        const active = row.activeLive;
        return {
          key: `${active.strategyName || row.strategyName}-${active.strategyVersion || row.strategyVersion}-${active.symbolScope || row.symbol}-${active.textScope || row.text}`,
          strategyName: String(active.strategyName ?? row.strategyName ?? ""),
          strategyVersion: String(active.strategyVersion ?? row.strategyVersion ?? ""),
          symbolScope: String(active.symbolScope ?? row.symbol ?? ""),
          textScope: String(active.textScope ?? row.text ?? ""),
          scene: String(active.scene ?? row.scene ?? ""),
          status: String(active.status ?? (row.online ? "ACTIVE" : "OFFLINE")),
        };
      })
      .filter((row) => {
        if (seen.has(row.key)) {
          return false;
        }
        seen.add(row.key);
        return true;
      });
  }, [selections]);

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
      setDetailTitle(`查看详情 - ${symbol} ${text}`);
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

  return (
    <section className="section active">
      <div className="card">
        <h2>当前实盘选择</h2>
        <p className="desc">这里展示每个订阅品种当前为什么被选中，以及当前对应的 live 策略是否已上线。</p>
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
        <p className="desc">这里展示的是 INDSvr 当前 live 策略列表，不再使用 QuantSvr 运行态维度。上下线动作也都针对该 live 列表。</p>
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
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {liveRows.length > 0 ? liveRows.map((row) => (
                <tr key={row.key}>
                  <td>{row.strategyName}</td>
                  <td>{row.strategyVersion}</td>
                  <td>{row.symbolScope}</td>
                  <td>{row.textScope}</td>
                  <td>{row.scene || "-"}</td>
                  <td><span className={`tag ${row.status === "ACTIVE" ? "green" : "orange"}`}>{row.status}</span></td>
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
                      >
                        下线
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={7}>当前没有已上线的 live 策略</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detailTitle ? (
        <div className="card">
          <h2>{detailTitle}</h2>
          <pre className="reason" style={{ whiteSpace: "pre-wrap" }}>{detailContent}</pre>
          <div className="actions">
            <button className="btn light" onClick={() => { setDetailTitle(""); setDetailContent(""); }}>关闭</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
