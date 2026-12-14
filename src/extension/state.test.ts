import { describe, expect, it } from "vitest";
import type { HelperEvent, PanelState, TestProject } from "../shared/messages.js";
import { applyEvent, loadingState } from "./state.js";

const project = (path: string, method = "Works"): TestProject => ({
  path,
  name: path,
  classes: [{ namespace: "Shop", name: "OrderTests", methods: [method] }],
});

const after = (...events: HelperEvent[]): PanelState => events.reduce(applyEvent, loadingState);

describe("applyEvent", () => {
  it.each([
    {
      name: "adds projects while loading",
      events: [
        { kind: "project", project: project("a") },
        { kind: "project", project: project("b") },
      ],
      expected: { projects: [project("a"), project("b")] },
    },
    {
      name: "replaces a project in place",
      events: [
        { kind: "project", project: project("a") },
        { kind: "project", project: project("b") },
        { kind: "project", project: project("a", "Renamed") },
      ],
      expected: { projects: [project("a", "Renamed"), project("b")] },
    },
    { name: "stops loading", events: [{ kind: "loaded" }], expected: { loading: false } },
    {
      name: "lists a repeated problem once",
      events: [
        { kind: "problem", message: "x" },
        { kind: "problem", message: "x" },
      ],
      expected: { problems: ["x"] },
    },
  ] satisfies { name: string; events: HelperEvent[]; expected: object }[])("$name", ({ events, expected }) => {
    expect(after(...events)).toEqual({ ...loadingState, ...expected });
  });

  it("ignores events that arrive after the helper stopped", () => {
    const stopped: PanelState = { kind: "stopped", message: "x" };
    expect(applyEvent(stopped, { kind: "loaded" })).toBe(stopped);
  });
});
