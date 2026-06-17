import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  exportLiveStrategyBackup,
  fetchDeepSeekSettings,
  fetchTelegramSettings,
  restoreLiveStrategyBackup,
  saveDeepSeekSettings,
  saveTelegramSettings,
  sendTelegramTestMessage,
} from "../../lib/workbenchApi";
import { hasActionPermission } from "../../lib/permission";

type DeepSeekSettings = {
  apiKey: string;
  restartRequired: boolean;
  configFiles: string[];
};

type TelegramSettings = {
  botToken: string;
  botUserName: string;
  groupId: string;
  adminList: string;
  restartRequired: boolean;
  configFiles: string[];
};

const defaultDeepSeekSettings: DeepSeekSettings = {
  apiKey: "sk-1fb069a56a8748ca935968bf64d43433",
  restartRequired: true,
  configFiles: [],
};

const defaultTelegramSettings: TelegramSettings = {
  botToken: "7414774442:AAH5kP-zo1S_AtJ6ivtaX3HnAk4yisEoPPw",
  botUserName: "dc_td_bot",
  groupId: "-1002599230003",
  adminList: "5726353294|5981509117",
  restartRequired: true,
  configFiles: [],
};

function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function WorkbenchSettingsPage() {
  const canSaveConfig = hasActionPermission("system.configSave");
  const canTestConfig = hasActionPermission("system.configTest");
  const canBackupRestore = canSaveConfig || hasActionPermission("live.online");
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const [deepSeek, setDeepSeek] = useState<DeepSeekSettings>(defaultDeepSeekSettings);
  const [telegram, setTelegram] = useState<TelegramSettings>(defaultTelegramSettings);
  const [testMessage, setTestMessage] = useState("系统设置页 Telegram 测试消息");
  const [loading, setLoading] = useState(true);
  const [saveDeepSeekBusy, setSaveDeepSeekBusy] = useState(false);
  const [saveTelegramBusy, setSaveTelegramBusy] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [statusText, setStatusText] = useState("正在加载当前生产配置...");

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      try {
        const [deepSeekResp, telegramResp] = await Promise.all([
          fetchDeepSeekSettings({}),
          fetchTelegramSettings({}),
        ]);
        if (!alive) {
          return;
        }
        setDeepSeek({
          apiKey: String(deepSeekResp?.apiKey ?? defaultDeepSeekSettings.apiKey),
          restartRequired: Boolean(deepSeekResp?.restartRequired ?? true),
          configFiles: Array.isArray(deepSeekResp?.configFiles) ? deepSeekResp.configFiles.map((item: unknown) => String(item)) : [],
        });
        setTelegram({
          botToken: String(telegramResp?.botToken ?? defaultTelegramSettings.botToken),
          botUserName: String(telegramResp?.botUserName ?? defaultTelegramSettings.botUserName),
          groupId: String(telegramResp?.groupId ?? defaultTelegramSettings.groupId),
          adminList: String(telegramResp?.adminList ?? defaultTelegramSettings.adminList),
          restartRequired: Boolean(telegramResp?.restartRequired ?? true),
          configFiles: Array.isArray(telegramResp?.configFiles) ? telegramResp.configFiles.map((item: unknown) => String(item)) : [],
        });
        setStatusText("已读取当前服务配置。保存后需要重启对应服务才会生效。");
      } catch (error) {
        if (!alive) {
          return;
        }
        setStatusText(`加载配置失败，先显示默认生产值：${error instanceof Error ? error.message : "未知错误"}`);
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, []);

  const handleSaveDeepSeek = async () => {
    if (!canSaveConfig) {
      setStatusText("当前账号没有 system.configSave 权限。");
      return;
    }
    setSaveDeepSeekBusy(true);
    try {
      const response = await saveDeepSeekSettings({
        apiKey: deepSeek.apiKey,
      });
      setDeepSeek((current) => ({
        ...current,
        configFiles: Array.isArray(response?.updatedFiles) ? response.updatedFiles.map((item: unknown) => String(item)) : current.configFiles,
      }));
      setStatusText("DeepSeek 配置已写入 application.properties，重启 INDSvr 后生效。");
    } catch (error) {
      setStatusText(`保存 DeepSeek 配置失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      setSaveDeepSeekBusy(false);
    }
  };

  const handleSaveTelegram = async () => {
    if (!canSaveConfig) {
      setStatusText("当前账号没有 system.configSave 权限。");
      return;
    }
    setSaveTelegramBusy(true);
    try {
      const response = await saveTelegramSettings({
        botToken: telegram.botToken,
        botUserName: telegram.botUserName,
        groupId: telegram.groupId,
        adminList: telegram.adminList,
      });
      setTelegram((current) => ({
        ...current,
        configFiles: Array.isArray(response?.updatedFiles) ? response.updatedFiles.map((item: unknown) => String(item)) : current.configFiles,
      }));
      setStatusText("Telegram 配置已写入 application.properties，重启 QuantSvr 后生效。");
    } catch (error) {
      setStatusText(`保存 Telegram 配置失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      setSaveTelegramBusy(false);
    }
  };

  const handleSendTelegramTest = async () => {
    if (!canTestConfig) {
      setStatusText("当前账号没有 system.configTest 权限。");
      return;
    }
    setSendBusy(true);
    try {
      await sendTelegramTestMessage({
        botToken: telegram.botToken,
        groupId: telegram.groupId,
        message: testMessage,
      });
      setStatusText("Telegram 测试消息已发送。");
    } catch (error) {
      setStatusText(`发送 Telegram 测试消息失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      setSendBusy(false);
    }
  };

  const handleExportBackup = async () => {
    if (!canBackupRestore) {
      setStatusText("当前账号没有策略备份权限。");
      return;
    }
    setBackupBusy(true);
    try {
      const response = await exportLiveStrategyBackup({
        scope: "live_only",
        limit: 2000,
        releaseEventLimit: 2000,
      });
      const fileName = String(response?.fileName ?? "").trim() || `strategy-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const packageData = response?.packageData ?? {};
      const summary = response?.summary ?? {};
      downloadJson(fileName, packageData);
      setStatusText(
        `策略包已导出：registry ${Number(summary?.registryCount ?? 0)} 条，candidate ${Number(summary?.candidateCount ?? 0)} 条，release event ${Number(summary?.releaseEventCount ?? 0)} 条。`,
      );
    } catch (error) {
      setStatusText(`策略包导出失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (!canBackupRestore) {
      setStatusText("当前账号没有策略恢复权限。");
      event.target.value = "";
      return;
    }
    setRestoreBusy(true);
    try {
      const text = await file.text();
      const packageData = JSON.parse(text) as Record<string, unknown>;
      const response = await restoreLiveStrategyBackup({
        packageData,
        restoreTarget: "live_registry",
        replaceActiveConflict: true,
        restoreCandidates: true,
        restoreReleaseEvents: false,
      });
      setStatusText(
        `策略包恢复完成：registry 新增 ${Number(response?.insertedRegistryCount ?? 0)}，candidate 新增 ${Number(response?.insertedCandidateCount ?? 0)}，失败 ${Number(response?.failureCount ?? 0)}。`,
      );
    } catch (error) {
      setStatusText(`策略包恢复失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      event.target.value = "";
      setRestoreBusy(false);
    }
  };

  return (
    <section className="settings-page">
      <div className="guide">
        这个页面现在只保留三件事：维护 INDSvr 的 DeepSeek Key、维护 QuantSvr 的 Telegram 配置，以及做实盘策略包备份 / 恢复。所有配置保存后都需要重启对应服务才会生效。
      </div>

      <div className="grid settings-metrics-grid">
        <article className="metric">
          <div className="label">DeepSeek</div>
          <div className="num">INDSvr</div>
          <div className="hint">{deepSeek.restartRequired ? "保存后重启生效" : "即时生效"}</div>
        </article>
        <article className="metric">
          <div className="label">Telegram</div>
          <div className="num">QuantSvr</div>
          <div className="hint">{telegram.restartRequired ? "保存后重启生效" : "即时生效"}</div>
        </article>
        <article className="metric">
          <div className="label">页面状态</div>
          <div className="num">{loading ? "加载中" : "已就绪"}</div>
          <div className="hint">当前按生产配置维护</div>
        </article>
      </div>

      <div className="settings-section-grid">
        <article className="card settings-panel">
          <div className="settings-card-head">
            <div>
              <h2>DeepSeek 配置</h2>
              <p className="desc">只维护 INDSVR_DEEPSEEK_API_KEY，对应 INDSvr 的 `deepseek.api.key`。</p>
            </div>
            <span className="tag blue">INDSvr</span>
          </div>
          <div className="form settings-form">
            <div className="field">
              <label>INDSVR_DEEPSEEK_API_KEY</label>
              <input
                value={deepSeek.apiKey}
                onChange={(event) => setDeepSeek((current) => ({ ...current, apiKey: event.target.value }))}
                placeholder="输入 DeepSeek API Key"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>配置文件</label>
              <textarea value={deepSeek.configFiles.join("\n") || "config/application.properties"} readOnly rows={3} />
            </div>
          </div>
          <div className="actions">
            <button type="button" className="btn primary" onClick={handleSaveDeepSeek} disabled={!canSaveConfig || saveDeepSeekBusy}>
              {saveDeepSeekBusy ? "保存中..." : "保存 DeepSeek 配置"}
            </button>
          </div>
        </article>

        <article className="card settings-panel">
          <div className="settings-card-head">
            <div>
              <h2>Telegram 通知</h2>
              <p className="desc">维护 QuantSvr 的 bot token、bot 用户名、群组 ID 和管理员列表。保存时会一并启用 `enableBot=true`。</p>
            </div>
            <span className="tag purple">QuantSvr</span>
          </div>
          <div className="form settings-form">
            <div className="field">
              <label>QUANTSVR_BOT_TOKEN</label>
              <input
                value={telegram.botToken}
                onChange={(event) => setTelegram((current) => ({ ...current, botToken: event.target.value }))}
                placeholder="输入 Telegram Bot Token"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>QUANTSVR_BOT_USERNAME</label>
              <input
                value={telegram.botUserName}
                onChange={(event) => setTelegram((current) => ({ ...current, botUserName: event.target.value }))}
                placeholder="输入 Bot 用户名"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>QUANTSVR_BOT_GROUP_ID</label>
              <input
                value={telegram.groupId}
                onChange={(event) => setTelegram((current) => ({ ...current, groupId: event.target.value }))}
                placeholder="输入群组 ID"
                disabled={!canSaveConfig && !canTestConfig}
              />
            </div>
            <div className="field">
              <label>QUANTSVR_BOT_ADMIN_LIST</label>
              <input
                value={telegram.adminList}
                onChange={(event) => setTelegram((current) => ({ ...current, adminList: event.target.value }))}
                placeholder="例如 5726353294|5981509117"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>测试消息</label>
              <textarea
                value={testMessage}
                onChange={(event) => setTestMessage(event.target.value)}
                rows={4}
                placeholder="输入要发送到群里的测试消息"
                disabled={!canTestConfig}
              />
            </div>
            <div className="field">
              <label>配置文件</label>
              <textarea value={telegram.configFiles.join("\n") || "config/application.properties"} readOnly rows={3} />
            </div>
          </div>
          <div className="actions">
            <button type="button" className="btn light" onClick={handleSendTelegramTest} disabled={!canTestConfig || sendBusy}>
              {sendBusy ? "发送中..." : "发送群测试消息"}
            </button>
            <button type="button" className="btn primary" onClick={handleSaveTelegram} disabled={!canSaveConfig || saveTelegramBusy}>
              {saveTelegramBusy ? "保存中..." : "保存 Telegram 配置"}
            </button>
          </div>
        </article>
      </div>

      <article className="card">
        <div className="settings-card-head">
          <div>
            <h2>策略备份 / 恢复</h2>
            <p className="desc">导出当前 live registry、candidate 和相关发布记录，或者从策略包恢复实盘策略库。</p>
          </div>
          <span className={`tag ${canBackupRestore ? "green" : "orange"}`}>{canBackupRestore ? "已接入" : "当前账号只读"}</span>
        </div>
        <div className="settings-backup-grid">
          <div className="settings-backup-card">
            <strong>导出策略包</strong>
            <p>适合做迁移前快照，也适合在实盘策略库调整前先做一份备份。</p>
            <button type="button" className="btn primary" onClick={handleExportBackup} disabled={!canBackupRestore || backupBusy}>
              {backupBusy ? "导出中..." : "导出策略包"}
            </button>
          </div>
          <div className="settings-backup-card">
            <strong>恢复策略包</strong>
            <p>从已导出的策略包恢复 live registry 和 candidate。恢复后同样按现有流程继续运行。</p>
            <button type="button" className="btn light" onClick={() => backupFileInputRef.current?.click()} disabled={!canBackupRestore || restoreBusy}>
              {restoreBusy ? "恢复中..." : "恢复策略包"}
            </button>
            <input ref={backupFileInputRef} type="file" accept="application/json" className="settings-hidden-input" onChange={handleRestoreBackup} />
          </div>
        </div>
      </article>

      <div className="settings-status-bar">
        <strong>当前状态</strong>
        <span>{statusText}</span>
      </div>
    </section>
  );
}
