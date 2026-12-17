import { describe, expect, it } from "vitest";
import { menuContextOf, rowRequest } from "./menu.js";

describe("menuContextOf", () => {
  it.each([
    ["nothing", undefined, {}],
    ["text", "a", {}],
    [
      "every known text field",
      { key: "k", project: "p", namespace: "n", fullName: "f" },
      { key: "k", project: "p", namespace: "n", fullName: "f" },
    ],
    ["no fields that are not text, or unknown", { key: 1, project: "p", other: "o" }, { project: "p" }],
  ])("reads %s", (_, value, context) => {
    expect(menuContextOf(value)).toEqual(context);
  });
});

describe("rowRequest", () => {
  it.each([
    ["runs the row's key", { key: "k|" }, undefined, { kind: "run", prefixes: ["k|"] }],
    ["debugs the row's key", { key: "k|" }, { debug: true }, { kind: "run", prefixes: ["k|"], debug: true }],
    ["asks for nothing without a key", { project: "p|" }, undefined, undefined],
  ] as const)("%s", (_, context, debug, request) => {
    expect(rowRequest(context, debug)).toEqual(request);
  });
});
