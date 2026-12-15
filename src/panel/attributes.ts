import { formatDuration } from "./duration.js";
import type { MethodRow, Row, SectionRow, Status } from "./rows.js";

const statusTexts: Record<Status, string> = {
  notRun: "not run",
  queued: "queued",
  running: "running",
  passed: "passed",
  failed: "failed",
  skipped: "skipped",
};

// What a screen reader says about a row, and what its context menu needs.
export function attributesOf(row: Row) {
  return row.kind === "section"
    ? {
        "aria-level": 1,
        "aria-expanded": row.open,
        "aria-label": describeSection(row),
        "data-vscode-context": menuContext(row),
      }
    : { "aria-level": 2, "aria-label": describeMethod(row) };
}

function describeSection({ title, location, counts: { total, passed, failed } }: SectionRow): string {
  const tests = total === 1 ? "1 test" : `${total} tests`;
  const results = passed + failed > 0 ? `, ${passed} passed, ${failed} failed` : "";
  return `${title}, ${location}, ${tests}${results}`;
}

function describeMethod({ name, status, duration }: MethodRow): string {
  const text = `${name}, ${statusTexts[status]}`;
  return duration === undefined ? text : `${text}, ${formatDuration(duration)}`;
}

// VS Code reads this to show the commands from package.json, and gives it to the command.
function menuContext({ project, namespace }: SectionRow): string {
  return JSON.stringify({
    webviewSection: "class",
    preventDefaultContextMenuItems: true,
    project,
    namespace,
    hasNamespace: namespace !== undefined,
  });
}
