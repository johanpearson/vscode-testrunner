import type { ResultEvent, TestClass, TestProject } from "./messages.js";

// Every part of a key ends with "|", so that the key of a class or project is a prefix of the keys of its tests only.
const keyOf = (...parts: string[]): string => parts.map((part) => `${part}|`).join("");

export const projectKey = ({ path }: TestProject): string => keyOf(path);
export const namespaceKey = ({ path }: TestProject, { namespace }: TestClass): string => `${keyOf(path)}${namespace}.`;
export const classKey = ({ path }: TestProject, testClass: TestClass): string => keyOf(path, fullName(testClass));
export const resultKey = ({ path, className, method }: ResultEvent): string => keyOf(path, className, method);

export function methodKey(project: TestProject, testClass: TestClass, method: string): string {
  return classKey(project, testClass) + keyOf(method);
}

function fullName({ namespace, name }: TestClass): string {
  return namespace ? `${namespace}.${name}` : name;
}
