import { ReactNode, useEffect } from "react";

type WorkbenchModalProps = {
  open: boolean;
  title: string;
  width?: "medium" | "large" | "xlarge";
  onClose: () => void;
  actions?: ReactNode;
  children: ReactNode;
};

export function WorkbenchModal(props: WorkbenchModalProps) {
  const { open, title, width = "large", onClose, actions, children } = props;

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="wb-modal-mask" onClick={onClose}>
      <div className={`wb-modal wb-modal-${width}`} onClick={(event) => event.stopPropagation()}>
        <div className="wb-modal-head">
          <h2>{title}</h2>
          <button type="button" className="wb-modal-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        <div className="wb-modal-body">{children}</div>
        <div className="wb-modal-foot">
          {actions}
          <button className="btn light" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}
