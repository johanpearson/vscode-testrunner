import type { CaseRow, MethodRow, Row } from "./rows.js";

// "clear" leaves no row selected.
export type Action = { kind: "select" | "toggle" | "open"; key: string } | { kind: "clear" };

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
  return next && { kind: "select", key: next.key };
}

const parentOf = (row: MethodRow | CaseRow): string => (row.kind === "case" ? row.method : row.section);

const ownActions = new Map<string, (row: Row) => Action>([
  ["Enter", (row) => ({ kind: "open", key: row.key })],
  ["Escape", () => ({ kind: "clear" })],
]);

// What a key does to the selected row itself, before it moves the selection.
function ownAction(row: Row | undefined, key: string): Action | undefined {
  if (!row) return undefined;
  const own = ownActions.get(key);
  if (own) return own(row);
  if (row.kind !== "section") return key === "ArrowLeft" ? { kind: "select", key: parentOf(row) } : undefined;
  return key === (row.open ? "ArrowLeft" : "ArrowRight") ? { kind: "toggle", key: row.key } : undefined;
}
