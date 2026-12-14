import { describe, expect, it } from "vitest";
import type { TestClass, TestProject } from "../shared/messages.js";
import { rowsOf } from "./rows.js";

const testClass = (namespace: string, name: string, ...methods: string[]): TestClass => ({ namespace, name, methods });

const project = (name: string, ...classes: TestClass[]): TestProject => ({ path: `/${name}.csproj`, name, classes });

const shop = project(
  "Shop.Tests",
  testClass("Shop.Tests.Pricing", "PriceTests", "Adds", "Rounds"),
  testClass("Shop.Tests.Orders", "OrderTests", "Ships"),
);

const price = "/Shop.Tests.csproj|Shop.Tests.Pricing.PriceTests";
const order = "/Shop.Tests.csproj|Shop.Tests.Orders.OrderTests";
const open = rowsOf([shop], new Set());

describe("rowsOf", () => {
  it("lists each class as a section with its methods below", () => {
    expect(open).toEqual([
      { kind: "section", key: price, title: "PriceTests", location: "Shop.Tests / Pricing", count: 2, open: true },
      { kind: "method", key: `${price}|Adds`, name: "Adds", section: price },
      { kind: "method", key: `${price}|Rounds`, name: "Rounds", section: price },
      { kind: "section", key: order, title: "OrderTests", location: "Shop.Tests / Orders", count: 1, open: true },
      { kind: "method", key: `${order}|Ships`, name: "Ships", section: order },
    ]);
  });

  it("hides the methods of a collapsed section", () => {
    expect(rowsOf([shop], new Set([price])).map((row) => row.key)).toEqual([price, order, `${order}|Ships`]);
  });

  it.each([
    { namespaces: ["Shop.Tests"], expected: ["P"] },
    { namespaces: ["Shop.Tests", "Shop.Tests.Orders"], expected: ["P", "P / Orders"] },
    { namespaces: ["Shop.Orders", "Shop.Ordering"], expected: ["P / Orders", "P / Ordering"] },
    { namespaces: ["Shop.A.B", "Other"], expected: ["P / Shop.A.B", "P / Other"] },
    { namespaces: ["", "Shop"], expected: ["P", "P / Shop"] },
  ])("shortens the namespaces $namespaces to $expected", ({ namespaces, expected }) => {
    const rows = rowsOf([project("P", ...namespaces.map((name) => testClass(name, "T")))], new Set());
    expect(rows.map((row) => row.kind === "section" && row.location)).toEqual(expected);
  });

  it("shows a nested class with a dot", () => {
    expect(rowsOf([project("P", testClass("", "Outer+Inner"))], new Set())).toMatchObject([{ title: "Outer.Inner" }]);
  });
});
