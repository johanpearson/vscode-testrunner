import { describe, expect, it } from "vitest";
import type { HelperEvent } from "../shared/messages.js";
import { parseHelperEvent } from "./events.js";

const project = { path: "a", name: "A", classes: [{ namespace: "Shop", name: "OrderTests", methods: ["Works"] }] };

describe("parseHelperEvent", () => {
  it.each<HelperEvent>([{ kind: "project", project }, { kind: "loaded" }, { kind: "problem", message: "no" }])(
    "reads a $kind event",
    (event) => {
      expect(parseHelperEvent(JSON.stringify(event))).toEqual(event);
    },
  );

  it.each([
    ["text", "hello"],
    ["null", "null"],
    ["an unknown kind", '{"kind":"other"}'],
    ["a problem without a message", '{"kind":"problem"}'],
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
