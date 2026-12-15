import type { Run } from "../shared/messages.js";

export function phaseText({ phase, projects, tests, debug }: Run): string {
  if (phase === "building") return `Building ${count(projects, "project")}…`;
  return `${debug ? "Debugging" : "Running"} ${count(tests, "test")}…`;
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? "" : "s"}`;
}
