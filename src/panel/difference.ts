type Side = "expected" | "actual";

export interface Part {
  text: string;
  changed: boolean;
}

export type DiffLine = { kind: "same"; text: string } | { kind: Side; parts: Part[] };

type Step = { side: Side | "both"; item: string };

const expectedLabel = "Expected:";
const actualLabels = ["But was:", "Actual:"]; // NUnit, xUnit
const escapes: Record<string, string> = { "\\\\": "\\", "\\t": "\t", "\\r\\n": "\n", "\\n": "\n" };

// shortcut: above this many cells lines are all changed and characters unmarked, use a faster diff if values get longer
const largestTable = 2000 * 2000;

export function differenceOf(message: string): DiffLine[] | undefined {
  const values = valuesOf(message.split("\n").map((line) => line.trim()));
  if (!values || values.expected === values.actual) return undefined;
  return diffLinesOf(stepsBetween(linesOf(values.expected), linesOf(values.actual)));
}

// The framework writes the actual value on the line right after the expected one.
function valuesOf(lines: string[]): Record<Side, string> | undefined {
  return lines.map((line, index) => pairAt(line, lines[index + 1] ?? "")).find((values) => values !== undefined);
}

function pairAt(line: string, next: string): Record<Side, string> | undefined {
  const label = actualLabels.find((text) => next.startsWith(text));
  if (!line.startsWith(expectedLabel) || label === undefined) return undefined;
  const values = { expected: line.slice(expectedLabel.length).trim(), actual: next.slice(label.length).trim() };
  return Object.values(values).every(Boolean) ? values : undefined;
}

// A quoted value, with xUnit's "···" outside the quotes where it shortened one, is a string with escaped newlines.
function linesOf(value: string): string[] {
  if (!/^(···)?".*"(···)?$/.test(value)) return [value];
  return value.replace(/\\(\\|t|r\\n|n)/g, (escape) => escapes[escape] ?? escape).split("\n");
}

function diffLinesOf(steps: Step[]): DiffLine[] {
  const lines: DiffLine[] = [];
  const unpaired: Record<Side, string[]> = { expected: [], actual: [] };
  const pairUp = () => lines.push(...changedLines(unpaired.expected.splice(0), unpaired.actual.splice(0)));
  for (const { side, item } of steps) {
    if (side !== "both") unpaired[side].push(item);
    else {
      pairUp();
      lines.push({ kind: "same", text: item });
    }
  }
  pairUp();
  return lines;
}

// Pairs the changed lines in order, each expected line above its actual line.
function changedLines(expected: string[], actual: string[]): DiffLine[] {
  const lines: DiffLine[] = [];
  for (let index = 0; index < Math.max(expected.length, actual.length); index++) {
    const parts = pairParts(expected[index] ?? "", actual[index] ?? "");
    if (index < expected.length) lines.push({ kind: "expected", parts: parts.expected });
    if (index < actual.length) lines.push({ kind: "actual", parts: parts.actual });
  }
  return lines;
}

function pairParts(expected: string, actual: string): Record<Side, Part[]> {
  if (expected.length * actual.length > largestTable)
    return { expected: [{ text: expected, changed: false }], actual: [{ text: actual, changed: false }] };
  const steps = stepsBetween([...expected], [...actual]);
  return { expected: partsOf(steps, "expected"), actual: partsOf(steps, "actual") };
}

function partsOf(steps: Step[], side: Side): Part[] {
  const parts: Part[] = [];
  for (const { side: from, item } of steps.filter((step) => step.side !== otherSide(side))) {
    const changed = from === side;
    const last = parts.at(-1);
    if (last?.changed === changed) last.text += item;
    else parts.push({ text: item, changed });
  }
  return parts;
}

const otherSide = (side: Side): Side => (side === "expected" ? "actual" : "expected");

// A longest common subsequence: the fewest changed steps from one side to the other.
function stepsBetween(expected: string[], actual: string[]): Step[] {
  if (expected.length * actual.length > largestTable) return allChanged(expected, actual);
  return walk(expected, actual, commonLengths(expected, actual));
}

function walk(expected: string[], actual: string[], table: number[][]): Step[] {
  const steps: Step[] = [];
  let i = 0;
  let j = 0;
  for (;;) {
    const left = expected[i];
    const right = actual[j];
    if (left === undefined || right === undefined) return [...steps, ...allChanged(expected.slice(i), actual.slice(j))];
    const side = left === right ? "both" : sideAt(table, i, j);
    steps.push({ side, item: side === "actual" ? right : left });
    if (side !== "actual") i++;
    if (side !== "expected") j++;
  }
}

// Takes the side whose step keeps the longer common subsequence ahead.
function sideAt(table: number[][], i: number, j: number): Side {
  return cell(table[i + 1], j) >= cell(table[i], j + 1) ? "expected" : "actual";
}

const cell = (row: number[] | undefined, j: number) => row?.[j] ?? 0;

const allChanged = (expected: string[], actual: string[]): Step[] => [
  ...expected.map((item) => ({ side: "expected" as const, item })),
  ...actual.map((item) => ({ side: "actual" as const, item })),
];

// table[i][j] is the length of the longest common subsequence of expected from i and actual from j.
function commonLengths(expected: string[], actual: string[]): number[][] {
  const table = [new Array<number>(actual.length + 1).fill(0)];
  for (const item of expected.toReversed()) table.push(rowAbove(item, actual, table.at(-1) ?? []));
  return table.reverse();
}

function rowAbove(item: string, actual: string[], below: number[]): number[] {
  const row = new Array<number>(actual.length + 1).fill(0);
  for (let j = actual.length - 1; j >= 0; j--)
    row[j] = item === actual[j] ? (below[j + 1] ?? 0) + 1 : Math.max(below[j] ?? 0, row[j + 1] ?? 0);
  return row;
}
