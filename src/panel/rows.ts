import { classKey, methodKey, namespaceKey, projectKey } from "../shared/keys.js";
import { classTitle } from "../shared/title.js";
import type { Outcome, TestClass, TestProject, TestsState } from "../shared/messages.js";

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
  section: string;
  status: Status;
  duration?: number;
}

export type Row = SectionRow | MethodRow;

type Tests = Pick<TestsState, "projects" | "results" | "pending">;

export function rowsOf(tests: Tests, collapsed: ReadonlySet<string>): Row[] {
  return tests.projects.flatMap((project) => {
    const shared = sharedNamespace(project.classes);
    return project.classes.flatMap((testClass) => {
      const methods = methodRows(tests, project, testClass);
      const key = classKey(project, testClass);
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
        counts: countsOf(methods.map((row) => tests.results[row.key]?.status)),
        open,
      };
      return open ? [section, ...methods] : [section];
    });
  });
}

function methodRows({ results, pending }: Tests, project: TestProject, testClass: TestClass): MethodRow[] {
  return testClass.methods.map((name) => {
    const key = methodKey(project, testClass, name);
    const { status = "notRun", ...result } = results[key] ?? {};
    return {
      kind: "method",
      key,
      name,
      section: classKey(project, testClass),
      ...result,
      status: pending[key] ?? status,
    };
  });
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
