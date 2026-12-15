import { useMemo } from "preact/hooks";
import type { DetailsMessage, TestsState } from "../shared/messages.js";
import { GroupDetails } from "./group-details.js";
import { rowsOf } from "./rows.js";
import { hasCases, summaryOf } from "./summary.js";
import { TestDetails } from "./test-details.js";

interface DetailsAreaProps {
  tests: TestsState;
  selected: string | undefined;
  details: DetailsMessage | undefined; // of the selected row when its key matches
  select: (key: string) => void;
  openFile: (file: string, line: number) => void;
}

const allOpen = new Set<string>();

export function DetailsArea({ tests, selected, details, select, openFile }: DetailsAreaProps) {
  // shortcut: every row is made again for each state, #23 measures if this is too slow with thousands of tests
  const rows = useMemo(() => (selected === undefined ? [] : rowsOf(tests, allOpen)), [tests, selected]);
  const row = rows.find(({ key }) => key === selected);
  return (
    <section class="details" aria-label="Test details">
      {!row ? (
        <p class="hint">Select a test to see its result</p>
      ) : row.kind === "section" || hasCases(rows, row.key) ? (
        <GroupDetails summary={summaryOf(tests, rows, row.key)} title={row.title} select={select} />
      ) : (
        <TestDetails
          row={row}
          result={tests.results[row.key]}
          details={details?.key === row.key ? details.details : undefined}
          openFile={openFile}
        />
      )}
    </section>
  );
}
