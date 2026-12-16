import type {
  Details,
  HelperEvent,
  ResultEvent,
  RunPhase,
  TestClass,
  TestMethod,
  TestProject,
} from "../shared/messages.js";

interface Shape<T> {
  texts: (keyof T & string)[];
  list: keyof T & string;
  isItem: (item: unknown) => boolean;
}

const isTestMethod = hasShape<TestMethod>({ texts: ["name"], list: "cases", isItem: isCase });
const isTestClass = hasShape<TestClass>({ texts: ["namespace", "name"], list: "methods", isItem: isTestMethod });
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
    isNumber(event["duration"]) &&
    optional(event["case"], isCase) &&
    optional(event["details"], isDetails),
  runProblem: (event) => isText(event["message"]),
  finished: () => true,
  attach: (event) => isNumber(event["processId"]) && isText(event["projectName"]),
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
  const { className, method, case: test, dataSource, file, extents } = value;
  return (
    [className, file].every(isText) &&
    isPosition(value) &&
    optional(method, isText) &&
    optional(test, isCase) &&
    optional(dataSource, (value) => value === true) &&
    optional(extents, (list) => isList(list, isExtent))
  );
}

function isExtent(value: unknown): boolean {
  return isRecord(value) && isText(value["file"]) && isPosition(value["start"]) && isPosition(value["end"]);
}

function isPosition(value: unknown): boolean {
  return isRecord(value) && isNumber(value["line"]) && isNumber(value["character"]);
}

const detailTexts = ["message", "stackTrace", "output", "errors", "info"] satisfies (keyof Details)[];

function isDetails(value: unknown): boolean {
  return isRecord(value) && detailTexts.every((name) => optional(value[name], isText));
}

function isCase(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { name, fixture, occurrence } = value;
  return (
    isText(name) && (fixture === undefined || isText(fixture)) && (occurrence === undefined || isNumber(occurrence))
  );
}

function optional(value: unknown, guard: (value: unknown) => boolean): boolean {
  return value === undefined || guard(value);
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
