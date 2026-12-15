import { useMemo } from "preact/hooks";
import type { Outcome } from "../shared/messages.js";
import { type DiffLine, differenceOf } from "./difference.js";

interface DifferenceProps {
  status: Outcome;
  message: string | undefined;
}

const prefixes = { same: "  ", expected: "- ", actual: "+ " };

export function Difference({ status, message }: DifferenceProps) {
  // The state arrives up to every 100 ms during a run, and a long diff takes tens of milliseconds.
  const lines = useMemo(() => (status === "failed" && message ? differenceOf(message) : undefined), [status, message]);
  if (!lines) return null;
  return (
    <div>
      <h3>Difference</h3>
      <pre class="difference">{lines.map(lineOf)}</pre>
    </div>
  );
}

// The prefix says which side a line is from without color.
function lineOf(line: DiffLine, index: number) {
  return (
    <div key={index} class={line.kind}>
      {prefixes[line.kind]}
      {line.kind === "same"
        ? line.text
        : line.parts.map(({ text, changed }, part) => (changed ? <mark key={part}>{text}</mark> : text))}
    </div>
  );
}
