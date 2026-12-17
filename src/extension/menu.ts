import type { RunAction } from "../shared/messages.js";

// What the row gives to a command from its context menu, see attributes.ts.
export interface MenuContext {
  key?: string;
  project?: string;
  namespace?: string;
  fullName?: string;
}

// VS Code gives a command any argument, so it is checked here.
export function menuContextOf(value: unknown): MenuContext {
  if (typeof value !== "object" || value === null) return {};
  const text = (key: string) => {
    const field: unknown = Reflect.get(value, key);
    return typeof field === "string" ? { [key]: field } : {};
  };
  return { ...text("key"), ...text("project"), ...text("namespace"), ...text("fullName") };
}

// What Run Test and Debug Test ask for: the same as the row's buttons.
export function rowRequest(context: unknown, debug?: { debug: true }): RunAction | undefined {
  const { key } = menuContextOf(context);
  return key === undefined ? undefined : { kind: "run", prefixes: [key], ...debug };
}
