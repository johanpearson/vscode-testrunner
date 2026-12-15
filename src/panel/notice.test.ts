import { describe, expect, it } from "vitest";
import type { PanelState, TestsState } from "../shared/messages.js";
import { noticeOf } from "./notice.js";

const tests: TestsState = {
  kind: "tests",
  loading: false,
  problems: [],
  projects: [],
  results: {},
  pending: {},
  run: undefined,
  runProblems: [],
  canRepeat: false,
  dataSources: [],
};

describe("noticeOf", () => {
  it.each<{ state: PanelState; text: RegExp; button?: string }>([
    { state: { kind: "noFolder" }, text: /Open a folder/, button: "openFolder" },
    { state: { kind: "untrusted" }, text: /trust this workspace/, button: "trust" },
    { state: { kind: "stopped", message: "Broken." }, text: /^Broken\.$/, button: "restart" },
    { state: { ...tests, loading: true }, text: /Looking for tests/ },
    { state: tests, text: /No NUnit tests/ },
    { state: { ...tests, problems: ["x"] }, text: /could not be read/ },
    { state: { ...tests, problems: ["x"], loading: true }, text: /Looking for tests/ },
  ])("$state.kind explains what to do", ({ state, text, button }) => {
    const notice = noticeOf(state);
    expect(notice?.text).toMatch(text);
    expect(notice?.button?.sends).toBe(button);
  });

  it("is not needed when there are tests", () => {
    const project = { path: "a", name: "A", classes: [] };
    expect(noticeOf({ ...tests, projects: [project] })).toBeUndefined();
  });
});
