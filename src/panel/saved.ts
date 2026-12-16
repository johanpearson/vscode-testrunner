import { clampSize } from "./resize.js";

// The webview state, kept by VS Code while the panel is hidden or the window reloads.
export interface Saved {
  collapsed: string[];
  below: number; // the details' share of the height when below the tree
  beside: number; // the details' share of the width when beside the tree
  selected?: string; // the key of the selected row, so that it is still selected when the panel comes back
}

const defaults: Saved = { collapsed: [], below: 0.4, beside: 0.5 };

export function savedOf(value: unknown): Saved {
  // Before #17 the state was only the collapsed keys.
  if (Array.isArray(value)) return { ...defaults, collapsed: keysOf(value) };
  if (typeof value !== "object" || value === null) return defaults;
  const { collapsed, below, beside, selected } = value as Record<string, unknown>;
  return {
    collapsed: keysOf(collapsed),
    below: sizeOf(below, defaults.below),
    beside: sizeOf(beside, defaults.beside),
    ...(typeof selected === "string" && { selected }),
  };
}

const keysOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : [];

const sizeOf = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? clampSize(value) : fallback;
