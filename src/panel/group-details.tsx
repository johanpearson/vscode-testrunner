import { formatDuration } from "../shared/duration.js";
import { arcsOf } from "./ring.js";
import { Ring } from "./ring-view.js";
import type { Summary } from "./summary.js";

export interface GroupDetailsProps {
  summary: Summary;
  title: string;
  select: (key: string) => void;
}

export function GroupDetails({ summary, title, select }: GroupDetailsProps) {
  const { passed, failed, skipped, notRun, duration, failures } = summary;
  const counts = [`${passed} passed`, `${failed} failed`, `${skipped} skipped`, `${notRun} not run`];
  if (duration > 0) counts.push(formatDuration(duration));
  return (
    <>
      <h2>{title}</h2>
      <div class="totals">
        <Ring arcs={arcsOf(summary)} />
        <p>{counts.join(", ")}</p>
      </div>
      {failures.length > 0 && <h3>{failed > failures.length ? `First ${failures.length} failed` : "Failed"}</h3>}
      {failures.map(({ key, title: name }) => (
        <button key={key} class="link" onClick={() => select(key)}>
          {name}
        </button>
      ))}
    </>
  );
}
