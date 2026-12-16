import { prefixesOf, resultKey } from "../shared/keys.js";
import type {
  Details,
  HelperCommand,
  ResultEvent,
  RunPhase,
  Run,
  RunRequest,
  SessionEvent,
  TestProject,
  TestsState,
} from "../shared/messages.js";
import { type Edit, Locations, normalized } from "./locations.js";
import { select, testKeys } from "./select.js";

// A request that says which tests to run.
type TestRequest = Exclude<RunRequest, { kind: "stop" }>;

// What to send to the helper, and the keys of the cases and methods it covers.
interface QueuedRun {
  projects: TestProject[];
  keys: string[];
  debug: boolean;
}

// Everything about the tests and runs of one opened folder. The helper does one thing at a time, so runs wait here.
// The state is changed in place, because copying it for each of thousands of results is slow.
export class Session {
  readonly state: TestsState = {
    kind: "tests",
    loading: true,
    problems: [],
    projects: [],
    results: {},
    pending: {},
    run: undefined,
    runProblems: [],
    canRepeat: false,
    dataSources: [],
  };
  readonly locations = new Locations();
  private waiting: TestRequest[] = []; // asked for while the projects are loading
  private queue: QueuedRun[] = []; // the first one is running
  private lastRunKeys = new Set<string>();
  private lastDebug = false;
  // Not in the state, because the state is sent to the panel every 100 ms and output can be long.
  private readonly details = new Map<string, Details>();
  // When each result arrived and each file was last edited, counted in events.
  private clock = 0;
  private readonly resultAt = new Map<string, number>();
  private readonly editedAt = new Map<string, number>();

  detailsOf(key: string): Details | undefined {
    return this.details.get(key);
  }

  edit(file: string, edits: readonly Edit[]): void {
    this.locations.edit(file, edits);
    this.editedAt.set(normalized(file), ++this.clock);
  }

  // A result is outdated when one of its files was edited after it arrived, until the test runs again.
  outdated(key: string): boolean {
    const arrived = this.resultAt.get(key) ?? Infinity;
    return this.locations.files(key).some((file) => (this.editedAt.get(file) ?? 0) > arrived);
  }

  receive(event: SessionEvent): HelperCommand | undefined {
    const { state } = this;
    switch (event.kind) {
      case "project":
        state.projects = withProject(state.projects, event.project);
        this.locations.replace(event.project.path, event.locations);
        state.dataSources = this.locations.dataSourceKeys();
        return this.markQueued(this.waiting.map((request) => this.testsOf(request)));
      case "loaded":
        return this.finishLoading();
      case "problem":
        return addOnce(state.problems, event.message);
      case "phase":
        return this.setPhase(event.phase);
      case "result":
        this.keepDetails(event);
        return this.addResult(event);
      case "runProblem":
        return addOnce(state.runProblems, event.message);
      case "finished":
        return this.finish();
      default: {
        const _exhaustive: never = event;
        return _exhaustive;
      }
    }
  }

  request(request: RunRequest): HelperCommand | undefined {
    if (request.kind === "stop") return this.stop();
    if (this.state.loading) {
      this.waiting.push(request);
      return this.markQueued([this.testsOf(request)]);
    }
    this.enqueue(request);
    return this.start();
  }

  private finishLoading(): HelperCommand | undefined {
    this.state.loading = false;
    for (const request of this.waiting.splice(0)) this.enqueue(request);
    return this.start();
  }

  private setPhase(phase: RunPhase): undefined {
    if (this.state.run) this.state.run.phase = phase;
  }

  private finish(): HelperCommand | undefined {
    this.queue.shift();
    this.state.run = undefined;
    this.state.pending = {};
    this.markQueued(this.queue);
    return this.start();
  }

  private enqueue(request: TestRequest): void {
    const run = this.testsOf(request);
    if (run.keys.length === 0) return;
    this.queue.push(run);
    this.lastRunKeys = new Set(run.keys);
    this.lastDebug = run.debug;
    this.state.canRepeat = true;
    this.markQueued([run]);
  }

  private testsOf(request: TestRequest): QueuedRun {
    const debug = request.kind === "repeatLast" ? this.lastDebug : request.kind === "run" && request.debug === true;
    const known = withUnknownCasesAsMethods(request, testKeys(this.state.projects));
    return { ...runOf(this.state.projects, wantedBy(known, this.state.results, this.lastRunKeys)), debug };
  }

  private start(): HelperCommand | undefined {
    const [next] = this.queue;
    if (!next || this.state.run) return;
    const debug: Pick<Run, "debug"> = next.debug ? { debug: true } : {};
    this.state.run = {
      phase: "building",
      failed: false,
      projects: next.projects.length,
      tests: next.keys.length,
      ...debug,
    };
    this.state.runProblems = [];
    return { kind: "run", projects: next.projects, ...debug };
  }

  private stop(): HelperCommand | undefined {
    this.waiting = [];
    this.queue.splice(1);
    if (this.state.run) return { kind: "stop" };
    this.state.pending = {};
    return;
  }

  private markQueued(runs: QueuedRun[]): undefined {
    for (const key of runs.flatMap(({ keys }) => keys)) this.state.pending[key] ??= "queued";
  }

  // A test that runs again keeps its previous details until it has a result.
  private keepDetails(event: ResultEvent): void {
    if (event.status !== "running") setOrDelete(this.details, resultKey(event), event.details);
  }

  private addResult(event: ResultEvent): undefined {
    const { state } = this;
    const { status, duration } = event;
    const key = resultKey(event);
    if (status === "running") {
      state.pending[key] = "running";
      return;
    }
    Reflect.deleteProperty(state.pending, key);
    state.results[key] = { status, duration };
    this.resultAt.set(key, ++this.clock);
    if (state.run && status === "failed") state.run.failed = true;
  }
}

// A new kind of request must say here which tests it runs. Repeat last includes cases a method got since.
function wantedBy(request: TestRequest, results: TestsState["results"], lastRunKeys: Set<string>) {
  const wanted: Record<TestRequest["kind"], (key: string) => boolean> = {
    run: (key) => "prefixes" in request && request.prefixes.some((prefix) => key.startsWith(prefix)),
    rerunFailed: (key) => results[key]?.status === "failed",
    repeatLast: (key) => prefixesOf(key).some((prefix) => lastRunKeys.has(prefix)),
  };
  return wanted[request.kind];
}

// A case read from a data source is known only after its method has run, so its method runs instead.
function withUnknownCasesAsMethods(request: TestRequest, keys: string[]): TestRequest {
  if (request.kind !== "run") return request;
  const known = (prefix: string) => keys.some((key) => key.startsWith(prefix));
  return {
    ...request,
    prefixes: request.prefixes.map((prefix) => (known(prefix) ? prefix : (prefixesOf(prefix)[2] ?? prefix))),
  };
}

function runOf(projects: TestProject[], wanted: (key: string) => boolean): Omit<QueuedRun, "debug"> {
  return { projects: select(projects, wanted), keys: testKeys(projects).filter(wanted) };
}

function withProject(projects: TestProject[], project: TestProject): TestProject[] {
  const known = projects.some((other) => other.path === project.path);
  return known ? projects.map((other) => (other.path === project.path ? project : other)) : [...projects, project];
}

function addOnce(list: string[], text: string): undefined {
  if (!list.includes(text)) list.push(text);
}

function setOrDelete<T>(map: Map<string, T>, key: string, value: T | undefined): void {
  if (value === undefined) map.delete(key);
  else map.set(key, value);
}
