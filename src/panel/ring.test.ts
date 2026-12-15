import { describe, expect, it } from "vitest";
import { arcsOf } from "./ring.js";

const none = { passed: 0, failed: 0, skipped: 0, notRun: 0, duration: 0, failures: [] };

describe("arcsOf", () => {
  it.each([
    {
      name: "every outcome in order",
      summary: { ...none, passed: 1, failed: 1, skipped: 1, notRun: 1 },
      arcs: [
        { outcome: "passed", length: 0.25, offset: 0 },
        { outcome: "failed", length: 0.25, offset: 0.25 },
        { outcome: "skipped", length: 0.25, offset: 0.5 },
        { outcome: "notRun", length: 0.25, offset: 0.75 },
      ],
    },
    {
      name: "no arc for an outcome without tests",
      summary: { ...none, passed: 3, notRun: 1 },
      arcs: [
        { outcome: "passed", length: 0.75, offset: 0 },
        { outcome: "notRun", length: 0.25, offset: 0.75 },
      ],
    },
    { name: "no arcs without tests", summary: none, arcs: [] },
  ])("gives $name", ({ summary, arcs }) => {
    expect(arcsOf(summary)).toEqual(arcs);
  });
});
