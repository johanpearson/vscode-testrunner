import { describe, expect, it } from "vitest";
import type { Case, Details, Outcome, SessionEvent, TestLocation, TestProject } from "../shared/messages.js";
import { marksOf } from "./marks.js";
import { Session } from "./session.js";

const file = "c:\\shop\\Orders.cs";
const prices = "c:\\shop\\Prices.cs";
const adds1: Case = { name: "Adds(1)" };
const adds2: Case = { name: "Adds(2)" };
const tenOff: Case = { name: "10% off" };
const project: TestProject = {
  path: "p",
  name: "P",
  classes: [
    {
      namespace: "Shop",
      name: "Orders",
      methods: [
        { name: "Adds", cases: [adds1, adds2] },
        { name: "Ships", cases: [] },
        { name: "Inherited", cases: [] },
        { name: "Discounts", cases: [tenOff] },
      ],
    },
  ],
};
const at = (line: number, part: Pick<TestLocation, "method" | "case"> = {}): TestLocation => ({
  className: "Shop.Orders",
  ...part,
  file,
  line,
  character: 4,
});
const loaded: SessionEvent[] = [
  {
    kind: "project",
    project,
    locations: [
      at(0),
      at(5, { method: "Adds" }),
      at(3, { method: "Adds", case: adds1 }),
      at(10, { method: "Ships" }),
      { ...at(2, { method: "Inherited" }), file: "c:\\shop\\Rules.cs" },
      { ...at(1, { method: "Discounts" }), dataSource: true, file: prices },
      { ...at(3, { method: "Discounts", case: tenOff }), dataSource: true, file: prices },
    ],
  },
  { kind: "loaded" },
];

interface Extra {
  case?: Case;
  details?: Details;
  duration?: number;
}
const result = (method: string, status: "running" | Outcome, { duration = 3, ...extra }: Extra = {}): SessionEvent => ({
  kind: "result",
  path: "p",
  className: "Shop.Orders",
  method,
  status,
  duration,
  ...extra,
});
const failure = (message: string, frame?: { line: number; file?: string }): Details => ({
  message,
  stackTrace: frame
    ? `   at Shop.Orders.Adds() in ${frame.file ?? file}:line ${frame.line + 1}`
    : "   at Shop.Orders.Adds()",
});

// The events after are given after the edit.
function marks(
  events: SessionEvent[],
  { edited = false, after = [] as SessionEvent[], editedFile = file, shown = file } = {},
) {
  const session = new Session();
  for (const event of [...loaded, ...events]) session.receive(event);
  const start = { line: 20, character: 0 };
  if (edited) session.edit(editedFile, [{ range: { start, end: start }, text: "x" }]);
  for (const event of after) session.receive(event);
  return marksOf(session, shown);
}

describe("marksOf icons", () => {
  it.each<[string, SessionEvent[], boolean, [number, string, boolean][]]>([
    [
      "every class, method and inline case as not run before a run",
      [],
      false,
      [
        [0, "notRun", false],
        [5, "notRun", false],
        [3, "notRun", false],
        [10, "notRun", false],
      ],
    ],
    [
      "a method by its cases, and a class by its methods",
      [
        result("Adds", "passed", { case: adds1 }),
        result("Adds", "failed", { case: adds2 }),
        result("Ships", "running"),
      ],
      false,
      [
        [0, "running", false],
        [5, "failed", false],
        [3, "passed", false],
        [10, "running", false],
      ],
    ],
    [
      "results as outdated after an edit of their file",
      [result("Adds", "passed", { case: adds1 }), result("Ships", "passed")],
      true,
      [
        [0, "passed", true],
        [5, "passed", true],
        [3, "passed", true],
        [10, "passed", true],
      ],
    ],
  ])("marks %s", (_, events, edited, expected) => {
    expect(marks(events, { edited }).icons.map(({ line, status, outdated }) => [line, status, outdated])).toEqual(
      expected,
    );
  });

  it("marks a test that runs again after an edit as current", () => {
    const { icons } = marks([result("Ships", "passed")], { edited: true, after: [result("Ships", "running")] });
    expect(icons.find(({ line }) => line === 10)).toMatchObject({ status: "running", outdated: false });
  });

  it("says on hover that a result is outdated", () => {
    const { icons } = marks([result("Ships", "passed")], { edited: true });
    expect(icons.find(({ line }) => line === 10)?.hover).toBe("Passed, 3 ms, outdated");
  });

  it("says the status and the duration of its tests on hover", () => {
    const { icons } = marks([
      result("Adds", "passed", { case: adds1, duration: 1500 }),
      result("Adds", "failed", { case: adds2 }),
    ]);
    expect(icons.map(({ hover }) => hover)).toEqual(["Failed, 1.5 s", "Failed, 1.5 s", "Passed, 1.5 s", "Not run"]);
  });
});

describe("marksOf a case written out in a data source in another file", () => {
  const discounted = [result("Discounts", "passed", { case: tenOff })];
  it.each<[string, SessionEvent[], string | undefined, [number, string, boolean][]]>([
    ["as not run before a run", [], undefined, [[3, "notRun", false]]],
    ["with its result", discounted, undefined, [[3, "passed", false]]],
    ["as running while its whole method runs", [result("Discounts", "running")], undefined, [[3, "running", false]]],
    ["as outdated after an edit of its own file", discounted, prices, [[3, "passed", true]]],
    ["as outdated after an edit of its method's file", discounted, file, [[3, "passed", true]]],
  ])("marks it %s", (_, events, editedFile, expected) => {
    const { icons, failures } = marks(events, { edited: editedFile !== undefined, editedFile, shown: prices });
    expect([icons.map(({ line, status, outdated }) => [line, status, outdated]), failures]).toEqual([expected, []]);
  });
});

describe("marksOf failures", () => {
  const first = failure("First", { line: 7 });
  const second = failure("Second", { line: 7 });
  const twice = [
    result("Adds", "failed", { case: adds1, details: first }),
    result("Adds", "failed", { case: adds2, details: second }),
  ];

  it.each<[string, SessionEvent[], boolean, [number, string][]]>([
    [
      "at the top frame in the file",
      [result("Ships", "failed", { details: failure("Expected 2\nBut was 3", { line: 12 }) })],
      false,
      [[12, "Expected 2"]],
    ],
    [
      "at the method when no frame is in the file",
      [
        result("Adds", "failed", {
          case: adds2,
          details: failure("Wrong", { line: 40, file: "c:\\shop\\Helpers.cs" }),
        }),
      ],
      false,
      [[5, "Wrong"]],
    ],
    ["at the method without a stack trace", [result("Ships", "failed")], false, [[10, "Failed"]]],
    ["not at all for a test in another file", [result("Inherited", "failed")], false, []],
    ["once for a line with several, with how many more", twice, false, [[7, "First (+1 more)"]]],
    ["not at all after an edit of the file", twice, true, []],
  ])("shows a failure %s", (_, events, edited, expected) => {
    expect(marks(events, { edited }).failures.map(({ line, text }) => [line, text])).toEqual(expected);
  });

  it("shows every failure of a line with its stack trace on hover", () => {
    expect(marks(twice).failures.map(({ hover }) => hover)).toEqual([
      `Shop.Orders.Adds(1)\nFirst\n${first.stackTrace}\n\nShop.Orders.Adds(2)\nSecond\n${second.stackTrace}`,
    ]);
  });
});
