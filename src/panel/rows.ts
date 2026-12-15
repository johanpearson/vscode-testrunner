import { caseKey, classKey, fullName, methodKey, namespaceKey, prefixesOf, projectKey } from "../shared/keys.js";
import { classTitle } from "../shared/title.js";
import type { Case, Outcome, TestClass, TestMethod, TestProject, TestsState } from "../shared/messages.js";

export type Status = "notRun" | "queued" | "running" | Outcome;
export type Counts = Record<"total" | Outcome, number>;

export interface SectionRow {
  kind: "section";
  key: string;
  title: string;
  location: string;
  project: string; // runs the whole project
  namespace?: string; // runs the whole namespace, if there is one
  counts: Counts;
  open: boolean;
}

export interface MethodRow {
  kind: "method";
  key: string;
  name: string;
  title: string; // the full name
  section: string;
  status: Status;
  duration?: number;
  hasDataSource: boolean; // it, its method or its class
}

export interface CaseRow extends Omit<MethodRow, "kind"> {
  kind: "case";
  method: string;
  together: boolean; // VSTest cannot run it without the other cases of the same name
}

export type Row = SectionRow | MethodRow | CaseRow;

type Tests = Pick<TestsState, "projects" | "results" | "pending" | "dataSources">;

// Where a method is, and the results it is shown with.
interface Place {
  tests: Tests;
  sources: ReadonlySet<string>;
  project: TestProject;
  testClass: TestClass;
}

// The first status in this list that a case has is the status of its method.
const outcomeOrder: Outcome[] = ["failed", "passed", "skipped"];
const precedence: Status[] = ["running", "queued", ...outcomeOrder];

export function rowsOf(tests: Tests, collapsed: ReadonlySet<string>): Row[] {
  const sources = new Set(tests.dataSources);
  return tests.projects.flatMap((project) => {
    const shared = sharedNamespace(project.classes);
    return project.classes.flatMap((testClass) => {
      const key = classKey(project, testClass);
      const methods = testClass.methods.map((method) => methodRows({ tests, sources, project, testClass }, method));
      const open = !collapsed.has(key);
      const section: Row = {
        kind: "section",
        key,
        title: classTitle(testClass),
        location: [project.name, partsOf(testClass.namespace).slice(shared.length).join(".")]
          .filter(Boolean)
          .join(" / "),
        project: projectKey(project),
        ...(testClass.namespace && { namespace: namespaceKey(project, testClass) }),
        counts: countsOf(methods.map(({ outcome }) => outcome)),
        open,
      };
      return open ? [section, ...methods.flatMap(({ rows }) => rows)] : [section];
    });
  });
}

// A method and its cases. A method without cases has itself as its only part.
function methodRows(place: Place, method: TestMethod) {
  const { tests, sources, project, testClass } = place;
  const key = methodKey(project, testClass, method.name);
  const repeated = repeatedNames(method.cases);
  const cases = method.cases.map((test) => caseRow(place, method, test, repeated));
  const parts = cases.length === 0 ? [{ key, ...resultOf(tests, key) }] : cases;
  const durations = parts.flatMap(({ duration }) => duration ?? []);
  const row: MethodRow = {
    kind: "method",
    key,
    name: method.name,
    title: `${fullName(testClass)}.${method.name}`,
    section: classKey(project, testClass),
    ...(durations.length > 0 && { duration: durations.reduce((sum, duration) => sum + duration, 0) }),
    status: tests.pending[key] ?? combined(parts.map(({ status }) => status)),
    hasDataSource: hasDataSource(sources, key),
  };
  // Sections count finished results only, also while a test runs again.
  const outcomes = parts.map(({ key: part }) => tests.results[part]?.status);
  return { outcome: outcomeOrder.find((outcome) => outcomes.includes(outcome)), rows: [row, ...cases] };
}

function caseRow(
  { tests, sources, project, testClass }: Place,
  method: TestMethod,
  test: Case,
  repeated: Set<string>,
): CaseRow {
  const key = caseKey(project, testClass, method.name, test);
  const rest =
    test.name === method.name
      ? ""
      : test.name.startsWith(`${method.name}(`)
        ? test.name.slice(method.name.length)
        : test.name;
  return {
    kind: "case",
    key,
    name: [test.fixture, rest].filter(Boolean).join(" "),
    title: `${fixtureName(testClass, test)}.${test.name}`,
    method: methodKey(project, testClass, method.name),
    section: classKey(project, testClass),
    ...resultOf(tests, key),
    together: repeated.has(nameOf(test)),
    hasDataSource: hasDataSource(sources, key),
  };
}

function hasDataSource(sources: ReadonlySet<string>, key: string): boolean {
  return prefixesOf(key).some((prefix) => sources.has(prefix));
}

// The fixtures and names that more than one case has. A method can have thousands of cases, so they are counted once.
function repeatedNames(cases: Case[]): Set<string> {
  const counts = Map.groupBy(cases, nameOf);
  return new Set([...counts].filter(([, same]) => same.length > 1).map(([name]) => name));
}

const nameOf = ({ fixture = "", name }: Case): string => `${fixture}\n${name}`;

// The helper gives the arguments of a fixture, or its whole name when it was renamed or is generic.
function fixtureName(testClass: TestClass, { fixture = "" }: Case): string {
  return fixture === "" || fixture.startsWith("(") ? fullName(testClass) + fixture : fixture;
}

function resultOf({ results, pending }: Tests, key: string): { status: Status; duration?: number } {
  const { status = "notRun", ...result } = results[key] ?? {};
  return { ...result, status: pending[key] ?? status };
}

function combined(statuses: Status[]): Status {
  return precedence.find((status) => statuses.includes(status)) ?? "notRun";
}

function countsOf(outcomes: (Outcome | undefined)[]): Counts {
  const count = (wanted: Outcome) => outcomes.filter((outcome) => outcome === wanted).length;
  return { total: outcomes.length, passed: count("passed"), failed: count("failed"), skipped: count("skipped") };
}

function sharedNamespace(classes: TestClass[]): string[] {
  const [first = [], ...others] = classes.map((testClass) => partsOf(testClass.namespace));
  const end = first.findIndex((part, index) => others.some((other) => other[index] !== part));
  return end === -1 ? first : first.slice(0, end);
}

function partsOf(namespace: string): string[] {
  return namespace.split(".").filter(Boolean);
}
