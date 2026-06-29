import { useEffect, useMemo, useState } from "react";
import { WorkbenchModal } from "../../components/WorkbenchModal";
import { fetchWorkflowPromptCatalog, saveWorkflowPromptItem } from "../../lib/workbenchApi";

type WorkflowPromptItem = {
  id: string;
  group: string;
  title: string;
  description: string;
  resourcePath: string;
  overridePath: string;
  sourceType: string;
  usingOverride: boolean;
  text: string;
};

type WorkflowPromptPanelProps = {
  canEdit: boolean;
};

type LoadCatalogOptions = {
  silentError?: boolean;
};

function normalizeItems(raw: any): WorkflowPromptItem[] {
  if (!Array.isArray(raw?.items)) {
    return [];
  }
  return raw.items
    .map((item: any) => ({
      id: String(item?.id ?? "").trim(),
      group: String(item?.group ?? "").trim(),
      title: String(item?.title ?? "").trim(),
      description: String(item?.description ?? "").trim(),
      resourcePath: String(item?.resourcePath ?? "").trim(),
      overridePath: String(item?.overridePath ?? "").trim(),
      sourceType: String(item?.sourceType ?? "").trim(),
      usingOverride: Boolean(item?.usingOverride),
      text: String(item?.text ?? ""),
    }))
    .filter((item: WorkflowPromptItem) => item.id);
}

function groupLabel(group: string) {
  const normalized = String(group ?? "").trim().toLowerCase();
  if (normalized.includes("generation")) return "策略生成";
  if (normalized.includes("scene")) return "场景分析";
  if (normalized.includes("selection")) return "策略选择";
  if (normalized.includes("review")) return "复盘建议";
  if (normalized.includes("memory")) return "系统记忆";
  if (normalized.includes("workflow")) return "工作流";
  return group || "其它";
}

