import { classKey, methodKey, namespaceKey, projectKey } from "../shared/keys.js";
import { classTitle } from "../shared/title.js";
import type { TestClass, TestProject } from "../shared/messages.js";

export interface Part {
  label: string;
  description: string;
  prefix: string;
}

// Everything that can be picked to run, the largest parts first.
export function partsOf(projects: TestProject[]): Part[] {
  const classes = projects.flatMap((project) => project.classes.map((testClass) => ({ project, testClass })));
  const namespaces = classes
    .filter(({ testClass }) => testClass.namespace)
    .map(({ project, testClass }) => ({
      label: testClass.namespace,
      description: `namespace in ${project.name}`,
      prefix: namespaceKey(project, testClass),
    }));
  return [
    ...projects.map((project) => ({ label: project.name, description: "project", prefix: projectKey(project) })),
    ...new Map(namespaces.map((part) => [part.prefix, part])).values(),
    ...classes.map(({ project, testClass }) => ({
      label: classTitle(testClass),
      description: `class in ${place(project, testClass)}`,
      prefix: classKey(project, testClass),
    })),
    ...classes.flatMap(({ project, testClass }) => methodParts(project, testClass)),
  ];
}

function methodParts(project: TestProject, testClass: TestClass): Part[] {
  const description = `${classTitle(testClass)} in ${place(project, testClass)}`;
  return testClass.methods.map(({ name }) => ({
    label: name,
    description,
    prefix: methodKey(project, testClass, name),
  }));
}

const place = (project: TestProject, { namespace }: TestClass): string =>
  [project.name, namespace].filter(Boolean).join(" / ");
