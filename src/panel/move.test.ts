import { describe, expect, it } from "vitest";
import { plain } from "../shared/plain.js";
import { move } from "./move.js";
import { rowsOf } from "./rows.js";

const shop = {
  path: "shop",
  name: "Shop",
  classes: [
    {
      namespace: "",
      name: "PriceTests",
      methods: [...plain("Adds"), { name: "Rounds", cases: [{ name: "Rounds(1)" }] }],
    },
    { namespace: "", name: "OrderTests", methods: plain("Ships") },
  ],
};
const price = "shop|PriceTests|";
const order = "shop|OrderTests|";
const rounds1 = `${price}Rounds||Rounds(1)|`;
const rowsWith = (collapsed: string[]) =>
  rowsOf({ projects: [shop], results: {}, pending: {}, dataSources: [] }, new Set(collapsed));
const open = rowsWith([]);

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
    { key: "ArrowDown", from: `${price}Rounds|`, to: rounds1 },
    { key: "ArrowLeft", from: rounds1, to: `${price}Rounds|` },
    { key: "ArrowDown", from: undefined, to: price },
    { key: "ArrowDown", from: "gone", to: price },
  ])("$key from $from selects $to", ({ key, from, to }) => {
    expect(move({ rows: open, selected: from, key })).toEqual({ kind: "select", key: to });
  });

  it.each([
    { key: "ArrowLeft", collapsed: [], to: { kind: "toggle", key: price } },
    { key: "ArrowRight", collapsed: [price], to: { kind: "toggle", key: price } },
    { key: "Enter", collapsed: [], to: { kind: "open", key: price } },
    { key: "Escape", collapsed: [], to: { kind: "clear" } },
    { key: "a", collapsed: [], to: undefined },
  ])("$key on a section with collapsed $collapsed gives $to.kind", ({ key, collapsed, to }) => {
    expect(
      move({
        rows: rowsWith(collapsed),
        selected: price,
        key,
      }),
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
