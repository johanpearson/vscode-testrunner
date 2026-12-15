import { describe, expect, it } from "vitest";
import type { HelperEvent } from "../shared/messages.js";
import { parseHelperEvent } from "./events.js";

const project = { path: "a", name: "A", classes: [{ namespace: "Shop", name: "OrderTests", methods: ["Works"] }] };
const locations = [
  { className: "Shop.OrderTests", file: "a.cs", line: 1, character: 4 },
  { className: "Shop.OrderTests", method: "Works", file: "a.cs", line: 3, character: 16 },
];
const result = { kind: "result", path: "a", className: "T", method: "M", status: "passed", duration: 1.5 } as const;

describe("parseHelperEvent", () => {
  it.each<HelperEvent>([
    { kind: "project", project, locations },
    { kind: "loaded" },
    { kind: "problem", message: "no" },
    { kind: "phase", phase: "testing" },
    result,
    { kind: "runProblem", message: "no" },
    { kind: "finished" },
  ])("reads a $kind event", (event) => {
    expect(parseHelperEvent(JSON.stringify(event))).toEqual(event);
  });

  it.each([
    ["text", "hello"],
    ["null", "null"],
    ["an unknown kind", '{"kind":"other"}'],
    ["a problem without a message", '{"kind":"problem"}'],
    ["a phase that does not exist", '{"kind":"phase","phase":"resting"}'],
    ["a result without a status", JSON.stringify({ ...result, status: undefined })],
    ["a result with a status that does not exist", JSON.stringify({ ...result, status: "lost" })],
    ["a result with a duration that is not a number", JSON.stringify({ ...result, duration: "1" })],
    ["a project without classes", '{"kind":"project","project":{"path":"a","name":"a"},"locations":[]}'],
    ["a project without locations", JSON.stringify({ kind: "project", project })],
    [
      "a location without a line",
      JSON.stringify({ kind: "project", project, locations: [{ className: "T", file: "a.cs", character: 0 }] }),
    ],
    [
      "a location with a method that is not text",
      JSON.stringify({ kind: "project", project, locations: [{ ...locations[0], method: 1 }] }),
    ],
    [
      "a method that is not text",
      '{"kind":"project","project":{"path":"a","name":"a","classes":[{"namespace":"","name":"T","methods":[1]}]},"locations":[]}',
    ],
  ])("turns %s into a problem", (_, line) => {
    expect(parseHelperEvent(line)).toEqual({
      kind: "problem",
      message: `The Casetree helper sent a message that could not be read: ${line}`,
    });
  });
});
