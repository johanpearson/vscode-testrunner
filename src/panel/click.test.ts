import { expect, it } from "vitest";
import { clicked } from "./click.js";

it.each([
  { type: "click", onChevron: false, kind: "select" },
  { type: "click", onChevron: true, kind: "toggle" },
  { type: "contextmenu", onChevron: false, kind: "select" },
  { type: "contextmenu", onChevron: true, kind: "select" },
  { type: "dblclick", onChevron: false, kind: "open" },
] as const)("a $type, on the chevron: $onChevron, does $kind", ({ type, onChevron, kind }) => {
  expect(clicked({ type, onChevron, key: "k|" })).toEqual({ kind, key: "k|" });
});
