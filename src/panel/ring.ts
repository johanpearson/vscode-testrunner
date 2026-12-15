import type { Outcome } from "../shared/messages.js";
import type { Summary } from "./summary.js";

type Counted = Outcome | "notRun";

export interface Arc {
  outcome: Counted;
  length: number; // share of the circle
  offset: number; // share of the circle before the arc starts
}

const order: Counted[] = ["passed", "failed", "skipped", "notRun"];

export function arcsOf(summary: Summary): Arc[] {
  const total = order.reduce((sum, outcome) => sum + summary[outcome], 0);
  if (total === 0) return [];
  let offset = 0;
  return order.flatMap((outcome) => {
    const length = summary[outcome] / total;
    offset += length;
    return length > 0 ? [{ outcome, length, offset: offset - length }] : [];
  });
}
