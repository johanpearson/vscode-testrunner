import type { PanelState } from "../shared/messages.js";

export interface Notice {
  text: string;
  button?: { label: string; sends: "restart" | "trust" | "openFolder" };
}

export function noticeOf(state: PanelState): Notice | undefined {
  switch (state.kind) {
    case "noFolder":
      return {
        text: "Open a folder with C# tests to see them here.",
        button: { label: "Open folder", sends: "openFolder" },
      };
    case "untrusted":
      return {
        text: "Reading a C# project can run code from it, so Casetree waits until you trust this workspace.",
        button: { label: "Manage trust", sends: "trust" },
      };
    case "stopped":
      return { text: state.message, button: { label: "Try again", sends: "restart" } };
    case "tests":
      return state.projects.length > 0 ? undefined : { text: emptyText(state) };
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

function emptyText({ loading, problems }: Extract<PanelState, { kind: "tests" }>): string {
  if (loading) return "Looking for tests...";
  if (problems.length > 0)
    return "Some projects could not be read, and no tests were found. Open the problems above for details.";
  return "No NUnit tests were found in this folder.";
}
