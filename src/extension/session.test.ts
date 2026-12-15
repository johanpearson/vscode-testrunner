import { describe, expect, it } from "vitest";
import type {
  HelperCommand,
  HelperEvent,
  Outcome,
  RunRequest,
  TestLocation,
  TestProject,
  TestsState,
} from "../shared/messages.js";
import { Session } from "./session.js";

const project = (path: string, ...methods: string[]): TestProject => ({
  path,
  name: path,
  classes: [{ namespace: "Shop", name: "Orders", methods }],
});
const a = project("a", "One", "Two");
const b = project("b", "Three");
const [one, two, three] = ["a|Shop.Orders|One|", "a|Shop.Orders|Two|", "b|Shop.Orders|Three|"];

const projectEvent = (item: TestProject, locations: TestLocation[] = []): HelperEvent => ({
  kind: "project",
  project: item,
  locations,
});
const loading: HelperEvent[] = [a, b].map((item) => projectEvent(item));
const loaded: HelperEvent[] = [...loading, { kind: "loaded" }];
const finished: HelperEvent = { kind: "finished" };
const runAll: RunRequest = { kind: "run", prefix: "" };
const run = (prefix: string): RunRequest => ({ kind: "run", prefix });
const result = (method: string, status: "running" | Outcome, duration = 5): HelperEvent => ({
  kind: "result",
  path: "a",
  className: "Shop.Orders",
  method,
  status,
  duration,
});

// Gives all inputs to a new session and returns its last state and every command it sent.
function after(...inputs: (HelperEvent | RunRequest)[]) {
  const session = new Session();
  const sent = inputs.map((input) => give(session, input)).filter((command) => command !== undefined);
  return { state: session.state, sent };
}

function give(session: Session, input: HelperEvent | RunRequest): HelperCommand | undefined {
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

type Inputs = (HelperEvent | RunRequest)[];

const states: { name: string; inputs: Inputs; expected: Partial<TestsState> }[] = [
  { name: "adds projects while loading", inputs: loading, expected: { loading: true, projects: [a, b] } },
  {
    name: "replaces a project in place",
    inputs: [...loading, projectEvent(project("a", "Renamed"))],
    expected: { projects: [project("a", "Renamed"), b] },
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
    name: "starts by building",
    inputs: [...loaded, run("a|")],
    expected: {
      run: { phase: "building", failed: false },
      pending: { [one]: "queued", [two]: "queued" },
      canRepeat: true,
    },
  },
  {
    name: "follows the tests while they run",
    inputs: [...loaded, runAll, { kind: "phase", phase: "testing" }, result("One", "passed"), result("Two", "running")],
    expected: {
      run: { phase: "testing", failed: false },
      pending: { [two]: "running", [three]: "queued" },
      results: { [one]: { status: "passed", duration: 5 } },
    },
  },
  {
    name: "remembers that a test in the run failed",
    inputs: [...loaded, runAll, result("One", "failed"), result("Two", "passed")],
    expected: { run: { phase: "building", failed: true } },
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
    name: "shows a queued run",
    inputs: [...loaded, run("a|"), run(one), result("One", "passed"), finished],
    expected: { run: { phase: "building", failed: false }, pending: { [one]: "queued" } },
  },
];

const commands: { name: string; inputs: Inputs; sent: HelperCommand[] }[] = [
  { name: "runs everything", inputs: [...loaded, runAll], sent: [runs(a, b)] },
  { name: "runs one project", inputs: [...loaded, run("b|")], sent: [runs(b)] },
  { name: "runs a namespace", inputs: [...loaded, run("a|Shop.")], sent: [runs(a)] },
  { name: "runs one class", inputs: [...loaded, run("a|Shop.Orders|")], sent: [runs(a)] },
  { name: "does not run a class with a longer name", inputs: [...loaded, run("a|Shop.Order|")], sent: [] },
  { name: "runs one method", inputs: [...loaded, run(two)], sent: [runs(project("a", "Two"))] },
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
  { name: "has no run to repeat", inputs: [...loaded, { kind: "repeatLast" }], sent: [] },
];

describe("Session", () => {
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
});
