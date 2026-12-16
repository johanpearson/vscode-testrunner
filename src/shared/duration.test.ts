import { expect, it } from "vitest";
import { formatDuration } from "./duration.js";

it.each([
  [0.4, "<1 ms"],
  [12.6, "13 ms"],
  [999.7, "1.0 s"],
  [1250, "1.3 s"],
  [59_970, "1 min 0 s"],
  [125_000, "2 min 5 s"],
])("shows %d ms as %s", (milliseconds, text) => {
  expect(formatDuration(milliseconds)).toBe(text);
});
