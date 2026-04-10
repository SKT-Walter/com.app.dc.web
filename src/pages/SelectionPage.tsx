import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { postGateway } from "../lib/gatewayClient";
import { NeonSelect } from "../components/NeonSelect";

type SceneCode = "" | "range" | "trend" | "channel";

interface SelectionRow {
  scene: string;
  symbol: string;
  strategyName: string;
}

function normalizeSelectionData(input: unknown): SelectionRow[] {
  if (!input) {
    return [];
  }
  const toRow = (item: unknown): SelectionRow | null => {
    if (!item || typeof item !== "object") {
      return null;
    }
    const row = item as Record<string, unknown>;
    return {
      scene: String(row.scene ?? ""),
      symbol: String(row.symbol ?? ""),
      strategyName: String(row.strategy_name ?? row.strategyName ?? ""),
    };
  };
  if (Array.isArray(input)) {
    return input.map(toRow).filter((x): x is SelectionRow => !!x);
  }
  const single = toRow(input);
  return single ? [single] : [];
}

export function SelectionPage() {
  const [scene, setScene] = useState<SceneCode>("");
  const [symbol, setSymbol] = useState("ETHUSDT");
  const [provider, setProvider] = useState("deepseek");
  const [strategyName, setStrategyName] = useState("binanceRange");
  const [actionMsg, setActionMsg] = useState("");

  const queryMutation = useMutation({
    mutationFn: () =>
      postGateway<{ scene?: string; symbol?: string }, unknown>({
        serverName: "INDSvr",
        method: "dc.ind.scene.selection.query",
        content: {
          scene: scene || undefined,
          symbol: symbol.trim() || undefined,
        },
      }),
    onSuccess: (resp) => setActionMsg(resp.msg || "查询成功"),
    onError: (e: unknown) => setActionMsg(e instanceof Error ? e.message : "查询失败"),
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!scene) {
        throw new Error("更新时 scene 不能为空");
      }
      if (!symbol.trim()) {
        throw new Error("更新时 symbol 不能为空");
      }
      if (!strategyName.trim()) {
        throw new Error("更新时 strategyName 不能为空");
      }
      return postGateway<{ scene: string; symbol: string; strategyName: string }, unknown>({
        serverName: "INDSvr",
        method: "dc.ind.scene.selection.update",
        content: {
          scene,
          symbol: symbol.trim().toUpperCase(),
          strategyName: strategyName.trim(),
        },
      });
    },
    onSuccess: (resp) => {
      setActionMsg(resp.msg || "更新成功");
      queryMutation.mutate();
    },
    onError: (e: unknown) => setActionMsg(e instanceof Error ? e.message : "更新失败"),
  });

  const analyzeMutation = useMutation({
    mutationFn: () =>
      postGateway<{ symbol?: string; scene?: string; provider?: string }, unknown>({
        serverName: "INDSvr",
        method: "dc.ind.scene.analysis",
        content: {
          symbol: symbol.trim() || undefined,
          scene: scene || undefined,
          provider: provider.trim() || undefined,
        },
      }),
    onSuccess: (resp) => setActionMsg(resp.msg || "分析触发成功"),
    onError: (e: unknown) => setActionMsg(e instanceof Error ? e.message : "分析失败"),
  });

  const rows = useMemo(() => normalizeSelectionData(queryMutation.data?.data), [queryMutation.data]);

  return (
    <section className="panel">
      <h2>场景策略选择</h2>
      <p className="lead">联动后端 handler：查询已选策略、手动更新、触发场景分析。</p>

      <div className="form-grid">
        <label>
          scene
          <NeonSelect
            value={scene}
            onChange={(v) => setScene(v as SceneCode)}
            options={[
              { value: "", label: "全部 / 自动", tone: "default" },
              { value: "range", label: "range", tone: "range" },
              { value: "trend", label: "trend", tone: "trend" },
              { value: "channel", label: "channel", tone: "channel" },
            ]}
          />
        </label>

        <label>
          symbol
          <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="如 ETHUSDT" />
        </label>

        <label>
          provider
          <NeonSelect
            value={provider}
            onChange={setProvider}
            options={[
              { value: "deepseek", label: "deepseek", tone: "provider" },
              { value: "chatgpt", label: "chatgpt", tone: "provider" },
            ]}
          />
        </label>

        <label>
          strategyName
          <input value={strategyName} onChange={(e) => setStrategyName(e.target.value)} placeholder="如 binanceRange" />
        </label>
      </div>

      <div className="actions">
        <button className="btn-primary" onClick={() => queryMutation.mutate()} disabled={queryMutation.isPending}>
          查询已选策略
        </button>
        <button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending}>
          手动更新策略
        </button>
        <button onClick={() => analyzeMutation.mutate()} disabled={analyzeMutation.isPending}>
          触发场景分析
        </button>
      </div>

      {actionMsg ? <p className="lead">状态：{actionMsg}</p> : null}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>scene</th>
              <th>symbol</th>
              <th>strategy</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={3}>暂无数据</td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr key={`${row.scene}-${row.symbol}-${index}`}>
                  <td>{row.scene}</td>
                  <td>{row.symbol}</td>
                  <td>{row.strategyName}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {analyzeMutation.data ? (
        <>
          <h3>分析返回</h3>
          <pre>{JSON.stringify(analyzeMutation.data, null, 2)}</pre>
        </>
      ) : null}
    </section>
  );
}