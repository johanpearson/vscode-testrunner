import type { Row } from "./rows.js";

export type Action = { select: string } | { toggle: string };

interface KeyPress {
  rows: Row[];
  selected: string | undefined;
  key: string;
}

const steps = new Map<string, (index: number, last: number) => number>([
  ["ArrowDown", (index) => index + 1],
  ["ArrowRight", (index) => index + 1],
  ["ArrowUp", (index) => index - 1],
  ["Home", () => 0],
  ["End", (_index, last) => last],
]);

export function move({ rows, selected, key }: KeyPress): Action | undefined {
  const index = rows.findIndex((row) => row.key === selected);
  const own = ownAction(rows[index], key);
  if (own) return own;

  const last = rows.length - 1;
  const target = steps.get(key)?.(index, last);
  const next = target === undefined ? undefined : rows[Math.min(Math.max(target, 0), last)];
  return next && { select: next.key };
}

// What a key does to the selected row itself, before it moves the selection.
function ownAction(row: Row | undefined, key: string): Action | undefined {
  if (row?.kind === "method") return key === "ArrowLeft" ? { select: row.section } : undefined;
  const toggles = row && ["Enter", row.open ? "ArrowLeft" : "ArrowRight"].includes(key);
  return toggles ? { toggle: row.key } : undefined;
}
