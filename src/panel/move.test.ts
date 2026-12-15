import { describe, expect, it } from "vitest";
import { move } from "./move.js";
import { rowsOf } from "./rows.js";

const shop = {
  path: "shop",
  name: "Shop",
  classes: [
    { namespace: "", name: "PriceTests", methods: ["Adds", "Rounds"] },
    { namespace: "", name: "OrderTests", methods: ["Ships"] },
  ],
};
const price = "shop|PriceTests|";
const order = "shop|OrderTests|";
const open = rowsOf({ projects: [shop], results: {}, pending: {} }, new Set());

describe("move", () => {
  it.each([
    { key: "ArrowDown", from: price, to: `${price}Adds|` },
    { key: "ArrowUp", from: `${price}Adds|`, to: price },
    { key: "ArrowUp", from: price, to: price },
    { key: "ArrowDown", from: `${order}Ships|`, to: `${order}Ships|` },
    { key: "Home", from: order, to: price },
    { key: "End", from: price, to: `${order}Ships|` },
    { key: "ArrowLeft", from: `${price}Rounds|`, to: price },
    { key: "ArrowRight", from: price, to: `${price}Adds|` },
    { key: "ArrowDown", from: undefined, to: price },
    { key: "ArrowDown", from: "gone", to: price },
  ])("$key from $from selects $to", ({ key, from, to }) => {
    expect(move({ rows: open, selected: from, key })).toEqual({ kind: "select", key: to });
  });

  it.each([
    { key: "ArrowLeft", collapsed: [], to: { kind: "toggle", key: price } },
    { key: "ArrowRight", collapsed: [price], to: { kind: "toggle", key: price } },
    { key: "Enter", collapsed: [], to: { kind: "toggle", key: price } },
    { key: "a", collapsed: [], to: undefined },
  ])("$key on a section with collapsed $collapsed gives $to.kind", ({ key, collapsed, to }) => {
    expect(
      move({ rows: rowsOf({ projects: [shop], results: {}, pending: {} }, new Set(collapsed)), selected: price, key }),
    ).toEqual(to);
  });

  it("opens a test on Enter", () => {
    expect(move({ rows: open, selected: `${price}Adds|`, key: "Enter" })).toEqual({
      kind: "open",
      key: `${price}Adds|`,
    });
  });

  it("does nothing in an empty list", () => {
    expect(move({ rows: [], selected: undefined, key: "ArrowDown" })).toBeUndefined();
  });
});
