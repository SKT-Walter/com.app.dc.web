import { useEffect, useMemo, useState } from "react";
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

function normalizeItems(raw: any): WorkflowPromptItem[] {
  if (!Array.isArray(raw?.items)) {
    return [];
  }
  return raw.items.map((item: any) => ({
    id: String(item?.id ?? "").trim(),
    group: String(item?.group ?? "").trim(),
    title: String(item?.title ?? "").trim(),
    description: String(item?.description ?? "").trim(),
    resourcePath: String(item?.resourcePath ?? "").trim(),
    overridePath: String(item?.overridePath ?? "").trim(),
    sourceType: String(item?.sourceType ?? "").trim(),
    usingOverride: Boolean(item?.usingOverride),
    text: String(item?.text ?? ""),
  })).filter((item: WorkflowPromptItem) => item.id);
}

export function WorkflowPromptPanel({ canEdit }: WorkflowPromptPanelProps) {
  const [items, setItems] = useState<WorkflowPromptItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadCatalog(preferredId?: string) {
    setLoading(true);
    setError("");
    try {
      const data = await fetchWorkflowPromptCatalog({});
      const normalized = normalizeItems(data);
      setItems(normalized);
      const nextId = preferredId && normalized.some((item) => item.id === preferredId)
        ? preferredId
        : (normalized[0]?.id ?? "");
      setSelectedId(nextId);
      const selected = normalized.find((item) => item.id === nextId) ?? normalized[0];
      setDraft(selected?.text ?? "");
    } catch (err: any) {
      setItems([]);
      setSelectedId("");
      setDraft("");
      setError(String(err?.message ?? err ?? "加载提示词失败"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCatalog();
  }, []);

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
      setNotice(String(data?.message ?? "提示词已保存"));
      await loadCatalog(selectedItem.id);
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "保存提示词失败"));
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
      setNotice(String(data?.message ?? "已恢复默认提示词"));
      await loadCatalog(selectedItem.id);
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "恢复默认提示词失败"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workflow-prompt-card">
      <div className="workflow-section-head">
        <div>
          <h3>提示词优化</h3>
          <p>直接维护策略生成、场景选择、策略选择这三段核心提示词，帮助系统稳定性和正确性持续收敛。</p>
        </div>
        <div className="workflow-toolbar-group">
          <span className="workflow-status-pill blue">运行时读取覆盖文件</span>
          <span className="workflow-status-pill purple">保存后新请求立即生效</span>
        </div>
      </div>

      <div className="workflow-prompt-layout">
        <div className="workflow-prompt-list">
          {groupedItems.map(([groupName, groupItems]) => (
            <div key={groupName} className="workflow-prompt-group">
              <strong>{groupName}</strong>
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
                      <small>{item.usingOverride ? "覆盖中" : "默认"}</small>
                    </div>
                    <p>{item.description}</p>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="workflow-prompt-editor">
          {loading ? <div className="workflow-board-empty">提示词加载中...</div> : null}
          {!loading && !selectedItem ? <div className="workflow-board-empty">暂无可编辑提示词</div> : null}
          {!loading && selectedItem ? (
            <>
              <div className="workflow-prompt-meta">
                <div>
                  <strong>{selectedItem.title}</strong>
                  <span>{selectedItem.description}</span>
                </div>
                <div className="workflow-prompt-meta-side">
                  <span>来源：{selectedItem.sourceType || "-"}</span>
                  <span>覆盖路径：{selectedItem.overridePath || "-"}</span>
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
                  {saving ? "保存中..." : "保存提示词"}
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

      {!canEdit ? <div className="workflow-inline-hint">当前账号只有查看权限，不能保存提示词。</div> : null}
      {notice ? <div className="workflow-inline-notice">{notice}</div> : null}
      {error ? <div className="workflow-inline-error">{error}</div> : null}
    </div>
  );
}
