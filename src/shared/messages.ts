// The C# records in helper/Casetree.Helper/Messages.cs mirror the helper types.

export type HelperCommand =
  | { kind: "open"; folder: string }
  | { kind: "run"; projects: TestProject[]; debug?: true } // only the classes and methods to run
  | { kind: "stop" }
  | { kind: "attached"; processId: number; error?: string } // the answer to attach for that process, with VS Code's message when the debugger could not attach
  | { kind: "debugEnded"; processId: number }; // the debug session of this test process ended

export type HelperEvent =
  | { kind: "project"; project: TestProject; locations: TestLocation[] } // replaces the project with the same path
  | { kind: "loaded" }
  | { kind: "problem"; message: string }
  | { kind: "phase"; phase: RunPhase }
  | ResultEvent
  | { kind: "runProblem"; message: string }
  | { kind: "finished" } // exactly one for each run, also when it was stopped
  | { kind: "attach"; processId: number; projectName: string }; // a test process waits for the debugger

export type AttachEvent = Extract<HelperEvent, { kind: "attach" }>;
export type SessionEvent = Exclude<HelperEvent, AttachEvent>; // the debugger gets the attach events

export interface ResultEvent {
  kind: "result";
  path: string; // of the project
  className: string; // with its namespace
  method: string;
  case?: Case; // left out for a plain test
  status: "running" | Outcome;
  duration: number; // in milliseconds, all finished cases together
  details?: Details; // only when the status is not "running"
}

// What a test reported, each text capped by the helper.
export interface Details {
  message?: string; // the reason when skipped
  stackTrace?: string;
  output?: string; // standard output
  errors?: string; // standard error
  info?: string; // the framework's additional info
}

export type RunPhase = "building" | "testing";

export interface Run {
  phase: RunPhase;
  failed: boolean;
  debug?: true;
  // Both counted when the run starts. A method with cases counts each case.
  projects: number;
  tests: number;
}
export type Outcome = "passed" | "failed" | "skipped";

export interface TestProject {
  path: string;
  name: string;
  classes: TestClass[];
}

export interface TestClass {
  namespace: string;
  name: string; // "Outer+Inner" for a nested class
  methods: TestMethod[]; // in source order, inherited methods included
}

// In a run command, a method without cases runs all of them.
export interface TestMethod {
  name: string;
  cases: Case[];
}

export interface Case {
  name: string; // exactly as the engine gives it
  fixture?: string; // the arguments of a TestFixtureSource fixture, '("SEK",2)'
  occurrence?: number; // 2 and up for a repeated fixture and name
}

// Where a class, or a method when there is one, is declared. Line and character count from zero.
export interface TestLocation {
  className: string; // with its namespace
  method?: string;
  case?: Case; // an inline case, at its attribute
  dataSource?: true; // where the cases are written: a TestCaseSource or TestFixtureSource member, or one case in it
  file: string;
  line: number;
  character: number;
  extents?: Extent[]; // of a class or method, one for each declaration
}

// Where a declaration starts and ends, attributes included.
export interface Extent {
  file: string;
  start: Position;
  end: Position;
}

export interface Position {
  line: number;
  character: number;
}

export interface Result {
  status: Outcome;
  duration: number;
}

export interface TestsState {
  kind: "tests";
  loading: boolean;
  problems: string[];
  projects: TestProject[];
  results: Record<string, Result>; // the latest result of each method, by key
  pending: Record<string, "queued" | "running">; // by key
  run: Run | undefined;
  runProblems: string[]; // from the latest run
  canRepeat: boolean;
  dataSources: string[]; // keys of the classes, methods and cases with a data source of their own
}

export type PanelState =
  { kind: "noFolder" } | { kind: "untrusted" } | { kind: "stopped"; message: string } | TestsState;

// Each prefix selects every test whose key starts with it.
export type RunAction = Extract<RunRequest, { kind: "run" }>;
export type RunRequest =
  | { kind: "run"; prefixes: string[]; debug?: true }
  | { kind: "rerunFailed" }
  | { kind: "repeatLast" }
  | { kind: "stop" };

export type PanelMessage =
  | { kind: "ready" | "restart" | "trust" | "openFolder" | "showOutput" }
  | { kind: "open"; key: string }
  | { kind: "details"; key: string } // asks for the details of this key, now and after each of its results
  | { kind: "openFile"; file: string; line: number } // line counts from zero
  | RunRequest;

export type HostMessage = PanelState | DetailsMessage | { kind: "select"; key: string };

export interface DetailsMessage {
  kind: "details";
  key: string;
  details: Details | undefined;
}
