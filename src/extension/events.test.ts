import { describe, expect, it } from "vitest";
import type { HelperEvent } from "../shared/messages.js";
import { parseHelperEvent } from "./events.js";

const project = { path: "a", name: "A", classes: [{ namespace: "Shop", name: "OrderTests", methods: ["Works"] }] };
const result = { kind: "result", path: "a", className: "T", method: "M", status: "passed", duration: 1.5 } as const;

describe("parseHelperEvent", () => {
  it.each<HelperEvent>([
    { kind: "project", project },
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
    ["a project without classes", '{"kind":"project","project":{"path":"a","name":"a"}}'],
    [
      "a method that is not text",
      '{"kind":"project","project":{"path":"a","name":"a","classes":[{"namespace":"","name":"T","methods":[1]}]}}',
    ],
  ])("turns %s into a problem", (_, line) => {
    expect(parseHelperEvent(line)).toEqual({
      kind: "problem",
      message: `The Casetree helper sent a message that could not be read: ${line}`,
    });
  });
});
