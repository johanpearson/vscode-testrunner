import { formatDuration } from "./duration.js";
import type { Summary } from "./summary.js";

interface GroupDetailsProps {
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
      <p>{counts.join(", ")}</p>
      {failures.length > 0 && <h3>{failed > failures.length ? `First ${failures.length} failed` : "Failed"}</h3>}
      {failures.map(({ key, title: name }) => (
        <button key={key} class="link" onClick={() => select(key)}>
          {name}
        </button>
      ))}
    </>
  );
}
