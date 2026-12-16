import { describe, expect, it } from "vitest";
import type { Run } from "../shared/messages.js";
import { phaseText } from "./phase.js";

const run = (changes: Partial<Run>): Run => ({ phase: "building", failed: false, projects: 3, tests: 12, ...changes });

describe("phaseText", () => {
  it.each([
    { changes: {}, expected: "Building 3 projects…" },
    { changes: { projects: 1 }, expected: "Building 1 project…" },
    { changes: { phase: "testing" }, expected: "Running 12 tests…" },
    { changes: { phase: "testing", tests: 1 }, expected: "Running 1 test…" },
    { changes: { phase: "testing", debug: true }, expected: "Debugging 12 tests…" },
  ] satisfies { changes: Partial<Run>; expected: string }[])("says $expected", ({ changes, expected }) => {
    expect(phaseText(run(changes))).toBe(expected);
  });
});
