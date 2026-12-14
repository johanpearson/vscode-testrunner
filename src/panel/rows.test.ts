import { describe, expect, it } from "vitest";
import type { TestClass, TestProject, TestsState } from "../shared/messages.js";
import { rowsOf } from "./rows.js";

const testClass = (namespace: string, name: string, ...methods: string[]): TestClass => ({ namespace, name, methods });

const project = (name: string, ...classes: TestClass[]): TestProject => ({ path: `/${name}.csproj`, name, classes });

const shop = project(
  "Shop.Tests",
  testClass("Shop.Tests.Pricing", "PriceTests", "Adds", "Rounds"),
  testClass("Shop.Tests.Orders", "OrderTests", "Ships"),
);

const price = "/Shop.Tests.csproj|Shop.Tests.Pricing.PriceTests|";
const order = "/Shop.Tests.csproj|Shop.Tests.Orders.OrderTests|";
type Options = Partial<Pick<TestsState, "results" | "pending">> & { collapsed?: string[] };
const rows = (projects: TestProject[], { collapsed = [], results = {}, pending = {} }: Options = {}) =>
  rowsOf({ projects, results, pending }, new Set(collapsed));
const open = rows([shop]);

const counts = { total: 0, passed: 0, failed: 0, skipped: 0 };

describe("rowsOf", () => {
  it("lists each class as a section with its methods below", () => {
    expect(open).toEqual([
      {
        kind: "section",
        key: price,
        title: "PriceTests",
        location: "Shop.Tests / Pricing",
        project: "/Shop.Tests.csproj|",
        namespace: "/Shop.Tests.csproj|Shop.Tests.Pricing.",
        counts: { ...counts, total: 2 },
        open: true,
      },
      { kind: "method", key: `${price}Adds|`, name: "Adds", section: price, status: "notRun" },
      { kind: "method", key: `${price}Rounds|`, name: "Rounds", section: price, status: "notRun" },
      expect.objectContaining({ key: order, title: "OrderTests", location: "Shop.Tests / Orders" }),
      { kind: "method", key: `${order}Ships|`, name: "Ships", section: order, status: "notRun" },
    ]);
  });

  it("hides the methods of a collapsed section", () => {
    expect(rows([shop], { collapsed: [price] }).map((row) => row.key)).toEqual([price, order, `${order}Ships|`]);
  });

  it.each([
    { namespaces: ["Shop.Tests"], expected: ["P"] },
    { namespaces: ["Shop.Tests", "Shop.Tests.Orders"], expected: ["P", "P / Orders"] },
    { namespaces: ["Shop.Orders", "Shop.Ordering"], expected: ["P / Orders", "P / Ordering"] },
    { namespaces: ["Shop.A.B", "Other"], expected: ["P / Shop.A.B", "P / Other"] },
    { namespaces: ["", "Shop"], expected: ["P", "P / Shop"] },
  ])("shortens the namespaces $namespaces to $expected", ({ namespaces, expected }) => {
    const sections = rows([project("P", ...namespaces.map((name) => testClass(name, "T")))]);
    expect(sections.map((row) => row.kind === "section" && row.location)).toEqual(expected);
  });

  it("shows a nested class with a dot", () => {
    expect(rows([project("P", testClass("", "Outer+Inner"))])).toMatchObject([{ title: "Outer.Inner" }]);
  });

  it("shows the latest results, and counts them in the section", () => {
    const results: TestsState["results"] = {
      [`${price}Adds|`]: { status: "passed", duration: 12 },
      [`${price}Rounds|`]: { status: "failed", duration: 3 },
    };
    expect(rows([shop], { results, pending: { [`${price}Rounds|`]: "running" } }).slice(0, 3)).toMatchObject([
      { counts: { total: 2, passed: 1, failed: 1, skipped: 0 } },
      { status: "passed", duration: 12 },
      { status: "running", duration: 3 },
    ]);
  });
});
