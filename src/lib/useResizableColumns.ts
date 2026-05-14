import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { useCallback, useRef, useState } from "react";

type DragState = {
  index: number;
  startX: number;
  startWidth: number;
} | null;

export function useResizableColumns(initialWidths: number[], minWidth = 80) {
  const [widths, setWidths] = useState<number[]>(initialWidths);
  const dragStateRef = useRef<DragState>(null);

  const startResize = useCallback((index: number, event: ReactMouseEvent | MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    dragStateRef.current = {
      index,
      startX: "clientX" in event ? event.clientX : 0,
      startWidth: widths[index] ?? minWidth,
    };

    const onMouseMove = (moveEvent: MouseEvent) => {
      const state = dragStateRef.current;
      if (!state) return;
      const nextWidth = Math.max(minWidth, state.startWidth + (moveEvent.clientX - state.startX));
      setWidths((current) => {
        const next = [...current];
        next[state.index] = nextWidth;
        return next;
      });
    };

    const onMouseUp = () => {
      dragStateRef.current = null;
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }, [minWidth, widths]);

  const colStyle = useCallback((index: number): CSSProperties => ({
    width: `${widths[index] ?? minWidth}px`,
  }), [minWidth, widths]);

  return {
    widths,
    colStyle,
    startResize,
  };
}
