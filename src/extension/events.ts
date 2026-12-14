import type { HelperEvent, TestClass, TestProject } from "../shared/messages.js";

interface Shape<T> {
  texts: (keyof T & string)[];
  list: keyof T & string;
  isItem: (item: unknown) => boolean;
}

const isTestClass = hasShape<TestClass>({ texts: ["namespace", "name"], list: "methods", isItem: isText });
const isTestProject = hasShape<TestProject>({ texts: ["path", "name"], list: "classes", isItem: isTestClass });

export function parseHelperEvent(line: string): HelperEvent {
  const event = parseJson(line);
  if (isRecord(event)) {
    if (event["kind"] === "loaded") return { kind: "loaded" };
    if (event["kind"] === "problem" && typeof event["message"] === "string") {
      return { kind: "problem", message: event["message"] };
    }
    if (event["kind"] === "project" && isTestProject(event["project"])) {
      return { kind: "project", project: event["project"] };
    }
  }
  return { kind: "problem", message: `The Casetree helper sent a message that could not be read: ${line}` };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function hasShape<T>({ texts, list, isItem }: Shape<T>): (value: unknown) => value is T {
  return (value): value is T => {
    if (!isRecord(value)) return false;
    const items = value[list];
    return texts.every((key) => isText(value[key])) && Array.isArray(items) && items.every(isItem);
  };
}
