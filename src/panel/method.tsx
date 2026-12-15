import { formatDuration } from "./duration.js";
import { Icon } from "./icon.js";
import type { MethodRow } from "./rows.js";

export function Method({ name, status, duration }: MethodRow) {
  return (
    <>
      <Icon name={status} className={`status ${status}`} />
      <span class="name" title={name}>
        {name}
      </span>
      {duration !== undefined && <span class="duration">{formatDuration(duration)}</span>}
    </>
  );
}