export function WorkflowPromptPanel({ canEdit }: WorkflowPromptPanelProps) {
  const [items, setItems] = useState<WorkflowPromptItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);

  async function loadCatalog(preferredId?: string, options: LoadCatalogOptions = {}) {
    setLoading(true);
    if (!options.silentError) {
      setError("");
    }
    try {
      const data = await fetchWorkflowPromptCatalog({});
      const normalized = normalizeItems(data);
      setItems(normalized);
      const nextId =
        preferredId && normalized.some((item) => item.id === preferredId)
          ? preferredId
          : (normalized[0]?.id ?? "");
      setSelectedId(nextId);
      const selected = normalized.find((item) => item.id === nextId) ?? normalized[0];
      setDraft(selected?.text ?? "");
    } catch (err: any) {
      setItems([]);
      setSelectedId("");
      setDraft("");
      if (!options.silentError) {
        setError(String(err?.message ?? err ?? "加载规则文本失败"));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!editorOpen) {
      return;
    }
    void loadCatalog(selectedId || undefined);
  }, [editorOpen]);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId) ?? items[0] ?? null,
    [items, selectedId],
  );

  useEffect(() => {
    if (!selectedItem) {
      setDraft("");
      return;
    }
    setDraft(selectedItem.text);
  }, [selectedItem?.id]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, WorkflowPromptItem[]>();
    items.forEach((item) => {
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    });
    return Array.from(groups.entries());
  }, [items]);

  const hasChanged = Boolean(selectedItem) && draft !== selectedItem.text;

  const handleSave = async () => {
    if (!selectedItem || !canEdit) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await saveWorkflowPromptItem({
        promptId: selectedItem.id,
        text: draft,
      });
      setNotice(String(data?.message ?? "规则文本已保存"));
      await loadCatalog(selectedItem.id, { silentError: true });
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "保存规则文本失败"));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!selectedItem || !canEdit) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await saveWorkflowPromptItem({
        promptId: selectedItem.id,
        action: "reset",
      });
      setNotice(String(data?.message ?? "已恢复系统默认规则"));
      await loadCatalog(selectedItem.id, { silentError: true });
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "恢复默认规则失败"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workflow-prompt-card">
      <div className="workflow-section-head">
        <div>
          <h3>规则调优</h3>
          <p>默认先收起规则，只有需要调整提示词时再打开弹窗查看和编辑。</p>
        </div>
        <div className="workflow-toolbar-group">
          <span className="workflow-status-pill blue">保存后新请求生效</span>
          <span className="workflow-status-pill purple">{canEdit ? "当前可编辑" : "当前仅可查看"}</span>
          <button
            type="button"
            className="btn light sm"
            onClick={() => {
              setError("");
              setNotice("");
              setEditorOpen(true);
            }}
          >
            {canEdit ? "打开规则调优" : "查看规则"}
          </button>
        </div>
      </div>

      {!canEdit ? (
        <div className="workflow-inline-hint">当前账号只有查看权限，不能保存规则文本。</div>
      ) : null}

      <WorkbenchModal
        open={editorOpen}
        title={canEdit ? "规则调优" : "规则查看"}
        width="xlarge"
        onClose={() => setEditorOpen(false)}
      >
        <div className="workflow-prompt-layout">
          <div className="workflow-prompt-list">
            {groupedItems.map(([groupName, groupItems]) => (
              <div key={groupName} className="workflow-prompt-group">
                <strong>{groupLabel(groupName)}</strong>
                <div className="workflow-prompt-group-list">
                  {groupItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`workflow-prompt-item ${item.id === selectedId ? "active" : ""}`}
                      onClick={() => {
                        setSelectedId(item.id);
                        setError("");
                        setNotice("");
                      }}
                    >
                      <div className="workflow-prompt-item-top">
                        <span>{item.title}</span>
                        <small>{item.usingOverride ? "当前生效" : "系统默认"}</small>
                      </div>
                      <p>{item.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="workflow-prompt-editor">
            {loading ? <div className="workflow-board-empty">规则文本加载中...</div> : null}
            {!loading && !selectedItem ? <div className="workflow-board-empty">暂无可编辑的规则文本</div> : null}
            {!loading && selectedItem ? (
              <>
                <div className="workflow-prompt-meta">
                  <div>
                    <strong>{selectedItem.title}</strong>
                    <span>{selectedItem.description}</span>
                  </div>
                  <div className="workflow-prompt-meta-side">
                    <span>{groupLabel(selectedItem.group)}</span>
                    <span>{selectedItem.usingOverride ? "已使用自定义版本" : "当前使用系统默认版本"}</span>
                  </div>
                </div>

                <textarea
                  className="workflow-prompt-textarea"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  readOnly={!canEdit}
                  spellCheck={false}
                />

                <div className="workflow-prompt-actions">
                  <button
                    type="button"
                    className="btn primary sm"
                    onClick={() => void handleSave()}
                    disabled={!canEdit || saving || !hasChanged || !draft.trim()}
                  >
                    {saving ? "保存中..." : "保存"}
                  </button>
                  <button
                    type="button"
                    className="btn light sm"
                    onClick={() => void handleReset()}
                    disabled={!canEdit || saving || !selectedItem.usingOverride}
                  >
                    恢复默认
                  </button>
                  <button
                    type="button"
                    className="btn light sm"
                    onClick={() => {
                      setDraft(selectedItem.text);
                      setError("");
                      setNotice("");
                    }}
                    disabled={saving || !hasChanged}
                  >
                    撤销修改
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </WorkbenchModal>

      <WorkbenchModal open={Boolean(notice)} title="操作完成" width="medium" onClose={() => setNotice("")}>
        <div className="reason" style={{ marginTop: 0 }}>{notice}</div>
      </WorkbenchModal>
      <WorkbenchModal open={Boolean(error)} title="错误提示" width="medium" onClose={() => setError("")}>
        <div className="reason" style={{ marginTop: 0 }}>{error}</div>
      </WorkbenchModal>
    </div>
  );
}
