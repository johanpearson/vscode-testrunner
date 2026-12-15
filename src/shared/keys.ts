import type { Case, ResultEvent, TestClass, TestLocation, TestProject } from "./messages.js";

// Every part of a key ends with "|", so that the key of a class or project is a prefix of the keys of its tests only.
const separator = "|";
const keyOf = (...parts: string[]): string => parts.map((part) => part + separator).join("");

export const projectKey = ({ path }: Pick<TestProject, "path">): string => keyOf(path);
export const namespaceKey = ({ path }: TestProject, { namespace }: TestClass): string => `${keyOf(path)}${namespace}.`;
export const classKey = ({ path }: TestProject, testClass: TestClass): string => keyOf(path, fullName(testClass));
export const locationKey = (path: string, test: Pick<TestLocation, "className" | "method" | "case">): string =>
  keyOf(path, test.className, ...(test.method === undefined ? [] : [test.method]), ...caseParts(test.case));
export const resultKey = ({ path, className, method, case: test }: ResultEvent): string =>
  keyOf(path, className, method, ...caseParts(test));

export function methodKey(project: TestProject, testClass: TestClass, method: string): string {
  return classKey(project, testClass) + keyOf(method);
}

export function caseKey(project: TestProject, testClass: TestClass, method: string, test: Case): string {
  return methodKey(project, testClass, method) + keyOf(...caseParts(test));
}

// A case adds its fixture, which may be empty, and its name. Case names can hold any text, so "|" and "#" are escaped.
function caseParts(test: Case | undefined): string[] {
  if (!test) return [];
  const { fixture = "", name, occurrence } = test;
  return [escape(fixture), escape(name) + (occurrence ? `#${occurrence}` : "")];
}

const escape = (text: string): string => text.replace(/[\\|#]/g, (letter) => `\\${letter}`);

// The class with its namespace, as VSTest names it.
export function fullName({ namespace, name }: TestClass): string {
  return namespace ? `${namespace}.${name}` : name;
}

// The key of every part that a key is in, itself included, such as its project, class and method.
export function prefixesOf(key: string): string[] {
  const prefixes: string[] = [];
  for (let index = 0; index < key.length; index++) {
    if (key[index] === "\\") index++;
    else if (key[index] === separator) prefixes.push(key.slice(0, index + 1));
  }
  return prefixes;
}
