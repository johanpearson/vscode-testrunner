import { describe, expect, it } from "vitest";
import { dragResize, keyResize } from "./resize.js";

// Sizes are the details' share of the panel. The details are below or to the right of the tree.
describe("keyResize", () => {
  it.each([
    { key: "ArrowUp", before: 0.4, after: 0.41 },
    { key: "ArrowLeft", before: 0.4, after: 0.41 },
    { key: "ArrowDown", before: 0.4, after: 0.39 },
    { key: "ArrowRight", before: 0.4, after: 0.39 },
    { key: "ArrowUp", before: 0.8, after: 0.8 },
    { key: "ArrowDown", before: 0.2, after: 0.2 },
    { key: "Home", before: 0.4, after: 0.8 },
    { key: "End", before: 0.4, after: 0.2 },
  ])("$key at $before of a 1000 px panel gives $after", ({ key, before, after }) => {
    expect(keyResize({ size: before, key, total: 1000 })).toBeCloseTo(after);
  });

  it("ignores other keys", () => {
    expect(keyResize({ size: 0.4, key: "Enter", total: 1000 })).toBeUndefined();
  });
});

describe("dragResize", () => {
  it.each([
    { offset: 600, size: 0.4 },
    { offset: 950, size: 0.2 },
    { offset: 10, size: 0.8 },
  ])("a separator at $offset of 1000 px gives $size", ({ offset, size }) => {
    expect(dragResize({ offset, total: 1000 })).toBeCloseTo(size);
  });
});
