import { describe, expect, it } from "vitest";
import type {
  Case,
  Details,
  HelperCommand,
  SessionEvent,
  Outcome,
  ResultEvent,
  RunRequest,
  TestLocation,
  TestMethod,
  TestProject,
  TestsState,
} from "../shared/messages.js";
import { plain } from "../shared/plain.js";
import { Session } from "./session.js";

const project = (path: string, ...methods: string[]): TestProject => ({
  path,
  name: path,
  classes: [{ namespace: "Shop", name: "Orders", methods: plain(...methods) }],
});
const a = project("a", "One", "Two");
const b = project("b", "Three");
const [one, two, three] = ["a|Shop.Orders|One|", "a|Shop.Orders|Two|", "b|Shop.Orders|Three|"];

const projectEvent = (item: TestProject, locations: TestLocation[] = []): SessionEvent => ({
  kind: "project",
  project: item,
  locations,
});
const loading: SessionEvent[] = [a, b].map((item) => projectEvent(item));
const loaded: SessionEvent[] = [...loading, { kind: "loaded" }];

// A method with cases, two of them with the same name, beside a plain test.
const adds1: Case = { name: "Adds(1)" };
const adds2: Case = { name: "Adds(2)" };
const same: Case = { name: "Same" };
const same2: Case = { name: "Same", occurrence: 2 };
const adds = (...cases: Case[]): TestMethod => ({ name: "Adds", cases });
const orders = (...methods: TestMethod[]): TestProject => ({
  path: "c",
  name: "c",
  classes: [{ namespace: "Shop", name: "Orders", methods }],
});
const c = orders(adds(adds1, adds2, same, same2), ...plain("Ships"));
const withCases: SessionEvent[] = [projectEvent(c), { kind: "loaded" }];
const caseKey = (key: string) => `c|Shop.Orders|Adds||${key}|`;
const ships = "c|Shop.Orders|Ships|";
const caseResult = (test: Case, status: "running" | Outcome): SessionEvent => ({
  kind: "result",
  path: "c",
  className: "Shop.Orders",
  method: "Adds",
  case: test,
  status,
  duration: 2,
});
const finished: SessionEvent = { kind: "finished" };
const runAll: RunRequest = { kind: "run", prefixes: [""] };
const run = (...prefixes: string[]): RunRequest => ({ kind: "run", prefixes });
const debugAll: RunRequest = { kind: "run", prefixes: [""], debug: true };
const result = (method: string, status: "running" | Outcome, duration = 5): ResultEvent => ({
  kind: "result",
  path: "a",
  className: "Shop.Orders",
  method,
  status,
  duration,
});

// Gives all inputs to a new session and returns its last state and every command it sent.
function after(...inputs: (SessionEvent | RunRequest)[]) {
  const session = new Session();
  const sent = inputs.map((input) => give(session, input)).filter((command) => command !== undefined);
  return { session, state: session.state, sent };
}

function give(session: Session, input: SessionEvent | RunRequest): HelperCommand | undefined {
  switch (input.kind) {
    case "run":
    case "rerunFailed":
    case "repeatLast":
    case "stop":
      return session.request(input);
    default:
      return session.receive(input);
  }
}

const runs = (...projects: TestProject[]): HelperCommand => ({ kind: "run", projects });
const debugs = (...projects: TestProject[]): HelperCommand => ({ kind: "run", projects, debug: true });

type Inputs = (SessionEvent | RunRequest)[];

