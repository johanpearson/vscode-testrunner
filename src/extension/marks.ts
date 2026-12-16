import { formatDuration } from "../shared/duration.js";
import { caseKey, classKey, fullName, methodKey, prefixesOf } from "../shared/keys.js";
import type { TestProject } from "../shared/messages.js";
import { framesOf } from "../shared/stack.js";
import { combined, type Status } from "../shared/status.js";
import { normalized, type Place, type Position } from "./locations.js";
import type { Session } from "./session.js";

export interface Icon extends Position {
  status: Status;
  outdated: boolean;
  hover: string;
}

export interface Failure {
  line: number;
  text: string; // the first line of the first message, and how many more failed on the line
  hover: string; // every failure of the line with its stack trace
}

// A case, or a method without cases, with the key of its method.
interface Test {
  key: string;
  method: string;
  title: string;
}

const labels: Record<Status, string> = {
  notRun: "Not run",
  queued: "Queued",
  running: "Running",
  passed: "Passed",
  failed: "Failed",
  skipped: "Skipped",
};

// What the editor shows in one file: a status at each class, method and inline case, and the failures.
export function marksOf(session: Session, file: string): { icons: Icon[]; failures: Failure[] } {
  const marked = session.locations.marked(file);
  // Only the classes with a place in the file, because a solution can have thousands of tests.
  const classes = new Set(marked.flatMap(({ keys }) => keys.map((key) => prefixesOf(key)[1] ?? key)));
  const tests = testsOf(session.state.projects, classes);
  const places = marked.map((place) => ({ place, tests: testsAt(place, tests) }));
  const inFile = new Map(places.flatMap(({ tests: found }) => found.map((test) => [test.key, test])));
  return {
    icons: places.map(({ place, tests: found }) => iconOf(session, place, found)),
    failures: failuresOf(session, file, [...inFile.values()]),
  };
}

function testsOf(projects: TestProject[], classes: ReadonlySet<string>): Test[] {
  return projects.flatMap((project) =>
    project.classes
      .filter((testClass) => classes.has(classKey(project, testClass)))
      .flatMap((testClass) =>
        testClass.methods.flatMap(({ name, cases }) => {
          const method = methodKey(project, testClass, name);
          const title = `${fullName(testClass)}.`;
          if (cases.length === 0) return [{ key: method, method, title: title + name }];
          return cases.map((test) => ({
            key: caseKey(project, testClass, name, test),
            method,
            title: title + test.name,
          }));
        }),
      ),
  );
}

const testsAt = ({ keys }: Place, tests: Test[]): Test[] =>
  tests.filter(({ key }) => keys.some((prefix) => key.startsWith(prefix)));

function iconOf(session: Session, place: Place, tests: Test[]): Icon {
  const { results, pending } = session.state;
  const status = combined([
    // A data case is not known before its method's first run, which is pending as the method.
    ...place.keys.flatMap((key) => prefixesOf(key).flatMap((prefix) => pending[prefix] ?? [])),
    ...tests.map(({ key }) => pending[key] ?? results[key]?.status ?? "notRun"),
  ]);
  const durations = tests.flatMap(({ key }) => results[key]?.duration ?? []);
  const duration = durations.length > 0 ? [formatDuration(durations.reduce((sum, each) => sum + each, 0))] : [];
  // A test that runs again is current.
  const outdated = status !== "queued" && status !== "running" && tests.some(({ key }) => session.outdated(key));
  return {
    line: place.line,
    character: place.character,
    status,
    outdated,
    hover: [labels[status], ...duration, ...(outdated ? ["outdated"] : [])].join(", "),
  };
}

function failuresOf(session: Session, file: string, tests: Test[]): Failure[] {
  const found = tests
    .filter((test) => isShownFailure(session, file, test))
    .map((test) => failureOf(session, file, test));
  return [...Map.groupBy(found, ({ line }) => line)].map(([line, same]) => ({
    line,
    text: (same[0]?.text ?? "") + (same.length > 1 ? ` (+${same.length - 1} more)` : ""),
    hover: same.map(({ hover }) => hover).join("\n\n"),
  }));
}

// A class place also holds methods from other files, such as an inherited one, whose failures belong there.
function isShownFailure(session: Session, file: string, { key, method }: Test): boolean {
  return (
    session.locations.get(method)?.file === normalized(file) &&
    session.state.results[key]?.status === "failed" &&
    !session.outdated(key)
  );
}

// At the top frame in the file, else at the method, such as for a failure in a shared helper.
function failureOf(session: Session, file: string, { key, method, title }: Test): Failure {
  const { message = "", stackTrace = "" } = session.detailsOf(key) ?? {};
  const frame = framesOf(stackTrace).find(({ source }) => source && normalized(source.file) === normalized(file));
  return {
    line: frame?.source?.line ?? session.locations.get(method)?.line ?? 0,
    text: message.split(/\r?\n/)[0] || "Failed",
    hover: [title, message, stackTrace].filter(Boolean).join("\n"),
  };
}
