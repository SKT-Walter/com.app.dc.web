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
  if (normalized.includes("generation")) return "\u7b56\u7565\u751f\u6210";
  if (normalized.includes("scene")) return "\u573a\u666f\u5206\u6790";
  if (normalized.includes("selection")) return "\u7b56\u7565\u9009\u62e9";
  if (normalized.includes("review")) return "\u590d\u76d8\u5efa\u8bae";
  if (normalized.includes("memory")) return "\u7cfb\u7edf\u8bb0\u5fc6";
  if (normalized.includes("workflow")) return "\u5de5\u4f5c\u6d41";
  return group || "\u5176\u5b83";
}

export function WorkflowPromptPanel({ canEdit }: WorkflowPromptPanelProps) {
  const [items, setItems] = useState<WorkflowPromptItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
        setError(String(err?.message ?? err ?? "\u52a0\u8f7d\u89c4\u5219\u6587\u672c\u5931\u8d25"));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCatalog(undefined, { silentError: true });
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
      setNotice(String(data?.message ?? "\u89c4\u5219\u6587\u672c\u5df2\u4fdd\u5b58"));
      await loadCatalog(selectedItem.id, { silentError: true });
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "\u4fdd\u5b58\u89c4\u5219\u6587\u672c\u5931\u8d25"));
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
      setNotice(String(data?.message ?? "\u5df2\u6062\u590d\u7cfb\u7edf\u9ed8\u8ba4\u89c4\u5219"));
      await loadCatalog(selectedItem.id, { silentError: true });
    } catch (err: any) {
      setError(String(err?.message ?? err ?? "\u6062\u590d\u9ed8\u8ba4\u89c4\u5219\u5931\u8d25"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workflow-prompt-card">
      <div className="workflow-section-head">
        <div>
          <h3>{"\u89c4\u5219\u8c03\u4f18"}</h3>
          <p>
            {
              "\u8fd9\u91cc\u53ea\u7ef4\u62a4\u4f1a\u5f71\u54cd\u7cfb\u7edf\u8868\u73b0\u7684\u6587\u672c\u89c4\u5219\uff1a\u7b56\u7565\u751f\u6210\u3001\u573a\u666f\u5206\u6790\u3001\u7b56\u7565\u9009\u62e9\u3001\u590d\u76d8\u5efa\u8bae\u548c\u7cfb\u7edf\u8bb0\u5fc6\u3002"
            }
          </p>
        </div>
        <div className="workflow-toolbar-group">
          <span className="workflow-status-pill blue">{"\u4fdd\u5b58\u540e\u65b0\u8bf7\u6c42\u751f\u6548"}</span>
          <span className="workflow-status-pill purple">
            {canEdit ? "\u5f53\u524d\u53ef\u7f16\u8f91" : "\u5f53\u524d\u4ec5\u53ef\u67e5\u770b"}
          </span>
        </div>
      </div>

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
                      <small>{item.usingOverride ? "\u5f53\u524d\u751f\u6548" : "\u7cfb\u7edf\u9ed8\u8ba4"}</small>
                    </div>
                    <p>{item.description}</p>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="workflow-prompt-editor">
          {loading ? <div className="workflow-board-empty">{"\u89c4\u5219\u6587\u672c\u52a0\u8f7d\u4e2d..."}</div> : null}
          {!loading && !selectedItem ? (
            <div className="workflow-board-empty">{"\u6682\u65e0\u53ef\u7f16\u8f91\u7684\u89c4\u5219\u6587\u672c"}</div>
          ) : null}
          {!loading && selectedItem ? (
            <>
              <div className="workflow-prompt-meta">
                <div>
                  <strong>{selectedItem.title}</strong>
                  <span>{selectedItem.description}</span>
                </div>
                <div className="workflow-prompt-meta-side">
                  <span>{groupLabel(selectedItem.group)}</span>
                  <span>
                    {selectedItem.usingOverride
                      ? "\u5df2\u4f7f\u7528\u81ea\u5b9a\u4e49\u7248\u672c"
                      : "\u5f53\u524d\u4f7f\u7528\u7cfb\u7edf\u9ed8\u8ba4\u7248\u672c"}
                  </span>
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
                  {saving ? "\u4fdd\u5b58\u4e2d..." : "\u4fdd\u5b58"}
                </button>
                <button
                  type="button"
                  className="btn light sm"
                  onClick={() => void handleReset()}
                  disabled={!canEdit || saving || !selectedItem.usingOverride}
                >
                  {"\u6062\u590d\u9ed8\u8ba4"}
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
                  {"\u64a4\u9500\u4fee\u6539"}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {!canEdit ? (
        <div className="workflow-inline-hint">
          {"\u5f53\u524d\u8d26\u53f7\u53ea\u6709\u67e5\u770b\u6743\u9650\uff0c\u4e0d\u80fd\u4fdd\u5b58\u89c4\u5219\u6587\u672c\u3002"}
        </div>
      ) : null}
      <WorkbenchModal open={Boolean(notice)} title="操作完成" width="medium" onClose={() => setNotice("")}>
        <div className="reason" style={{ marginTop: 0 }}>{notice}</div>
      </WorkbenchModal>
      <WorkbenchModal open={Boolean(error)} title="错误提示" width="medium" onClose={() => setError("")}>
        <div className="reason" style={{ marginTop: 0 }}>{error}</div>
      </WorkbenchModal>
    </div>
  );
}
