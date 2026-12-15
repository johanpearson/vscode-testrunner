import { Icon } from "./icon.js";
import type { SectionRow } from "./rows.js";

export function Section({ title, location, counts: { total, passed, failed, skipped } }: SectionRow) {
  const finished = passed + failed + skipped;
  return (
    <>
      <Icon name="chevron" className="chevron" />
      <span class="name">{title}</span>
      {finished > 0 && (
        <span class="bar">
          <span class="passed" style={{ flexGrow: passed }} />
          <span class="failed" style={{ flexGrow: failed }} />
          <span style={{ flexGrow: total - passed - failed }} />
        </span>
      )}
      <span class="count">{finished > 0 ? `${passed} of ${total}` : total}</span>
      <span class="location">{location}</span>
    </>
  );
}
