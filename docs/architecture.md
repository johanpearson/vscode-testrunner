# Architecture

Casetree has three parts. This document covers what issue #6 builds and the rules later issues must keep.

```mermaid
flowchart LR
    S[C# source files] --> H[Helper, C#]
    H -- "events, one JSON object per line" --> E[Extension host, TypeScript]
    E -- "commands, one JSON object per line" --> H
    E -- "PanelState" --> P[Panel, webview]
    P -- "PanelMessage" --> E
```

## Who owns what

| State                                       | Owner          | Others                                                         |
| ------------------------------------------- | -------------- | -------------------------------------------------------------- |
| Which tests exist                           | Helper         | The host keeps the latest copy of each project                 |
| What the panel shows, errors included       | Extension host | The panel gets the whole `PanelState` and never changes it     |
| Selected row, collapsed sections, scrolling | Panel          | Nobody else knows                                              |
| The `vscode` API, the helper process        | Extension host | `src/extension/main.ts` is the only file that imports `vscode` |

VS Code destroys a hidden webview. The panel therefore sends `ready` when it starts, and the host answers with the current `PanelState`.

## Messages

These types are the contract between the parts. They live in `src/shared/messages.ts`. The C# records in the helper mirror them.

```ts
export interface HelperCommand {
  kind: "open";
  folder: string;
}

export type HelperEvent =
  | { kind: "project"; project: TestProject } // replaces the project with the same path
  | { kind: "loaded" }
  | { kind: "problem"; message: string };

export interface TestProject {
  path: string;
  name: string;
  classes: TestClass[];
}

export interface TestClass {
  namespace: string;
  name: string; // "Outer+Inner" for a nested class
  methods: string[]; // in source order, inherited methods included
}

export type PanelState =
  | { kind: "noFolder" }
  | { kind: "untrusted" }
  | { kind: "stopped"; message: string }
  | { kind: "tests"; loading: boolean; problems: string[]; projects: TestProject[] };

export type PanelMessage = { kind: "ready" | "restart" | "trust" | "openFolder" };
```

The host checks every line from the helper by hand in `parseHelperEvent`. The helper does the same for commands. The panel and the host come from the same build, so their messages are not checked.

`shortcut: the whole PanelState is sent on every change, split it when live results make it slow (#7)`

## TypeScript modules

```text
src/
├── shared/messages.ts      # the types above
├── extension/
│   ├── main.ts             # activate, webview, trust; the only import of vscode
│   ├── page.ts             # the HTML page and its content security policy
│   ├── helper.ts           # starts the process, splits lines, explains why it stopped
│   ├── events.ts           # parseHelperEvent
│   └── state.ts            # applyEvent
└── panel/
    ├── main.tsx            # talks to VS Code, renders App
    ├── *.tsx               # Preact components
    ├── notice.ts           # noticeOf, what to say when there is nothing to list
    ├── rows.ts             # rowsOf
    └── move.ts             # move, what a key does
smoke/                      # starts a real VS Code on the sample solution
```

```ts
// extension/helper.ts
export interface Helper {
  send(command: HelperCommand): void;
  dispose(): void;
}
export function startHelper(options: {
  command: [string, ...string[]]; // tests run a Node script in place of the helper
  onEvent: (event: HelperEvent) => void;
  onStopped: (message: string) => void;
}): Helper;

// extension/events.ts
export function parseHelperEvent(line: string): HelperEvent;

// extension/state.ts
export function applyEvent(state: PanelState, event: HelperEvent): PanelState;

// panel/rows.ts
export type Row =
  | { kind: "section"; key: string; title: string; location: string; count: number; open: boolean }
  | { kind: "method"; key: string; name: string; section: string };
export function rowsOf(projects: TestProject[], collapsed: ReadonlySet<string>): Row[];

// panel/move.ts
export interface Action {
  kind: "select" | "toggle";
  key: string;
}
export function move(press: { rows: Row[]; selected: string | undefined; key: string }): Action | undefined;
```

A section is a class. Its `location` is the dimmed second line, the project and the namespace. The part of the namespace that all classes in the project share is left out.

A row's `key` is made from the project path, the class and the method. It never uses the VSTest ID, which is not unique (#4).

## Helper modules

```text
helper/Casetree.Helper/
├── Program.cs        # reads commands, writes events
├── Messages.cs       # records that mirror messages.ts
├── ProjectLoader.cs  # folder -> Roslyn Compilations per project
└── TestReader.cs     # Compilations -> TestClass[]
tests/Casetree.Helper.Tests/
```

```csharp
internal static class ProjectLoader
{
    public static IAsyncEnumerable<LoadedProject> Load(string folder, Action<string> onProblem);
}

internal sealed record LoadedProject(string Path, string Name, IReadOnlyList<Compilation> Compilations);

internal static class TestReader
{
    public static IReadOnlyList<TestClass> Read(IReadOnlyList<Compilation> compilations);
}
```

`TestReader` is the only code that decides what a test is. It takes one `Compilation` for each target framework and lists a test once. It does not care where the files came from. When a reference is missing, it recognizes attributes by name.

`ProjectLoader` uses `MSBuildWorkspace`, Roslyn's own project loader. It loads projects one at a time, and each project is shown when it is ready. Projects without tests are not shown.

The helper is published once, without a platform-specific executable, and started with `dotnet Casetree.Helper.dll`. Standard output carries only events. Logs go to standard error.

## Measurements behind these choices

| Question                                     | Result                                                               |
| -------------------------------------------- | -------------------------------------------------------------------- |
| Does the loader need a build?                | No. Restored projects load completely, and it does not compile them  |
| Does it need a restore?                      | No. All 15 NUnit methods in the sample were found, by attribute name |
| How long do 40 small projects take?          | 13 to 25 s in two runs. The three sample projects take about 5 s     |
| Is parallel loading faster?                  | No. Four and eight loaders took 30 to 37 s                           |
| How long does parsing without projects take? | 41 ms for the same 200 files                                         |
| How large is the helper?                     | 19 MB, 7 MB zipped                                                   |

If large solutions load too slowly, `TestReader` can first read files that were parsed without a project, and the loader can correct the list afterwards. #23 decides if that is needed.

## The shape we did not choose

The other design kept the test list in the extension host. The helper would read one file at a time and return the tests in it, and the host would combine them.

It was rejected because one file is not enough to know its tests. Inherited tests, constants and custom attributes need the whole project. The host would have to repeat rules that Roslyn already knows, and two parts would share ownership of the test list.

## Limits

- The helper needs the .NET 10 SDK or later, because Roslyn's project loader has no version for older runtimes. Test projects can still target .NET 8.
- If the opened folder itself has exactly one solution file, its projects are loaded. Otherwise every C# project in the folder is loaded, until #21 adds the solution picker.
- Before a restore, tests that only have NUnit's `[Theory]` are not found, because xUnit has an attribute with the same name.
- The panel creates an element for every row. #23 measures if it has to draw only the visible ones.
- CI must keep one job named `check`, because the repo ruleset requires it. The jobs for the three operating systems run beside it, and `check` waits for them.
