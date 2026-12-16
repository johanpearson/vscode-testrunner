import type { Details, Result } from "../shared/messages.js";
import { statusTexts } from "./attributes.js";
import { detailsSections } from "./details.js";
import { Difference } from "./difference-view.js";
import { formatDuration } from "../shared/duration.js";
import { Icon } from "./icon.js";
import type { CaseRow, MethodRow } from "./rows.js";
import { Stack } from "./stack-view.js";

interface TestDetailsProps {
  row: MethodRow | CaseRow;
  result: Result | undefined;
  details: Details | undefined;
  openFile: (file: string, line: number) => void;
}

export function TestDetails({ row: { title, status, duration }, result, details, openFile }: TestDetailsProps) {
  const sections = result && details ? detailsSections(result.status, details) : [];
  const summary = [status === "notRun" ? "Not run yet" : capitalized(statusTexts[status])];
  if (duration !== undefined) summary.push(formatDuration(duration));
  return (
    <>
      <h2>
        <Icon name={status} className={`status ${status}`} />
        <span>{title}</span>
      </h2>
      <p>{summary.join(", ")}</p>
      {result && <Difference status={result.status} message={details?.message} />}
      {sections.map(({ name, heading, text }) => (
        <div key={name}>
          <h3>{heading}</h3>
          <pre>{name === "stackTrace" ? <Stack trace={text} openFile={openFile} /> : text}</pre>
        </div>
      ))}
    </>
  );
}

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
