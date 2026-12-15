import { describe, expect, it } from "vitest";
import type { Case, Result, TestProject } from "../shared/messages.js";
import { plain } from "../shared/plain.js";
import { rowsOf } from "./rows.js";
import { hasCases, type Summary, summaryOf } from "./summary.js";

const cases = (...names: string[]): Case[] => names.map((name) => ({ name }));
const many = Array.from({ length: 60 }, (_, index) => `M${String(index)}`);
const project: TestProject = {
  path: "p",
  name: "P",
  classes: [
    {
      namespace: "Shop",
      name: "Orders",
      methods: [...plain("Ships", "Packs", "Waits"), { name: "Adds", cases: cases("Adds(1)", "Adds(2)") }],
    },
    { namespace: "Shop", name: "OrdersOld", methods: plain("Gone") },
    { namespace: "Shop", name: "Many", methods: plain(...many) },
  ],
};
const orders = "p|Shop.Orders|";
const result = (status: Result["status"], duration = 1): Result => ({ status, duration });
const results: Record<string, Result> = {
  [`${orders}Ships|`]: result("passed", 2),
  [`${orders}Packs|`]: result("failed", 3),
  [`${orders}Adds||Adds(1)|`]: result("failed", 4),
  [`${orders}Adds||Adds(2)|`]: result("skipped", 5),
  "p|Shop.OrdersOld|Gone|": result("failed"),
  ...Object.fromEntries(many.map((name) => [`p|Shop.Many|${name}|`, result("failed")])),
};
const tests = { projects: [project], results, pending: {}, dataSources: [] };
const failure = (key: string, title: string) => ({ key: `${orders}${key}`, title: `Shop.Orders.${title}` });

describe("summaryOf", () => {
  it.each<{ name: string; prefix: string; expected: Summary }>([
    {
      name: "a class, counting cases and not a longer class name",
      prefix: orders,
      expected: {
        passed: 1,
        failed: 2,
        skipped: 1,
        notRun: 1,
        duration: 14,
        failures: [failure("Packs|", "Packs"), failure("Adds||Adds(1)|", "Adds(1)")],
      },
    },
    {
      name: "a method with cases",
      prefix: `${orders}Adds|`,
      expected: {
        passed: 0,
        failed: 1,
        skipped: 1,
        notRun: 0,
        duration: 9,
        failures: [failure("Adds||Adds(1)|", "Adds(1)")],
      },
    },
  ])("sums up $name", ({ prefix, expected }) => {
    expect(summaryOf(tests, rowsOf(tests, new Set()), prefix)).toEqual(expected);
  });

  it("lists at most 50 failures, and counts them all", () => {
    const summary = summaryOf(tests, rowsOf(tests, new Set()), "p|Shop.Many|");
    expect([summary.failed, summary.failures.length, summary.failures.at(-1)?.title]).toEqual([
      60,
      50,
      "Shop.Many.M49",
    ]);
  });
});

describe("hasCases", () => {
  it.each([
    [`${orders}Adds|`, true],
    [`${orders}Adds||Adds(1)|`, false],
    [`${orders}Ships|`, false],
  ])("is true of %s: %s", (key, expected) => {
    expect(hasCases(rowsOf(tests, new Set()), key)).toBe(expected);
  });
});
