import { caseKey, methodKey } from "../shared/keys.js";
import type { TestClass, TestMethod, TestProject } from "../shared/messages.js";

// The part of the projects whose tests have a wanted key. A method with all cases wanted is sent without its cases.
export function select(projects: TestProject[], wanted: (key: string) => boolean): TestProject[] {
  return projects
    .map((project) => ({
      ...project,
      classes: project.classes
        .map((testClass) => ({
          ...testClass,
          methods: testClass.methods.flatMap((method) => {
            const keys = keysOf(project, testClass, method);
            const cases = method.cases.filter((_, index) => wanted(keys[index] ?? ""));
            if (!keys.some(wanted)) return [];
            return [{ ...method, cases: cases.length === method.cases.length ? [] : cases }];
          }),
        }))
        .filter(({ methods }) => methods.length > 0),
    }))
    .filter(({ classes }) => classes.length > 0);
}

// The key of every case, and of every method without cases.
export function testKeys(projects: TestProject[]): string[] {
  return projects.flatMap((project) =>
    project.classes.flatMap((testClass) => testClass.methods.flatMap((method) => keysOf(project, testClass, method))),
  );
}

function keysOf(project: TestProject, testClass: TestClass, { name, cases }: TestMethod): string[] {
  if (cases.length === 0) return [methodKey(project, testClass, name)];
  return cases.map((test) => caseKey(project, testClass, name, test));
}
