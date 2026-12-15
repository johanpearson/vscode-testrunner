import type { Run } from "../shared/messages.js";

export function phaseText({ phase, projects, tests }: Run): string {
  return phase === "building" ? `Building ${count(projects, "project")}…` : `Running ${count(tests, "test")}…`;
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? "" : "s"}`;
}
