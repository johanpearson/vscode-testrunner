import { methodKey, resultKey } from "../shared/keys.js";
import type {
  HelperCommand,
  HelperEvent,
  ResultEvent,
  RunPhase,
  RunRequest,
  TestProject,
  TestsState,
} from "../shared/messages.js";
import { select } from "./select.js";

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
  };
  private waiting: RunRequest[] = []; // asked for while the projects are loading
  private queue: TestProject[][] = []; // the first one is running
  private last = new Set<string>();

  receive(event: HelperEvent): HelperCommand | undefined {
    const { state } = this;
    switch (event.kind) {
      case "project":
        state.projects = withProject(state.projects, event.project);
        return this.markQueued(this.waiting.map((request) => this.testsOf(request)));
      case "loaded":
        return this.finishLoading();
      case "problem":
        return addOnce(state.problems, event.message);
      case "phase":
        return this.setPhase(event.phase);
      case "result":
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

  private enqueue(request: RunRequest): void {
    const tests = this.testsOf(request);
    if (tests.length === 0) return;
    this.queue.push(tests);
    this.last = new Set(keysOf(tests));
    this.state.canRepeat = true;
    this.markQueued([tests]);
  }

  private testsOf(request: RunRequest): TestProject[] {
    const { projects, results } = this.state;
    if (request.kind === "run") return select(projects, (key) => key.startsWith(request.prefix));
    if (request.kind === "rerunFailed") return select(projects, (key) => results[key]?.status === "failed");
    return select(projects, (key) => this.last.has(key));
  }

  private start(): HelperCommand | undefined {
    const [projects] = this.queue;
    if (!projects || this.state.run) return;
    this.state.run = { phase: "building", failed: false };
    this.state.runProblems = [];
    return { kind: "run", projects };
  }

  private stop(): HelperCommand | undefined {
    this.waiting = [];
    this.queue.splice(1);
    if (this.state.run) return { kind: "stop" };
    this.state.pending = {};
    return;
  }

  private markQueued(runs: TestProject[][]): undefined {
    for (const key of keysOf(runs.flat())) this.state.pending[key] ??= "queued";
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
    if (state.run && status === "failed") state.run.failed = true;
  }
}

function withProject(projects: TestProject[], project: TestProject): TestProject[] {
  const known = projects.some((other) => other.path === project.path);
  return known ? projects.map((other) => (other.path === project.path ? project : other)) : [...projects, project];
}

function addOnce(list: string[], text: string): undefined {
  if (!list.includes(text)) list.push(text);
}

function keysOf(projects: TestProject[]): string[] {
  return projects.flatMap((project) =>
    project.classes.flatMap((testClass) => testClass.methods.map((name) => methodKey(project, testClass, name))),
  );
}
