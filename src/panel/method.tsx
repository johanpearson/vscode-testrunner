import { togetherText } from "./attributes.js";
import { formatDuration } from "../shared/duration.js";
import { Icon } from "./icon.js";
import type { CaseRow, MethodRow } from "./rows.js";

// A method, or one of its cases. Hovering the name shows the full name.
export function Method(row: MethodRow | CaseRow) {
  const { name, title, status, duration } = row;
  return (
    <>
      <Icon name={status} className={`status ${status}`} />
      <span class="name" title={title}>
        {name}
      </span>
      {row.kind === "case" && row.together && (
        <span class="note" title={`VSTest ${togetherText}`}>
          together
        </span>
      )}
      {duration !== undefined && <span class="duration">{formatDuration(duration)}</span>}
    </>
  );
}