const states: { name: string; inputs: Inputs; expected: Partial<TestsState> }[] = [
  { name: "adds projects while loading", inputs: loading, expected: { loading: true, projects: [a, b] } },
  {
    name: "replaces a project in place",
    inputs: [...loading, projectEvent(project("a", "Renamed"))],
    expected: { projects: [project("a", "Renamed"), b] },
  },
  {
    name: "lists the keys that have a data source",
    inputs: [
      projectEvent(a, [
        { className: "Shop.Orders", method: "One", dataSource: true, file: "a.cs", line: 1, character: 0 },
      ]),
    ],
    expected: { dataSources: [one] },
  },
  { name: "stops loading", inputs: [{ kind: "loaded" }], expected: { loading: false } },
  {
    name: "lists a repeated problem once",
    inputs: [
      { kind: "problem", message: "x" },
      { kind: "problem", message: "x" },
    ],
    expected: { problems: ["x"] },
  },
  {
    name: "starts by building, and counts the projects and tests of the run",
    inputs: [...loaded, run("a|")],
    expected: {
      run: { phase: "building", failed: false, projects: 1, tests: 2 },
      pending: { [one]: "queued", [two]: "queued" },
      canRepeat: true,
    },
  },
  {
    name: "says that the run debugs",
    inputs: [...loaded, debugAll],
    expected: { run: { phase: "building", failed: false, projects: 2, tests: 3, debug: true } },
  },
  {
    name: "follows the tests while they run",
    inputs: [...loaded, runAll, { kind: "phase", phase: "testing" }, result("One", "passed"), result("Two", "running")],
    expected: {
      run: { phase: "testing", failed: false, projects: 2, tests: 3 },
      pending: { [two]: "running", [three]: "queued" },
      results: { [one]: { status: "passed", duration: 5 } },
    },
  },
  {
    name: "remembers that a test in the run failed",
    inputs: [...loaded, runAll, result("One", "failed"), result("Two", "passed")],
    expected: { run: { phase: "building", failed: true, projects: 2, tests: 3 } },
  },
  {
    name: "keeps the previous result of a test that did not finish",
    inputs: [...loaded, runAll, result("One", "failed"), finished, runAll, result("One", "running"), finished],
    expected: { run: undefined, pending: {}, results: { [one]: { status: "failed", duration: 5 } } },
  },
  {
    name: "shows the problems of the latest run only",
    inputs: [
      ...loaded,
      runAll,
      { kind: "runProblem", message: "old" },
      finished,
      runAll,
      { kind: "runProblem", message: "new" },
      { kind: "runProblem", message: "new" },
    ],
    expected: { runProblems: ["new"], problems: [] },
  },
  {
    name: "does not queue finished tests again when another run is added",
    inputs: [...loaded, run("a|"), result("One", "passed"), run("b|")],
    expected: { pending: { [two]: "queued", [three]: "queued" } },
  },
  {
    name: "shows a run that waits for the projects",
    inputs: [...loading, runAll],
    expected: { run: undefined, pending: { [one]: "queued", [two]: "queued", [three]: "queued" } },
  },
  {
    name: "keeps the result of each case, also of a repeated name",
    inputs: [
      ...withCases,
      runAll,
      caseResult(same, "passed"),
      caseResult(same2, "failed"),
      caseResult(adds2, "running"),
    ],
    expected: {
      results: {
        [caseKey("Same")]: { status: "passed", duration: 2 },
        [caseKey("Same#2")]: { status: "failed", duration: 2 },
      },
      pending: { [caseKey("Adds(1)")]: "queued", [caseKey("Adds(2)")]: "running", [ships]: "queued" },
    },
  },
  {
    name: "shows a queued run",
    inputs: [...loaded, run("a|"), run(one), result("One", "passed"), finished],
    expected: { run: { phase: "building", failed: false, projects: 1, tests: 1 }, pending: { [one]: "queued" } },
  },
];

const commands: { name: string; inputs: Inputs; sent: HelperCommand[] }[] = [
  { name: "runs everything", inputs: [...loaded, runAll], sent: [runs(a, b)] },
  { name: "runs one project", inputs: [...loaded, run("b|")], sent: [runs(b)] },
  { name: "runs a namespace", inputs: [...loaded, run("a|Shop.")], sent: [runs(a)] },
  { name: "runs one class", inputs: [...loaded, run("a|Shop.Orders|")], sent: [runs(a)] },
  { name: "does not run a class with a longer name", inputs: [...loaded, run("a|Shop.Order|")], sent: [] },
  { name: "runs one method", inputs: [...loaded, run(two)], sent: [runs(project("a", "Two"))] },
  {
    name: "runs several parts in one run",
    inputs: [...loaded, run(two, three)],
    sent: [runs(project("a", "Two"), project("b", "Three"))],
  },
  { name: "waits for another run", inputs: [...loaded, run("a|"), run("b|")], sent: [runs(a)] },
  {
    name: "starts the queued run when the first is finished",
    inputs: [...loaded, run("a|"), run("b|"), finished],
    sent: [runs(a), runs(b)],
  },
  { name: "waits until all projects are loaded", inputs: [...loading, runAll], sent: [] },
  {
    name: "runs projects that were not loaded when the run was asked for",
    inputs: [runAll, ...loaded],
    sent: [runs(a, b)],
  },
  {
    name: "stops and clears the queue",
    inputs: [...loaded, run("a|"), run("b|"), { kind: "stop" }, finished],
    sent: [runs(a), { kind: "stop" }],
  },
  { name: "forgets a waiting run when stopped", inputs: [runAll, { kind: "stop" }, ...loaded], sent: [] },
  { name: "has nothing to stop", inputs: [...loaded, { kind: "stop" }], sent: [] },
  {
    name: "reruns failed tests",
    inputs: [...loaded, runAll, result("One", "passed"), result("Two", "failed"), finished, { kind: "rerunFailed" }],
    sent: [runs(a, b), runs(project("a", "Two"))],
  },
  {
    name: "has no failed tests to rerun",
    inputs: [...loaded, runAll, result("One", "passed"), finished, { kind: "rerunFailed" }],
    sent: [runs(a, b)],
  },
  {
    name: "repeats the last run without tests that are gone",
    inputs: [
      ...loaded,
      runAll,
      finished,
      run("a|"),
      finished,
      projectEvent(project("a", "Two", "New")),
      { kind: "repeatLast" },
    ],
    sent: [runs(a, b), runs(a), runs(project("a", "Two"))],
  },
  { name: "debugs everything", inputs: [...loaded, debugAll], sent: [debugs(a, b)] },
  {
    name: "repeats a debug run with the debugger",
    inputs: [...loaded, debugAll, finished, { kind: "repeatLast" }],
    sent: [debugs(a, b), debugs(a, b)],
  },
  {
    name: "reruns failed tests without the debugger",
    inputs: [...loaded, debugAll, result("Two", "failed"), finished, { kind: "rerunFailed" }],
    sent: [debugs(a, b), runs(project("a", "Two"))],
  },
  { name: "has no run to repeat", inputs: [...loaded, { kind: "repeatLast" }], sent: [] },
  {
    name: "repeats a method with the cases it got since",
    inputs: [
      projectEvent(orders(adds())),
      { kind: "loaded" },
      run("c|"),
      finished,
      projectEvent(c),
      { kind: "repeatLast" },
    ],
    sent: [runs(orders(adds())), runs(orders(adds()))],
  },
  {
    name: "runs a method with all its cases",
    inputs: [...withCases, run("c|Shop.Orders|Adds|")],
    sent: [runs(orders(adds()))],
  },
  { name: "runs one case", inputs: [...withCases, run(caseKey("Adds(2)"))], sent: [runs(orders(adds(adds2)))] },
  {
    name: "runs the method of a case that is not known before its first run",
    inputs: [...withCases, run(caseKey("10% off"))],
    sent: [runs(orders(adds()))],
  },
  {
    name: "runs one of the cases with the same name",
    inputs: [...withCases, run(caseKey("Same#2"))],
    sent: [runs(orders(adds(same2)))],
  },
  {
    name: "reruns failed cases",
    inputs: [
      ...withCases,
      runAll,
      caseResult(adds1, "failed"),
      caseResult(same, "failed"),
      finished,
      { kind: "rerunFailed" },
    ],
    sent: [runs(orders(adds(), ...plain("Ships"))), runs(orders(adds(adds1, same)))],
  },
];

