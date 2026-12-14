import type { TestClass, TestProject } from "../shared/messages.js";

export type Row =
  | { kind: "section"; key: string; title: string; location: string; count: number; open: boolean }
  | { kind: "method"; key: string; name: string; section: string };

export function rowsOf(projects: TestProject[], collapsed: ReadonlySet<string>): Row[] {
  return projects.flatMap((project) => {
    const shared = sharedNamespace(project.classes);
    return project.classes.flatMap((testClass) => sectionRows({ project, testClass, shared, collapsed }));
  });
}

interface SectionOptions {
  project: TestProject;
  testClass: TestClass;
  shared: string[];
  collapsed: ReadonlySet<string>;
}

function sectionRows({ project, testClass, shared, collapsed }: SectionOptions): Row[] {
  const fullName = [testClass.namespace, testClass.name].filter(Boolean).join(".");
  const key = `${project.path}|${fullName}`;
  const namespace = partsOf(testClass.namespace).slice(shared.length).join(".");
  const open = !collapsed.has(key);
  const section: Row = {
    kind: "section",
    key,
    title: testClass.name.replaceAll("+", "."),
    location: [project.name, namespace].filter(Boolean).join(" / "),
    count: testClass.methods.length,
    open,
  };
  const methods = testClass.methods.map((name): Row => ({ kind: "method", key: `${key}|${name}`, name, section: key }));
  return open ? [section, ...methods] : [section];
}

// The leading namespace parts that all classes in a project have in common.
function sharedNamespace(classes: TestClass[]): string[] {
  const [first = [], ...others] = classes.map((testClass) => partsOf(testClass.namespace));
  const end = first.findIndex((part, index) => others.some((other) => other[index] !== part));
  return end === -1 ? first : first.slice(0, end);
}

function partsOf(namespace: string): string[] {
  return namespace.split(".").filter(Boolean);
}
