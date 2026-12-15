import { describe, expect, it } from "vitest";
import { menuContextOf } from "./menu.js";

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
