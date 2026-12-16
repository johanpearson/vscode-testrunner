import { describe, expect, it } from "vitest";
import { savedOf } from "./saved.js";

const defaults = { collapsed: [], below: 0.4, beside: 0.5 };

describe("savedOf", () => {
  it.each([
    { name: "nothing saved", value: undefined, saved: defaults },
    {
      name: "the collapsed keys saved before sizes",
      value: ["a", 1, "b"],
      saved: { ...defaults, collapsed: ["a", "b"] },
    },
    {
      name: "a full state",
      value: { collapsed: ["a"], below: 0.3, beside: 0.7, selected: "a|" },
      saved: { collapsed: ["a"], below: 0.3, beside: 0.7, selected: "a|" },
    },
    {
      name: "sizes outside the limits",
      value: { collapsed: [], below: 0.05, beside: 0.95 },
      saved: { ...defaults, below: 0.2, beside: 0.8 },
    },
    {
      name: "values of the wrong type",
      value: { collapsed: "a", below: "0.3", beside: null, selected: 1 },
      saved: defaults,
    },
  ])("reads $name", ({ value, saved }) => {
    expect(savedOf(value)).toEqual(saved);
  });
});
