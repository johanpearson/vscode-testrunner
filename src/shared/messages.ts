// The helper's Messages.cs mirrors HelperCommand, HelperEvent and the types in them.

export interface HelperCommand {
  kind: "open";
  folder: string;
}

export type HelperEvent =
  // Replaces an earlier project with the same path.
  { kind: "project"; project: TestProject } | { kind: "loaded" } | { kind: "problem"; message: string };

export interface TestProject {
  path: string;
  name: string;
  classes: TestClass[];
}

export interface TestClass {
  namespace: string;
  // "Outer+Inner" for a nested class.
  name: string;
  methods: string[];
}

export type PanelState =
  | { kind: "noFolder" }
  | { kind: "untrusted" }
  | { kind: "stopped"; message: string }
  | { kind: "tests"; loading: boolean; problems: string[]; projects: TestProject[] };

// "trust" and "openFolder" open the matching VS Code dialog.
export type PanelMessage = { kind: "ready" | "restart" | "trust" | "openFolder" };
