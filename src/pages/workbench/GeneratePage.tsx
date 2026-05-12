import { useEffect, useMemo, useState } from "react";
import { createGeneration, fetchGenerationDetail, fetchGenerationList, fetchGenerationPrompt, fetchGenerationResponse } from "../../lib/workbenchApi";
import { generationTasks } from "../../lib/workbenchMockData";

type GenerationRow = {
  submitTime: string;
  taskId: string;
  strategyName: string;
  scene: string;
  text: string;
  symbol: string;
  provider: string;
  duration: string;
  tokens: string;
  status: string;
  backtestTaskId: string;
  failureReason?: string;
};

const today = new Date().toISOString().slice(0, 10);

export function WorkbenchGeneratePage() {
  const [rows, setRows] = useState<GenerationRow[]>(generationTasks as GenerationRow[]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("当前优先走真实 GW method，接口不可用时自动回落到 mock 数据。");
  const [modalTitle, setModalTitle] = useState("");
  const [modalContent, setModalContent] = useState("");
  const [strategyName, setStrategyName] = useState("ema_pullback_v1");
  const [scene, setScene] = useState("trend");
  const [text, setText] = useState("15m");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [description, setDescription] = useState("EMA20 大于 EMA60 时只做多，回踩 EMA20 后重新收阳产生开多信号；EMA20 小于 EMA60 时只做空。");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchGenerationList({ date: today, limit: 50 })
      .then((data) => {
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length <= 0) {
          setMessage("生成列表暂时为空，页面先展示 mock 兜底数据。");
          return;
        }
        setRows(
          items.map((item: any) => ({
            submitTime: item.submitTime || item.createTime || "",
            taskId: item.taskId || item.id || "",
            strategyName: item.strategyName || "",
            scene: item.scene || "",
            text: item.text || "",
            symbol: item.symbol || "",
            provider: item.provider || "",
            duration: item.durationMs ? `${item.durationMs}ms` : "",
            tokens: String(item.totalTokens ?? ""),
            status: item.status || "",
            backtestTaskId: item.backtestTaskId || "",
            failureReason: item.failureReason || "",
          })),
        );
        setMessage("已切换到真实生成任务列表。");
      })
      .catch(() => {
        if (!cancelled) {
          setMessage("真实生成接口暂不可用，已回落到 mock 数据。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = useMemo(() => {
    const total = rows.length;
    const success = rows.filter((row) => String(row.status).toUpperCase().includes("SUCCESS") || row.status === "成功").length;
    const failed = rows.filter((row) => String(row.status).toUpperCase().includes("FAILED") || row.status === "失败").length;
    const running = Math.max(0, total - success - failed);
    return [
      { label: "今日生成任务", value: String(total) },
      { label: "生成成功", value: String(success) },
      { label: "生成失败", value: String(failed) },
      { label: "处理中", value: String(running) },
    ];
  }, [rows]);

  async function openPrompt(taskId: string) {
    try {
      const data = await fetchGenerationPrompt({ taskId });
      setModalTitle(`Prompt - ${taskId}`);
      setModalContent(JSON.stringify(data, null, 2));
    } catch {
      setModalTitle(`Prompt - ${taskId}`);
      setModalContent("暂时拿不到真实 Prompt，后端发布后这里会展示 generation prompt 明细。");
    }
  }

  async function openResponse(taskId: string) {
    try {
      const data = await fetchGenerationResponse({ taskId });
      setModalTitle(`Response - ${taskId}`);
      setModalContent(JSON.stringify(data, null, 2));
    } catch {
      setModalTitle(`Response - ${taskId}`);
      setModalContent("暂时拿不到真实 Response，后端发布后这里会展示模型输出和失败原因。");
    }
  }

  async function openDetail(taskId: string) {
    try {
      const data = await fetchGenerationDetail({ taskId });
      setModalTitle(`Task Detail - ${taskId}`);
      setModalContent(JSON.stringify(data, null, 2));
    } catch {
      setModalTitle(`Task Detail - ${taskId}`);
      setModalContent("暂时拿不到真实任务详情。");
    }
  }

  async function handleCreate() {
    setMessage("正在提交生成任务...");
    try {
      await createGeneration({
        sourceType: "MANUAL",
        scene,
        description,
        strategyName,
        provider: "deepseek",
        generationEngine: "full_java",
        payload: {
          symbols: symbol,
          text,
          beginDate: "2026-04-01",
          endDate: "2026-05-11",
        },
      });
      setMessage("生成任务已提交，稍后刷新任务列表。");
    } catch (error: any) {
      setMessage(`生成接口暂不可用，当前先保留前端联调壳。${error?.message ? ` ${error.message}` : ""}`);
    }
  }

  return (
    <section className="section active">
      <div className="grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="metric">
            <div className="label">{metric.label}</div>
            <div className="num">{metric.value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>策略生成并回测</h2>
        <p className="desc">页面样式按 v20，数据优先对接 INDSvr 工作台方法。</p>
        <div className="guide">{message}</div>
        <div className="form">
          <div className="field">
            <label>策略名称</label>
            <input value={strategyName} onChange={(e) => setStrategyName(e.target.value)} />
          </div>
          <div className="field">
            <label>策略场景</label>
            <select value={scene} onChange={(e) => setScene(e.target.value)}>
              <option value="trend">趋势 trend</option>
              <option value="range">震荡 range</option>
              <option value="channel">通道 channel</option>
            </select>
          </div>
          <div className="field">
            <label>K 线频率</label>
            <select value={text} onChange={(e) => setText(e.target.value)}>
              <option value="15m">15m</option>
              <option value="5m">5m</option>
              <option value="1h">1h</option>
            </select>
          </div>
          <div className="field">
            <label>交易品种</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              <option value="BTCUSDT">BTCUSDT</option>
              <option value="ETHUSDT">ETHUSDT</option>
              <option value="SOLUSDT">SOLUSDT</option>
            </select>
          </div>
          <div className="field wide">
            <label>策略逻辑描述</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </div>
        <div className="actions">
          <button className="btn success" onClick={handleCreate}>
            策略生成并回测
          </button>
          <button className="btn light" onClick={() => setDescription("")}>
            清空
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <div className="tab active">当天提交的生成任务</div>
        </div>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>提交时间</th>
                <th>任务 ID</th>
                <th>策略名称</th>
                <th>场景</th>
                <th>频率</th>
                <th>品种</th>
                <th>模型</th>
                <th>耗时</th>
                <th>Token</th>
                <th>任务状态</th>
                <th>回测任务</th>
                <th>Prompt/响应</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.taskId}>
                  <td>{row.submitTime}</td>
                  <td>{row.taskId}</td>
                  <td>{row.strategyName}</td>
                  <td>{row.scene}</td>
                  <td>{row.text}</td>
                  <td>{row.symbol}</td>
                  <td>
                    <span className={`tag ${String(row.status).toUpperCase().includes("FAIL") ? "red" : "green"}`}>{row.provider || "-"}</span>
                  </td>
                  <td>{row.duration}</td>
                  <td>{row.tokens}</td>
                  <td>
                    <span className={`tag ${String(row.status).toUpperCase().includes("FAIL") ? "red" : "green"}`}>{row.status}</span>
                  </td>
                  <td>{row.backtestTaskId || "-"}</td>
                  <td>
                    <button className="btn light" onClick={() => openPrompt(row.taskId)}>
                      Prompt
                    </button>{" "}
                    <button className="btn light" onClick={() => openResponse(row.taskId)}>
                      响应
                    </button>
                  </td>
                  <td>
                    <button className="btn primary" onClick={() => openDetail(row.taskId)}>
                      详情
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={13}>暂无生成任务</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalTitle && (
        <div className="card">
          <h2>{modalTitle}</h2>
          <pre className="reason" style={{ whiteSpace: "pre-wrap" }}>
            {modalContent}
          </pre>
          <div className="actions">
            <button
              className="btn light"
              onClick={() => {
                setModalTitle("");
                setModalContent("");
              }}
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
