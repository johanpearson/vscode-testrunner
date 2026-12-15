import { describe, expect, it } from "vitest";
import type { Case, TestClass, TestProject, TestsState } from "../shared/messages.js";
import { plain } from "../shared/plain.js";
import { rowsOf } from "./rows.js";

const testClass = (namespace: string, name: string, ...methods: string[]): TestClass => ({
  namespace,
  name,
  methods: plain(...methods),
});

const project = (name: string, ...classes: TestClass[]): TestProject => ({ path: `/${name}.csproj`, name, classes });

const shop = project(
  "Shop.Tests",
  testClass("Shop.Tests.Pricing", "PriceTests", "Adds", "Rounds"),
  testClass("Shop.Tests.Orders", "OrderTests", "Ships"),
);

const price = "/Shop.Tests.csproj|Shop.Tests.Pricing.PriceTests|";
const order = "/Shop.Tests.csproj|Shop.Tests.Orders.OrderTests|";
type Options = Partial<Pick<TestsState, "results" | "pending" | "dataSources">> & { collapsed?: string[] };
const rows = (
  projects: TestProject[],
  { collapsed = [], results = {}, pending = {}, dataSources = [] }: Options = {},
) => rowsOf({ projects, results, pending, dataSources }, new Set(collapsed));
const open = rows([shop]);

const counts = { total: 0, passed: 0, failed: 0, skipped: 0 };
const method = ({ section, name, title }: { section: string; name: string; title: string }) => ({
  kind: "method",
  key: `${section}${name}|`,
  name,
  title,
  section,
  status: "notRun",
  hasDataSource: false,
});

// A class whose one method has these cases.
const withCases = (...cases: Case[]): TestProject =>
  project("P", { namespace: "Shop", name: "Prices", methods: [{ name: "Adds", cases }] });
const adds = "/P.csproj|Shop.Prices|Adds|";
const caseRows = (cases: Case[], options?: Options) => rows([withCases(...cases)], options).slice(2);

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
      method({ section: price, name: "Adds", title: "Shop.Tests.Pricing.PriceTests.Adds" }),
      method({ section: price, name: "Rounds", title: "Shop.Tests.Pricing.PriceTests.Rounds" }),
      expect.objectContaining({ key: order, title: "OrderTests", location: "Shop.Tests / Orders" }),
      method({ section: order, name: "Ships", title: "Shop.Tests.Orders.OrderTests.Ships" }),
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

  it("lists the cases below their method and shows only what differs", () => {
    const cases = [
      { name: "Adds(1,2,3)" },
      { name: "Ten percent off" },
      { name: "Adds(1)", fixture: '("SEK",2)' },
      { name: "Adds", fixture: '("SEK",2)' },
      { name: "Adds", fixture: "Shop.Box<Int32>" },
    ];
    expect(caseRows(cases)).toEqual([
      {
        kind: "case",
        key: `${adds}|Adds(1,2,3)|`,
        name: "(1,2,3)",
        title: "Shop.Prices.Adds(1,2,3)",
        method: adds,
        section: "/P.csproj|Shop.Prices|",
        status: "notRun",
        together: false,
        hasDataSource: false,
      },
      expect.objectContaining({ name: "Ten percent off", title: "Shop.Prices.Ten percent off" }),
      expect.objectContaining({ name: '("SEK",2) (1)', title: 'Shop.Prices("SEK",2).Adds(1)' }),
      expect.objectContaining({ name: '("SEK",2)', title: 'Shop.Prices("SEK",2).Adds' }),
      expect.objectContaining({ name: "Shop.Box<Int32>", title: "Shop.Box<Int32>.Adds" }),
    ]);
  });

  it("marks cases with the same name, which run together", () => {
    const cases = [{ name: "Same" }, { name: "Same", occurrence: 2 }, { name: "Same", fixture: "(1)" }];
    expect(caseRows(cases).map((row) => row.kind === "case" && row.together)).toEqual([true, true, false]);
  });

  const [first, second] = [`${adds}|Adds(1)|`, `${adds}|Adds(2)|`];
  const twoCases = [{ name: "Adds(1)" }, { name: "Adds(2)" }];
  it.each<{ name: string; options: Options; expected: object }>([
    {
      name: "fails when a case failed, and adds up the durations",
      options: { results: { [first]: { status: "passed", duration: 2 }, [second]: { status: "failed", duration: 3 } } },
      expected: { status: "failed", duration: 5 },
    },
    {
      name: "runs while a case runs",
      options: { results: { [first]: { status: "failed", duration: 2 } }, pending: { [second]: "running" } },
      expected: { status: "running" },
    },
    { name: "waits while a case waits", options: { pending: { [first]: "queued" } }, expected: { status: "queued" } },
    {
      name: "waits while the method itself waits",
      options: { pending: { [adds]: "queued" } },
      expected: { status: "queued" },
    },
    {
      name: "passes when a case passed and none failed",
      options: { results: { [first]: { status: "passed", duration: 1 } } },
      expected: { status: "passed" },
    },
    {
      name: "is skipped when every case that ran was",
      options: { results: { [first]: { status: "skipped", duration: 0 } } },
      expected: { status: "skipped" },
    },
    { name: "has not run when no case has", options: {}, expected: { status: "notRun" } },
  ])("shows a method that $name", ({ options, expected }) => {
    expect(rows([withCases(...twoCases)], options)[1]).toMatchObject(expected);
  });

  it("counts a method with cases once in its section", () => {
    const results = {
      [first]: { status: "passed", duration: 2 },
      [second]: { status: "failed", duration: 3 },
    } as const;
    expect(rows([withCases(...twoCases)], { results })[0]).toMatchObject({
      counts: { total: 1, passed: 0, failed: 1, skipped: 0 },
    });
  });
});

describe("rowsOf with data sources", () => {
  it.each([
    { owner: "a case", dataSources: [`${adds}|x|`], expected: [false, true, false] },
    { owner: "the method", dataSources: [adds], expected: [true, true, true] },
    { owner: "the class", dataSources: ["/P.csproj|Shop.Prices|"], expected: [true, true, true] },
  ])("knows which rows have a data source when $owner has one", ({ dataSources, expected }) => {
    const found = rows([withCases({ name: "x" }, { name: "y" })], { dataSources }).slice(1);
    expect(found.map((row) => row.kind !== "section" && row.hasDataSource)).toEqual(expected);
  });
});
