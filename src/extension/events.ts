import type { HelperEvent, ResultEvent, RunPhase, TestClass, TestProject } from "../shared/messages.js";

interface Shape<T> {
  texts: (keyof T & string)[];
  list: keyof T & string;
  isItem: (item: unknown) => boolean;
}

const isTestClass = hasShape<TestClass>({ texts: ["namespace", "name"], list: "methods", isItem: isText });
const isTestProject = hasShape<TestProject>({ texts: ["path", "name"], list: "classes", isItem: isTestClass });

const phases: unknown[] = ["building", "testing"] satisfies RunPhase[];
const statuses: unknown[] = ["running", "passed", "failed", "skipped"] satisfies ResultEvent["status"][];

const isEvent: Record<HelperEvent["kind"], (event: Record<string, unknown>) => boolean> = {
  project: (event) => isTestProject(event["project"]) && isList(event["locations"], isTestLocation),
  loaded: () => true,
  problem: (event) => isText(event["message"]),
  phase: (event) => phases.includes(event["phase"]),
  result: (event) =>
    ["path", "className", "method"].every((name) => isText(event[name])) &&
    statuses.includes(event["status"]) &&
    isNumber(event["duration"]),
  runProblem: (event) => isText(event["message"]),
  finished: () => true,
};

export function parseHelperEvent(line: string): HelperEvent {
  const event = parseJson(line);
  if (isHelperEvent(event)) return event;
  return { kind: "problem", message: `The Casetree helper sent a message that could not be read: ${line}` };
}

function isHelperEvent(value: unknown): value is HelperEvent {
  if (!isRecord(value)) return false;
  const kind = Object.entries(isEvent).find(([name]) => name === value["kind"]);
  return kind !== undefined && kind[1](value);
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

function isTestLocation(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { className, method, file, line, character } = value;
  return (
    [className, file].every(isText) && [line, character].every(isNumber) && (method === undefined || isText(method))
  );
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}

function isList(value: unknown, isItem: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(isItem);
}

function hasShape<T>({ texts, list, isItem }: Shape<T>): (value: unknown) => value is T {
  return (value): value is T => {
    if (!isRecord(value)) return false;
    return texts.every((key) => isText(value[key])) && isList(value[list], isItem);
  };
}
