import { formatDuration } from "../shared/duration.js";
import type { Status } from "../shared/status.js";
import type { CaseRow, MethodRow, Row, SectionRow } from "./rows.js";

export const statusTexts: Record<Status, string> = {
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
    : {
        "aria-level": row.kind === "case" ? 3 : 2,
        "aria-label": describeTest(row),
        "data-vscode-context": JSON.stringify({
          webviewSection: "test",
          preventDefaultContextMenuItems: true,
          key: row.key,
          fullName: row.title,
          hasDataSource: row.hasDataSource,
        }),
      };
}

function describeSection({ title, location, counts: { total, passed, failed } }: SectionRow): string {
  const tests = total === 1 ? "1 test" : `${total} tests`;
  const results = passed + failed > 0 ? `, ${passed} passed, ${failed} failed` : "";
  return `${title}, ${location}, ${tests}${results}`;
}

function describeTest(row: MethodRow | CaseRow): string {
  const { name, status, duration } = row;
  const together = row.kind === "case" && row.together ? `, ${togetherText}` : "";
  const text = `${name}, ${statusTexts[status]}${together}`;
  return duration === undefined ? text : `${text}, ${formatDuration(duration)}`;
}

export const togetherText = "runs with the cases of the same name";

// VS Code reads this to show the commands from package.json, and gives it to the command.
function menuContext({ key, project, namespace }: SectionRow): string {
  return JSON.stringify({
    webviewSection: "class",
    preventDefaultContextMenuItems: true,
    key,
    project,
    namespace,
    hasNamespace: namespace !== undefined,
  });
}
