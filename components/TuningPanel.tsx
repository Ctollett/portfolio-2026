"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Dev-only tuning controls for lab pieces. A lab declares the values it wants
 * exposed; in development they render as sliders in a floating panel so feel
 * (spring stiffness, timing, intensity) can be tuned by eye instead of by
 * editing code. Tuned values survive reloads (including hot reloads while
 * the code is being edited). "Save" writes them into the lab's source as the
 * new defaults via a dev-only route; "Copy" puts them on the clipboard. In
 * production the hook just returns the defaults and no panel renders.
 *
 * Call useTuning from a file directly inside the lab's route folder (e.g.
 * app/lab/<slug>/page.tsx) so Save can find it.
 *
 *   const t = useTuning({
 *     stiffness: { value: 300, min: 50, max: 800 },
 *     damping:   { value: 28,  min: 5,  max: 60 },
 *     duration:  { value: 0.4, min: 0,  max: 2, step: 0.01 },
 *   });
 *   transition={{ type: "spring", stiffness: t.stiffness, damping: t.damping }}
 */

export interface TuningParam {
  value: number;
  min: number;
  max: number;
  step?: number;
}

type Schema = Record<string, TuningParam>;
type Values<S extends Schema> = { [K in keyof S]: number };

const DEV = process.env.NODE_ENV === "development";

// Module-level store so one panel (mounted in the lab layout) can show params
// from whichever lab is on screen, without the lab rendering anything itself.
let params: Record<string, TuningParam & { current: number }> = {};
const listeners = new Set<() => void>();
const emit = () => {
  params = { ...params };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => params;
const EMPTY = {};
const getServerSnapshot = () => EMPTY as typeof params;

// Persisted per route + key, alongside the code default at the time of tuning.
// If the default in code changes (a Save, or an edit), the stored value is
// stale and gets dropped so the new code default wins.
const storageKey = (key: string) => `tuning:${window.location.pathname}:${key}`;

function loadStored(key: string, codeDefault: number): number | undefined {
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (!raw) return undefined;
    const { v, d } = JSON.parse(raw);
    if (d !== codeDefault) {
      localStorage.removeItem(storageKey(key));
      return undefined;
    }
    return typeof v === "number" ? v : undefined;
  } catch {
    return undefined;
  }
}

function persist(key: string, current: number, codeDefault: number) {
  try {
    if (current === codeDefault) localStorage.removeItem(storageKey(key));
    else localStorage.setItem(storageKey(key), JSON.stringify({ v: current, d: codeDefault }));
  } catch {}
}

function setParam(key: string, current: number) {
  const p = params[key];
  if (!p) return;
  params[key] = { ...p, current };
  persist(key, current, p.value);
  emit();
}

/**
 * Set a tuning value from outside the panel (e.g. a lab's own color picker
 * driving hue/saturation/lightness params). Persists and Saves like a slider.
 */
export function setTuningParam(key: string, value: number) {
  setParam(key, value);
}

export function useTuning<S extends Schema>(schema: S): Values<S> {
  const store = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  // Keyed on content so a Save (which rewrites the defaults and hot reloads)
  // re-registers with the new defaults instead of a stale copy.
  const sig = JSON.stringify(schema);

  useEffect(() => {
    if (!DEV) return;
    const parsed = JSON.parse(sig) as Schema;
    const keys = Object.keys(parsed);
    for (const key of keys) {
      const p = parsed[key];
      params[key] = { ...p, current: loadStored(key, p.value) ?? p.value };
    }
    emit();
    return () => {
      for (const key of keys) delete params[key];
      emit();
    };
  }, [sig]);

  const out = {} as Values<S>;
  for (const key in schema) {
    out[key] = DEV ? (store[key]?.current ?? schema[key].value) : schema[key].value;
  }
  return out;
}

const mono = "ui-monospace, SFMono-Regular, Menlo, monospace";

export function TuningPanel() {
  const store = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const entries = Object.entries(store);

  if (!DEV || entries.length === 0) return null;

  const flash = (msg: string, ms = 1400) => {
    setStatus(msg);
    setTimeout(() => setStatus(null), ms);
  };

  const copy = () => {
    const body = entries.map(([k, p]) => `  ${k}: ${+p.current.toFixed(4)},`).join("\n");
    navigator.clipboard?.writeText(`{\n${body}\n}`);
    flash("Copied");
  };

  const save = async () => {
    const values = Object.fromEntries(entries.map(([k, p]) => [k, p.current]));
    try {
      const res = await fetch("/api/dev/tuning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pathname: window.location.pathname, values }),
      });
      const out = await res.json();
      if (!res.ok) return flash(out.error ?? "Save failed", 3000);
      flash(out.missing.length ? `Saved, not found: ${out.missing.join(", ")}` : "Saved", out.missing.length ? 4000 : 1400);
    } catch {
      flash("Save failed", 3000);
    }
  };

  const reset = () => entries.forEach(([k, p]) => setParam(k, p.value));
  const dirty = entries.some(([, p]) => p.current !== p.value);

  return (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        right: 24,
        zIndex: 1001,
        width: 260,
        padding: open ? "14px 16px" : "10px 16px",
        borderRadius: 14,
        background: "var(--frosted-bg, rgba(244,242,237,0.9))",
        backdropFilter: "blur(12px)",
        color: "var(--nav-fg, #1A1A18)",
        border: "1px solid var(--nav-faint, #C9C6BF)",
        fontFamily: mono,
        fontSize: 10,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button onClick={() => setOpen((o) => !o)} style={btn}>
          {open ? "Tuning ▾" : "Tuning ▸"}
        </button>
        {open && (
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={reset} style={btn}>Reset</button>
            <button onClick={copy} style={btn}>Copy</button>
            <button
              onClick={save}
              disabled={!dirty}
              style={{ ...btn, color: dirty ? "var(--color-accent, #0059FF)" : "var(--nav-faint, #C9C6BF)", cursor: dirty ? "pointer" : "default" }}
            >
              Save
            </button>
          </div>
        )}
      </div>
      {open && status && (
        <div style={{ marginTop: 8, color: "var(--nav-muted, #888884)", textTransform: "none", letterSpacing: 0 }}>{status}</div>
      )}
      {open &&
        entries.map(([key, p]) => (
          <label key={key} style={{ display: "block", marginTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ color: "var(--nav-muted, #888884)" }}>{key}</span>
              <span
                title={`Default ${p.value}`}
                style={{ fontVariantNumeric: "tabular-nums", color: p.current !== p.value ? "var(--color-accent, #0059FF)" : undefined }}
              >
                {+p.current.toFixed(3)}
              </span>
            </div>
            <input
              type="range"
              min={p.min}
              max={p.max}
              step={p.step ?? defaultStep(p.max - p.min)}
              value={p.current}
              onChange={(e) => setParam(key, Number(e.target.value))}
              style={{ width: "100%", accentColor: "var(--color-accent, #0059FF)" }}
            />
          </label>
        ))}
    </div>
  );
}

// Round steps so tuned values paste back as clean numbers (300, not 301.25).
const defaultStep = (range: number) => (range >= 100 ? 1 : range >= 10 ? 0.1 : 0.01);

const btn: React.CSSProperties = {
  all: "unset",
  cursor: "pointer",
  font: "inherit",
  letterSpacing: "inherit",
};
