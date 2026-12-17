import { expect, it } from "vitest";
import { attributesOf } from "./attributes.js";
import type { CaseRow, MethodRow, SectionRow } from "./rows.js";

const method: MethodRow = {
  kind: "method",
  key: "k|",
  name: "Adds",
  title: "Shop.Prices.Adds",
  section: "s|",
  status: "notRun",
  hasDataSource: true,
};
const testCase: CaseRow = {
  ...method,
  kind: "case",
  name: "(1)",
  title: "Shop.Prices.Adds(1)",
  method: "k|",
  together: true,
};

it.each([method, testCase])("gives the key, full name and data source of a $kind to its context menu", (row) => {
  const context: unknown = JSON.parse(attributesOf(row)["data-vscode-context"] ?? "{}");
  expect(context).toEqual({
    webviewSection: "test",
    preventDefaultContextMenuItems: true,
    key: "k|",
    fullName: row.title,
    hasDataSource: true,
  });
});

it("gives the key, project and namespace of a class to its context menu", () => {
  const section: SectionRow = {
    kind: "section",
    key: "c|",
    title: "Prices",
    location: "Shop",
    project: "p|",
    namespace: "n|",
    counts: { total: 0, passed: 0, failed: 0, skipped: 0 },
    open: true,
  };
  const context: unknown = JSON.parse(attributesOf(section)["data-vscode-context"]);
  expect(context).toEqual({
    webviewSection: "class",
    preventDefaultContextMenuItems: true,
    key: "c|",
    project: "p|",
    namespace: "n|",
    hasNamespace: true,
  });
});

it("says that a case runs with the cases of the same name", () => {
  expect(attributesOf(testCase)["aria-label"]).toBe("(1), not run, runs with the cases of the same name");
});
