type PageLoadingOverlayProps = {
  visible: boolean;
  text?: string;
};

export function PageLoadingOverlay({ visible, text = "数据加载中..." }: PageLoadingOverlayProps) {
  if (!visible) return null;
  return (
    <div className="page-loading-overlay" aria-live="polite" aria-busy="true">
      <div className="page-loading-card">
        <div className="route-loading-spinner" />
        <div className="page-loading-text">{text}</div>
      </div>
    </div>
  );
}
