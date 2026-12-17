import type { Action } from "./move.js";

export interface Click {
  type: "click" | "dblclick" | "contextmenu";
  onChevron: boolean;
  key: string;
}

// A right-click selects too, so that the selection shows the row its context menu acts on.
export function clicked({ type, onChevron, key }: Click): Action {
  if (type === "dblclick") return { kind: "open", key };
  return { kind: type === "click" && onChevron ? "toggle" : "select", key };
}
