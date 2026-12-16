import { describe, expect, it } from "vitest";
import type { HelperEvent, TestLocation } from "../shared/messages.js";
import { parseHelperEvent } from "./events.js";

const cases = [{ name: "Adds(1)" }, { name: "Adds(1)", fixture: '("SEK")', occurrence: 2 }];
const methods = [
  { name: "Works", cases: [] },
  { name: "Adds", cases },
];
const project = { path: "a", name: "A", classes: [{ namespace: "Shop", name: "OrderTests", methods }] };
const withCase = (item: Record<string, unknown>) =>
  JSON.stringify({
    kind: "project",
    project: { ...project, classes: [{ namespace: "", name: "T", methods: [{ name: "M", cases: [item] }] }] },
    locations: [],
  });
const extent = { file: "a.cs", start: { line: 2, character: 4 }, end: { line: 3, character: 30 } };
const locations: TestLocation[] = [
  { className: "Shop.OrderTests", file: "a.cs", line: 1, character: 4, extents: [extent, { ...extent, file: "c.cs" }] },
  { className: "Shop.OrderTests", method: "Works", file: "a.cs", line: 3, character: 16, extents: [extent] },
  { className: "Shop.OrderTests", method: "Adds", case: { name: "Adds(1)" }, file: "a.cs", line: 5, character: 4 },
  { className: "Shop.OrderTests", method: "Fed", dataSource: true, file: "b.cs", line: 9, character: 4 },
];
const located = (location: Record<string, unknown>) =>
  JSON.stringify({ kind: "project", project, locations: [{ ...locations[0], ...location }] });
const result = { kind: "result", path: "a", className: "T", method: "M", status: "passed", duration: 1.5 } as const;

const unreadable = [
  ["text", "hello"],
  ["null", "null"],
  ["an unknown kind", '{"kind":"other"}'],
  ["a problem without a message", '{"kind":"problem"}'],
  ["a phase that does not exist", '{"kind":"phase","phase":"resting"}'],
  ["a result without a status", JSON.stringify({ ...result, status: undefined })],
  ["a result with a status that does not exist", JSON.stringify({ ...result, status: "lost" })],
  ["a result with a duration that is not a number", JSON.stringify({ ...result, duration: "1" })],
  ["a result with a case without a name", JSON.stringify({ ...result, case: { fixture: "(1)" } })],
  ["a result with details that are not an object", JSON.stringify({ ...result, details: "m" })],
  ["a result with a message that is not text", JSON.stringify({ ...result, details: { message: 1 } })],
  ["a result with output that is not text", JSON.stringify({ ...result, details: { output: ["o"] } })],
  ["a project without classes", '{"kind":"project","project":{"path":"a","name":"a"},"locations":[]}'],
  ["a project without locations", JSON.stringify({ kind: "project", project })],
  [
    "a location without a line",
    JSON.stringify({ kind: "project", project, locations: [{ className: "T", file: "a.cs", character: 0 }] }),
  ],
  ["a location with a case without a name", located({ method: "M", case: {} })],
  ["a location with a data source that is not true", located({ dataSource: false })],
  ["a location with a method that is not text", located({ method: 1 })],
  ["a location with extents that are not a list", located({ extents: extent })],
  ["an extent without an end", located({ extents: [{ ...extent, end: undefined }] })],
  ["an extent with a start without a character", located({ extents: [{ ...extent, start: { line: 1 } }] })],
  ["an extent without a file", located({ extents: [{ ...extent, file: undefined }] })],
  [
    "a method without cases",
    '{"kind":"project","project":{"path":"a","name":"a","classes":[{"namespace":"","name":"T","methods":[{"name":"M"}]}]},"locations":[]}',
  ],
  ["an attach event without a process", '{"kind":"attach","processId":"12","projectName":"A"}'],
  ["an attach event without a project", '{"kind":"attach","processId":12}'],
  ["a case without a name", withCase({ fixture: "(1)" })],
  ["a case with a fixture that is not text", withCase({ name: "M", fixture: 1 })],
  ["a case with an occurrence that is not a number", withCase({ name: "M", occurrence: "2" })],
];

describe("parseHelperEvent", () => {
  it.each<HelperEvent>([
    { kind: "project", project, locations },
    { kind: "loaded" },
    { kind: "problem", message: "no" },
    { kind: "phase", phase: "testing" },
    result,
    { ...result, case: { name: "M(1)", fixture: "(2)", occurrence: 2 } },
    { ...result, status: "failed", details: { message: "m", stackTrace: "s", output: "o", errors: "e", info: "i" } },
    { ...result, details: {} },
    { kind: "runProblem", message: "no" },
    { kind: "finished" },
    { kind: "attach", processId: 12, projectName: "A" },
  ])("reads a $kind event", (event) => {
    expect(parseHelperEvent(JSON.stringify(event))).toEqual(event);
  });

  it.each(unreadable)("turns %s into a problem", (_, line) => {
    expect(parseHelperEvent(line)).toEqual({
      kind: "problem",
      message: `The Casetree helper sent a message that could not be read: ${line}`,
    });
  });
});
