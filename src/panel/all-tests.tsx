import { GroupDetails, type GroupDetailsProps } from "./group-details.js";
import { arcsOf } from "./ring.js";

// With no row selected, the details sum up every test's latest result.
export function AllTests({ summary, select }: Pick<GroupDetailsProps, "summary" | "select">) {
  if (arcsOf(summary).length === 0) return <p class="hint">Select a test to see its result</p>;
  return <GroupDetails summary={summary} title="All tests" select={select} />;
}
