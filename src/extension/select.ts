import { methodKey } from "../shared/keys.js";
import type { TestProject } from "../shared/messages.js";

// The part of the projects whose tests have a wanted key.
export function select(projects: TestProject[], wanted: (key: string) => boolean): TestProject[] {
  return projects
    .map((project) => ({
      ...project,
      classes: project.classes
        .map((testClass) => ({
          ...testClass,
          methods: testClass.methods.filter((name) => wanted(methodKey(project, testClass, name))),
        }))
        .filter(({ methods }) => methods.length > 0),
    }))
    .filter(({ classes }) => classes.length > 0);
}
