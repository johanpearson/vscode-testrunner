import { describe, expect, it } from "vitest";
import type { PanelState } from "../shared/messages.js";
import { noticeOf } from "./notice.js";

const tests = { kind: "tests", loading: false, problems: [], projects: [] } as const;

describe("noticeOf", () => {
  it.each<{ state: PanelState; text: RegExp; button?: string }>([
    { state: { kind: "noFolder" }, text: /Open a folder/, button: "openFolder" },
    { state: { kind: "untrusted" }, text: /trust this workspace/, button: "trust" },
    { state: { kind: "stopped", message: "Broken." }, text: /^Broken\.$/, button: "restart" },
    { state: { ...tests, problems: [], projects: [], loading: true }, text: /Looking for tests/ },
    { state: { ...tests, problems: [], projects: [] }, text: /No NUnit tests/ },
  ])("$state.kind explains what to do", ({ state, text, button }) => {
    const notice = noticeOf(state);
    expect(notice?.text).toMatch(text);
    expect(notice?.button?.sends).toBe(button);
  });

  it("is not needed when there are tests", () => {
    const project = { path: "a", name: "A", classes: [] };
    expect(noticeOf({ ...tests, problems: [], projects: [project] })).toBeUndefined();
  });
});
