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
};

type TelegramSettings = {
  botToken: string;
  botUserName: string;
  groupId: string;
  adminList: string;
  restartRequired: boolean;
};

type StrategyBackupSummary = {
  fileName: string;
  fileSizeText: string;
  downloadMode: string;
  serverFilePath: string;
  registryCount: number;
  activeCount: number;
  offlineCount: number;
  candidateCount: number;
  releaseEventCount: number;
  embeddedSourceCount: number;
  embeddedJarCount: number;
};

type StrategyRestoreSummary = {
  packageVersion: string;
  packageType: string;
  packageRegistryCount: number;
  packageCandidateCount: number;
  packageReleaseEventCount: number;
  packageEmbeddedSourceCount: number;
  packageEmbeddedJarCount: number;
  insertedRegistryCount: number;
  skippedRegistryCount: number;
  replacedActiveCount: number;
  insertedCandidateCount: number;
  skippedCandidateCount: number;
  insertedReleaseEventCount: number;
  skippedReleaseEventCount: number;
  restoredArtifactCount: number;
  failureCount: number;
};

const defaultDeepSeekSettings: DeepSeekSettings = {
  apiKey: "",
  restartRequired: true,
};

const defaultTelegramSettings: TelegramSettings = {
  botToken: "",
  botUserName: "",
  groupId: "",
  adminList: "",
  restartRequired: true,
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

function formatSize(bytes: unknown) {
  const value = Number(bytes ?? 0);
  if (!Number.isFinite(value) || value <= 0) {
    return "0 B";
  }
  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

function toNumber(value: unknown) {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function readBackupSummary(source: any, fallback: Partial<StrategyBackupSummary> = {}): StrategyBackupSummary {
  const summary = source?.summary ?? {};
  return {
    fileName: String(fallback.fileName ?? source?.fileName ?? "").trim(),
    fileSizeText: String(fallback.fileSizeText ?? "").trim(),
    downloadMode: String(fallback.downloadMode ?? source?.downloadMode ?? "").trim(),
    serverFilePath: String(fallback.serverFilePath ?? source?.serverFilePath ?? "").trim(),
    registryCount: toNumber(summary?.registryCount),
    activeCount: toNumber(summary?.activeCount),
    offlineCount: toNumber(summary?.offlineCount),
    candidateCount: toNumber(summary?.candidateCount),
    releaseEventCount: toNumber(summary?.releaseEventCount),
    embeddedSourceCount: toNumber(summary?.embeddedSourceCount),
    embeddedJarCount: toNumber(summary?.embeddedJarCount),
  };
}

function readRestoreSummary(packageData: any, response: any): StrategyRestoreSummary {
  const summary = packageData?.summary ?? {};
  return {
    packageVersion: String(response?.packageVersion ?? packageData?.packageVersion ?? "").trim(),
    packageType: String(response?.packageType ?? packageData?.packageType ?? "").trim(),
    packageRegistryCount: toNumber(summary?.registryCount),
    packageCandidateCount: toNumber(summary?.candidateCount),
    packageReleaseEventCount: toNumber(summary?.releaseEventCount),
    packageEmbeddedSourceCount: toNumber(summary?.embeddedSourceCount),
    packageEmbeddedJarCount: toNumber(summary?.embeddedJarCount),
    insertedRegistryCount: toNumber(response?.insertedRegistryCount),
    skippedRegistryCount: toNumber(response?.skippedRegistryCount),
    replacedActiveCount: toNumber(response?.replacedActiveCount),
    insertedCandidateCount: toNumber(response?.insertedCandidateCount),
    skippedCandidateCount: toNumber(response?.skippedCandidateCount),
    insertedReleaseEventCount: toNumber(response?.insertedReleaseEventCount),
    skippedReleaseEventCount: toNumber(response?.skippedReleaseEventCount),
    restoredArtifactCount: toNumber(response?.restoredArtifactCount),
    failureCount: toNumber(response?.failureCount),
  };
}

function backupIntegrityText(summary: StrategyBackupSummary | null) {
  if (!summary) {
    return "导出后会在这里显示这份策略包是否足够迁移到新环境。";
  }
  if (summary.activeCount <= 0) {
    return "这份策略包里没有 active 实盘策略。";
  }
  if (summary.embeddedJarCount >= summary.activeCount) {
    return "这份策略包已覆盖全部 active 实盘策略的 jar，适合作为新环境迁移底包。";
  }
  if (summary.embeddedSourceCount >= summary.activeCount) {
    return "源码覆盖已达到 active 实盘策略数量，但 jar 未全量覆盖，新环境恢复后还需要补校验。";
  }
  return "这份策略包只覆盖了部分策略资产，建议继续补齐 jar/source 后再作为正式灾备包。";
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
  const [lastBackupSummary, setLastBackupSummary] = useState<StrategyBackupSummary | null>(null);
  const [lastRestoreSummary, setLastRestoreSummary] = useState<StrategyRestoreSummary | null>(null);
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
        });
        setTelegram({
          botToken: String(telegramResp?.botToken ?? defaultTelegramSettings.botToken),
          botUserName: String(telegramResp?.botUserName ?? defaultTelegramSettings.botUserName),
          groupId: String(telegramResp?.groupId ?? defaultTelegramSettings.groupId),
          adminList: String(telegramResp?.adminList ?? defaultTelegramSettings.adminList),
          restartRequired: Boolean(telegramResp?.restartRequired ?? true),
        });
        setStatusText("已读取当前服务配置，保存后需要重启对应服务才会生效。");
      } catch (error) {
        if (!alive) {
          return;
        }
        setStatusText(`加载配置失败，先显示默认值：${error instanceof Error ? error.message : "未知错误"}`);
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
      await saveDeepSeekSettings({
        apiKey: deepSeek.apiKey,
      });
      setStatusText("DeepSeek 配置已保存，重启 INDSvr 后生效。");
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
      await saveTelegramSettings({
        botToken: telegram.botToken,
        botUserName: telegram.botUserName,
        groupId: telegram.groupId,
        adminList: telegram.adminList,
      });
      setStatusText("Telegram 配置已保存，重启 QuantSvr 后生效。");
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
      const summary = response?.summary ?? {};
      const packageData = response?.packageData;
      const downloadMode = String(response?.downloadMode ?? "");
      const fileSizeText = formatSize(response?.fileSizeBytes);
      setLastBackupSummary(
        readBackupSummary(response, {
          fileName,
          fileSizeText,
          downloadMode,
          serverFilePath: String(response?.serverFilePath ?? "").trim(),
        }),
      );
      if (downloadMode === "server_file" || !packageData) {
        const serverFilePath = String(response?.serverFilePath ?? "").trim();
        setStatusText(
          `策略包较大，已保存在服务器：${serverFilePath || "未返回路径"}，大小 ${fileSizeText}。包含 registry ${Number(summary?.registryCount ?? 0)} 条，candidate ${Number(summary?.candidateCount ?? 0)} 条，release event ${Number(summary?.releaseEventCount ?? 0)} 条。`,
        );
      } else {
        downloadJson(fileName, packageData);
        setStatusText(
          `策略包已下载，大小 ${fileSizeText}。包含 registry ${Number(summary?.registryCount ?? 0)} 条，candidate ${Number(summary?.candidateCount ?? 0)} 条，release event ${Number(summary?.releaseEventCount ?? 0)} 条。`,
        );
      }
    } catch (error) {
      setStatusText(`导出策略包失败：${error instanceof Error ? error.message : "未知错误"}`);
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
        restoreReleaseEvents: true,
      });
      setLastRestoreSummary(readRestoreSummary(packageData, response));
      setStatusText(
        `策略包恢复完成：registry 新增 ${Number(response?.insertedRegistryCount ?? 0)}，candidate 新增 ${Number(response?.insertedCandidateCount ?? 0)}，release event 新增 ${Number(response?.insertedReleaseEventCount ?? 0)}，替换 active ${Number(response?.replacedActiveCount ?? 0)}，恢复文件 ${Number(response?.restoredArtifactCount ?? 0)}，失败 ${Number(response?.failureCount ?? 0)}。`,
      );
    } catch (error) {
      setStatusText(`恢复策略包失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      event.target.value = "";
      setRestoreBusy(false);
    }
  };

  return (
    <section className="settings-page">
      <div className="settings-section-grid">
        <article className="card settings-panel">
          <div className="settings-card-head">
            <div>
              <h2>DeepSeek 配置</h2>
              <p className="desc">维护 INDSvr 调用大模型使用的 API Key。</p>
            </div>
            <span className="tag blue">INDSvr</span>
          </div>
          <div className="form settings-form">
            <div className="field">
              <label>DeepSeek API Key</label>
              <input
                value={deepSeek.apiKey}
                onChange={(event) => setDeepSeek((current) => ({ ...current, apiKey: event.target.value }))}
                placeholder="输入 DeepSeek API Key"
                disabled={!canSaveConfig}
              />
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
              <p className="desc">维护 QuantSvr 的机器人配置和测试消息发送。</p>
            </div>
            <span className="tag purple">QuantSvr</span>
          </div>
          <div className="form settings-form">
            <div className="field">
              <label>Bot Token</label>
              <input
                value={telegram.botToken}
                onChange={(event) => setTelegram((current) => ({ ...current, botToken: event.target.value }))}
                placeholder="输入 Telegram Bot Token"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>Bot 用户名</label>
              <input
                value={telegram.botUserName}
                onChange={(event) => setTelegram((current) => ({ ...current, botUserName: event.target.value }))}
                placeholder="输入 Bot 用户名"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>群组 ID</label>
              <input
                value={telegram.groupId}
                onChange={(event) => setTelegram((current) => ({ ...current, groupId: event.target.value }))}
                placeholder="输入群组 ID"
                disabled={!canSaveConfig}
              />
            </div>
            <div className="field">
              <label>管理员 Telegram ID 列表</label>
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
            <h2>策略服务备份 / 恢复</h2>
            <p className="desc">导出当前 live registry、candidate 和发布记录；恢复后可继续按现有流程运行。</p>
          </div>
          <span className={`tag ${canBackupRestore ? "green" : "orange"}`}>{canBackupRestore ? "已接入" : "当前账号只读"}</span>
        </div>
        <div className="settings-backup-grid">
          <div className="settings-backup-card">
            <strong>导出策略包</strong>
            <p>包内优先包含数据库记录、源码和 jar。包太大时不走浏览器下载，直接保存在服务器。</p>
            <button type="button" className="btn primary" onClick={handleExportBackup} disabled={!canBackupRestore || backupBusy}>
              {backupBusy ? "导出中..." : "导出策略包"}
            </button>
          </div>
          <div className="settings-backup-card">
            <strong>恢复策略包</strong>
            <p>从已导出的策略包恢复 live registry 和 candidate，并尽量恢复源码与 jar 文件。</p>
            <button type="button" className="btn light" onClick={() => backupFileInputRef.current?.click()} disabled={!canBackupRestore || restoreBusy}>
              {restoreBusy ? "恢复中..." : "恢复策略包"}
            </button>
            <input ref={backupFileInputRef} type="file" accept="application/json" className="settings-hidden-input" onChange={handleRestoreBackup} />
          </div>
        </div>
        <div className="settings-backup-grid">
          <div className="settings-backup-card">
            <strong>备份完整性</strong>
            <p>{backupIntegrityText(lastBackupSummary)}</p>
            <div className="opt-manual-hints">
              <div className="opt-manual-hint">live registry：{lastBackupSummary?.registryCount ?? 0}</div>
              <div className="opt-manual-hint">active live：{lastBackupSummary?.activeCount ?? 0}</div>
              <div className="opt-manual-hint">candidate：{lastBackupSummary?.candidateCount ?? 0}</div>
              <div className="opt-manual-hint">release event：{lastBackupSummary?.releaseEventCount ?? 0}</div>
              <div className="opt-manual-hint">embedded source：{lastBackupSummary?.embeddedSourceCount ?? 0}</div>
              <div className="opt-manual-hint">embedded jar：{lastBackupSummary?.embeddedJarCount ?? 0}</div>
              <div className="opt-manual-hint">file：{lastBackupSummary?.fileName || "-"}</div>
              <div className="opt-manual-hint">size：{lastBackupSummary?.fileSizeText || "-"}</div>
              <div className="opt-manual-hint">download mode：{lastBackupSummary?.downloadMode || "-"}</div>
              <div className="opt-manual-hint">server path：{lastBackupSummary?.serverFilePath || "-"}</div>
            </div>
          </div>

          <div className="settings-backup-card">
            <strong>最近恢复结果</strong>
            <p>恢复后先看插入数量、替换数量和资产恢复数量，确认新环境已拿到可用策略资产。</p>
            <div className="opt-manual-hints">
              <div className="opt-manual-hint">package version：{lastRestoreSummary?.packageVersion || "-"}</div>
              <div className="opt-manual-hint">package type：{lastRestoreSummary?.packageType || "-"}</div>
              <div className="opt-manual-hint">package registry：{lastRestoreSummary?.packageRegistryCount ?? 0}</div>
              <div className="opt-manual-hint">package candidate：{lastRestoreSummary?.packageCandidateCount ?? 0}</div>
              <div className="opt-manual-hint">package release event：{lastRestoreSummary?.packageReleaseEventCount ?? 0}</div>
              <div className="opt-manual-hint">package source：{lastRestoreSummary?.packageEmbeddedSourceCount ?? 0}</div>
              <div className="opt-manual-hint">package jar：{lastRestoreSummary?.packageEmbeddedJarCount ?? 0}</div>
              <div className="opt-manual-hint">inserted registry：{lastRestoreSummary?.insertedRegistryCount ?? 0}</div>
              <div className="opt-manual-hint">inserted candidate：{lastRestoreSummary?.insertedCandidateCount ?? 0}</div>
              <div className="opt-manual-hint">inserted release event：{lastRestoreSummary?.insertedReleaseEventCount ?? 0}</div>
              <div className="opt-manual-hint">replaced active：{lastRestoreSummary?.replacedActiveCount ?? 0}</div>
              <div className="opt-manual-hint">restored artifacts：{lastRestoreSummary?.restoredArtifactCount ?? 0}</div>
              <div className="opt-manual-hint">failure：{lastRestoreSummary?.failureCount ?? 0}</div>
            </div>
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
