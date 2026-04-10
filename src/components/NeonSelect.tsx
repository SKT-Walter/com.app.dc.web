import { useEffect, useMemo, useRef, useState } from "react";

export interface NeonSelectOption {
  value: string;
  label: string;
  tone?: "default" | "range" | "trend" | "channel" | "provider";
}

interface NeonSelectProps {
  value: string;
  options: NeonSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
}

export function NeonSelect({ value, options, onChange, placeholder = "请选择" }: NeonSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const current = useMemo(() => options.find((x) => x.value === value), [options, value]);

  useEffect(() => {
    const clickAway = (event: MouseEvent) => {
      if (!rootRef.current) {
        return;
      }
      if (!rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", clickAway);
    return () => document.removeEventListener("mousedown", clickAway);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const index = options.findIndex((x) => x.value === value);
    setHighlight(index >= 0 ? index : 0);
  }, [open, options, value]);

  const selectOption = (nextValue: string) => {
    setOpen(false);
    onChange(nextValue);
  };

  const onKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
    if (!open && (event.key === "Enter" || event.key === "ArrowDown" || event.key === " ")) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((h) => Math.min(options.length - 1, h + 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = options[highlight];
      if (target) {
        selectOption(target.value);
      }
    }
  };

  return (
    <div className="neon-select" ref={rootRef}>
      <button
        type="button"
        className={`neon-trigger ${current?.tone ? `tone-${current.tone}` : ""}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="neon-value">{current?.label || placeholder}</span>
        <span className={`neon-arrow ${open ? "open" : ""}`}>▼</span>
      </button>

      {open ? (
        <ul className="neon-menu" role="listbox">
          {options.map((opt, idx) => {
            const active = idx === highlight;
            const selected = opt.value === value;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={selected}
                className={`neon-option ${selected ? "selected" : ""} ${active ? "active" : ""} ${opt.tone ? `tone-${opt.tone}` : ""}`}
                onMouseEnter={() => setHighlight(idx)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  selectOption(opt.value);
                }}
              >
                <span>{opt.label}</span>
                {selected ? <span className="check">✓</span> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