const failure: Details = { message: "Expected 1", stackTrace: "at One()", output: "hi" };
const withDetails = (status: Outcome, details: Details): SessionEvent => ({ ...result("One", status), details });

const details: { name: string; inputs: Inputs; expected: Details | undefined }[] = [
  { name: "keeps the details of a result", inputs: [withDetails("failed", failure)], expected: failure },
  { name: "has no details before a result", inputs: [result("One", "running")], expected: undefined },
  {
    name: "keeps the previous details while the test runs again",
    inputs: [withDetails("failed", failure), result("One", "running")],
    expected: failure,
  },
  {
    name: "replaces the details with those of the next result",
    inputs: [withDetails("failed", failure), withDetails("passed", { output: "ok" })],
    expected: { output: "ok" },
  },
  {
    name: "forgets the details when the next result has none",
    inputs: [withDetails("failed", failure), result("One", "passed")],
    expected: undefined,
  },
];

describe("Session", () => {
  it.each(details)("$name", ({ inputs, expected }) => {
    const { session, state } = after(...loaded, runAll, ...inputs);
    expect([session.detailsOf(one), JSON.stringify(state).includes(failure.message ?? "")]).toEqual([expected, false]);
  });

  it.each(states)("$name", ({ inputs, expected }) => {
    const { state } = after(...inputs);
    expect({ ...state, ...expected }).toEqual(state);
  });

  it.each(commands)("$name", ({ inputs, sent }) => {
    expect(after(...inputs).sent).toEqual(sent);
  });

  it("locates the tests of a project", () => {
    const session = new Session();
    const location = { file: "a.cs", line: 1, character: 2 };
    session.receive(projectEvent(a, [{ className: "Shop.Orders", method: "One", ...location }]));
    expect(session.locations.get(one)).toEqual(location);
  });

  const edited = (file: string) => ({ kind: "edit", file }) as const;
  const located = projectEvent(a, [{ className: "Shop.Orders", method: "One", file: "a.cs", line: 1, character: 0 }]);
  it.each<[string, (SessionEvent | ReturnType<typeof edited>)[], boolean]>([
    ["a result as current", [result("One", "passed")], false],
    ["a result as outdated after an edit of its file", [result("One", "passed"), edited("a.cs")], true],
    ["a newer result as current", [result("One", "passed"), edited("a.cs"), result("One", "failed")], false],
    ["a result as current after an edit of another file", [result("One", "passed"), edited("b.cs")], false],
    ["a test without a result as current", [edited("a.cs")], false],
  ])("sees %s", (_, inputs, expected) => {
    const session = new Session();
    session.receive(located);
    for (const input of inputs)
      if (input.kind === "edit")
        session.edit(input.file, [
          { range: { start: { line: 9, character: 0 }, end: { line: 9, character: 0 } }, text: "x" },
        ]);
      else session.receive(input);
    expect(session.outdated(one)).toBe(expected);
  });
});
