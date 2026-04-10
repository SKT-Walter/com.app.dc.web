import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { postGateway } from "../lib/gatewayClient";
import type { ServerName } from "../types/gateway";

const quickNav = [
  ["/selection", "场景分析"],
  ["/backtest", "回测任务"],
  ["/review", "复盘中心"],
  ["/strategy-generate", "策略生成"],
] as const;

interface CommandDockProps {
  defaultExpanded?: boolean;
}

export function CommandDock({ defaultExpanded = true }: CommandDockProps) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [activeTab, setActiveTab] = useState<"quick" | "gateway">("quick");
  const [serverName, setServerName] = useState<ServerName>("INDSvr");
  const [method, setMethod] = useState("dc.ind.scene.analysis");
  const [contentText, setContentText] = useState('{"provider":"deepseek","text":"15m"}');

  const analyzeMutation = useMutation({
    mutationFn: () =>
      postGateway({
        serverName: "INDSvr",
        method: "dc.ind.scene.analysis",
        content: { provider: "deepseek", text: "15m" },
      }),
  });

  const customMutation = useMutation({
    mutationFn: () =>
      postGateway({
        serverName,
        method,
        content: JSON.parse(contentText || "{}"),
      }),
  });

  const resultText = useMemo(() => {
    const data = customMutation.data ?? analyzeMutation.data;
    if (!data) {
      return "";
    }
    return JSON.stringify(data, null, 2);
  }, [analyzeMutation.data, customMutation.data]);

  return (
    <div className={`command-dock ${expanded ? "expanded" : "collapsed"}`}>
      <div className="dock-head">
        <div className="dock-title-wrap">
          <h3>Command Dock</h3>
          <p>底部统一操作台（快捷动作 + 网关命令）</p>
        </div>
        <div className="dock-head-actions">
          <button onClick={() => setActiveTab("quick")} className={activeTab === "quick" ? "tab-active" : ""}>
            快捷动作
          </button>
          <button onClick={() => setActiveTab("gateway")} className={activeTab === "gateway" ? "tab-active" : ""}>
            网关命令
          </button>
          <button onClick={() => setExpanded((v) => !v)}>{expanded ? "收起" : "展开"}</button>
        </div>
      </div>

      {expanded ? (
        <div className="dock-body">
          {activeTab === "quick" ? (
            <div className="dock-quick">
              <div className="dock-btn-row">
                {quickNav.map(([path, label]) => (
                  <button key={path} onClick={() => navigate(path)}>
                    {label}
                  </button>
                ))}
                <button className="btn-primary" onClick={() => analyzeMutation.mutate()} disabled={analyzeMutation.isPending}>
                  一键触发场景分析
                </button>
              </div>
              {analyzeMutation.data ? <pre>{JSON.stringify(analyzeMutation.data, null, 2)}</pre> : null}
            </div>
          ) : (
            <div className="dock-gateway">
              <div className="dock-form-grid">
                <label>
                  serverName
                  <select value={serverName} onChange={(e) => setServerName(e.target.value as ServerName)}>
                    <option value="INDSvr">INDSvr</option>
                    <option value="SIMSvr">SIMSvr</option>
                    <option value="QuantSvr">QuantSvr</option>
                  </select>
                </label>
                <label>
                  method
                  <input value={method} onChange={(e) => setMethod(e.target.value)} />
                </label>
              </div>
              <label>
                content (JSON)
                <textarea rows={5} value={contentText} onChange={(e) => setContentText(e.target.value)} />
              </label>
              <button className="btn-primary" onClick={() => customMutation.mutate()} disabled={customMutation.isPending}>
                发送 POST
              </button>
              {customMutation.error ? (
                <p className="error">{customMutation.error instanceof Error ? customMutation.error.message : "请求失败"}</p>
              ) : null}
              {resultText ? <pre>{resultText}</pre> : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}