import type { Outcome } from "./messages.js";

export type Status = "notRun" | "queued" | "running" | Outcome;

// The first status in this list that a case has is the status of its method.
export const outcomeOrder: Outcome[] = ["failed", "passed", "skipped"];
const precedence: Status[] = ["running", "queued", ...outcomeOrder];

export function combined(statuses: Status[]): Status {
  return precedence.find((status) => statuses.includes(status)) ?? "notRun";
}
