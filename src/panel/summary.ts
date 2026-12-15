import type { Outcome, TestsState } from "../shared/messages.js";
import type { Row } from "./rows.js";

export interface Summary extends Record<Outcome | "notRun", number> {
  duration: number; // of the finished tests
  failures: { key: string; title: string }[]; // the first 50
}

const shownFailures = 50;

// Counts the cases, and the methods without cases, whose keys start with the prefix. Rows must all be open.
export function summaryOf({ results }: Pick<TestsState, "results">, rows: Row[], prefix: string): Summary {
  const withCases = methodsWithCases(rows);
  const tests = rows.filter((row) => row.kind !== "section" && !withCases.has(row.key) && row.key.startsWith(prefix));
  const finished = tests.flatMap(({ key, title }) => {
    const result = results[key];
    return result ? [{ key, title, ...result }] : [];
  });
  const count = (outcome: Outcome) => finished.filter(({ status }) => status === outcome).length;
  return {
    passed: count("passed"),
    failed: count("failed"),
    skipped: count("skipped"),
    notRun: tests.length - finished.length,
    duration: finished.reduce((sum, { duration }) => sum + duration, 0),
    failures: finished
      .filter(({ status }) => status === "failed")
      .slice(0, shownFailures)
      .map(({ key, title }) => ({ key, title })),
  };
}

// A method with cases is summed up like a class.
export function hasCases(rows: Row[], key: string): boolean {
  return methodsWithCases(rows).has(key);
}

function methodsWithCases(rows: Row[]): Set<string> {
  return new Set(rows.flatMap((row) => (row.kind === "case" ? [row.method] : [])));
}
