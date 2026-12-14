import type { PanelMessage, PanelState } from "../shared/messages.js";

export interface Notice {
  text: string;
  button?: { label: string; sends: PanelMessage["kind"] };
}

// What the panel says when there are no tests to list.
export function noticeOf(state: PanelState): Notice | undefined {
  switch (state.kind) {
    case "noFolder":
      return {
        text: "Open a folder with C# tests to see them here.",
        button: { label: "Open folder", sends: "openFolder" },
      };
    case "untrusted":
      return {
        text: "Casetree reads, builds and runs your projects, so it waits until you trust this workspace.",
        button: { label: "Manage trust", sends: "trust" },
      };
    case "stopped":
      return { text: state.message, button: { label: "Try again", sends: "restart" } };
    case "tests":
      if (state.projects.length > 0) return undefined;
      return { text: state.loading ? "Looking for tests..." : "No NUnit tests were found in this folder." };
  }
}
