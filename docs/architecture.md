# Architecture

Casetree has three parts. This document covers what issues #6, #7 and #9 built and the rules later issues must keep.

```mermaid
flowchart LR
    S[C# source files] --> H[Helper, C#]
    H -- "events, one JSON object per line" --> E[Extension host, TypeScript]
    E -- "commands, one JSON object per line" --> H
    H -- "dotnet build, then VSTest" --> T[Build and test processes]
    E -- "PanelState" --> P[Panel, webview]
    P -- "PanelMessage" --> E
```

## Who owns what

| State                                       | Owner          | Others                                                                                          |
| ------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| Which tests exist                           | Helper         | The host keeps the latest copy of each project                                                  |
| What the panel shows, errors included       | Extension host | The panel gets the whole `PanelState` and never changes it                                      |
| Selected row, collapsed sections, scrolling | Panel          | Nobody else knows                                                                               |
| The `vscode` API, the helper process        | Extension host | Only `main.ts`, `debugger.ts`, `editor.ts` and `marking.ts` in `src/extension/` import `vscode` |

VS Code destroys a hidden webview. The panel therefore sends `ready` when it starts, and the host answers with the current `PanelState`.

## Messages

These types are the contract between the parts. They live in `src/shared/messages.ts`. The C# records in the helper mirror them.

The main ones are:

| Message         | Content                                                                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HelperCommand` | `open` a folder, `run` a part of the tree, or `stop`. A debug run also sends `attached` and `debugEnded`                                                                                      |
| `HelperEvent`   | While loading: `project` with its locations, `problem`, `loaded`. During a run: `phase`, `result`, `runProblem`, `finished`, and `attach` in a debug run                                      |
| `PanelState`    | Everything the panel shows: the projects, the latest results, what is queued or running, and the problems                                                                                     |
| `PanelMessage`  | What the user asked for: `run` with key prefixes, `rerunFailed`, `repeatLast`, `stop`, `open` with a key, `details` of a key, `openFile` with a file and line, or one of the notice's buttons |
| `HostMessage`   | What the host posts: the whole `PanelState`, the `details` of the key the panel asked for, or `select` with a key to show                                                                     |

The host checks every line from the helper by hand in `parseHelperEvent`. The helper does the same for commands. The panel and the host come from the same build, so their messages are not checked.

## TypeScript modules

```text
src/
├── shared/
│   ├── messages.ts         # the types above
│   ├── keys.ts             # the only code that builds a key
│   ├── status.ts           # Status, and the status of a method from its cases
│   ├── icons.ts            # the shape of each status, for the panel and the gutter
│   ├── stack.ts            # framesOf, the file and line of each stack frame
│   ├── duration.ts         # formatDuration
│   └── plain.ts            # methods without cases, for tests
├── extension/
│   ├── main.ts             # activate, webview, trust; imports vscode
│   ├── debugger.ts         # attaches the C# debugger; imports vscode
│   ├── editor.ts           # the links above tests, the commands at the cursor, the row commands of the context menu; imports vscode
│   ├── marking.ts          # draws the status icons and failure messages; imports vscode
│   ├── marks.ts            # marksOf, the icons and failures of one file
│   ├── page.ts             # the HTML page and its content security policy
│   ├── helper.ts           # starts the process, splits lines, explains why it stopped
│   ├── events.ts           # parseHelperEvent
│   ├── session.ts          # the tests, results and run queue of one opened folder
│   ├── locations.ts        # where each class and method is, moved along with edits
│   ├── select.ts           # the part of the projects with some keys
│   ├── menu.ts             # menuContextOf, what a context menu gives a command; rowRequest, what Run Test asks for
│   ├── parts.ts            # what the Run Tests command offers
│   └── throttle.ts         # limits how often the panel is updated
└── panel/
    ├── main.tsx            # talks to VS Code, renders App
    ├── *.tsx               # Preact components
    ├── notice.ts           # noticeOf, what to say when there is nothing to list
    ├── rows.ts             # rowsOf
    ├── attributes.ts       # what a screen reader says about a row, and its context menu
    ├── details.ts          # detailsSections, the texts of a result in order
    ├── summary.ts          # summaryOf, the counts and failures of a class or method
    ├── move.ts             # move, what a key does
    └── click.ts            # clicked, what a click, double-click or right-click on a row does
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
  onEvent: (event: SessionEvent) => void; // every event but attach
  debugger?: { attach(event: AttachEvent): void };
  onStopped: (message: string) => void;
}): Helper;

// extension/events.ts
export function parseHelperEvent(line: string): HelperEvent;

// extension/session.ts
export class Session {
  readonly state: TestsState;
  receive(event: SessionEvent): HelperCommand | undefined; // what to send to the helper next
  request(request: RunRequest): HelperCommand | undefined;
}

// panel/rows.ts
export type Row = SectionRow | MethodRow;
export function rowsOf(
  tests: Pick<TestsState, "projects" | "results" | "pending">,
  collapsed: ReadonlySet<string>,
): Row[];

// panel/move.ts
export interface Action {
  kind: "select" | "toggle" | "open";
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
├── Workspace.cs      # the opened folder: loads it and runs its tests
├── ProjectLoader.cs  # folder -> Roslyn Compilations and output paths per project
├── TestReader.cs     # Compilations -> TestClass[]
├── Builder.cs        # one "dotnet build" for all selected projects
├── TestRun.cs        # discovers, selects and runs in VSTest
├── NUnitCases.cs     # a method's inline cases, named as NUnit names them
├── NUnitNames.cs     # what NUnit's adapter reports -> fixture, class and method
├── SourceMethods.cs  # source file and line -> class and method
├── MethodMatcher.cs  # fixture, class and method -> a method in the list
├── Tally.cs          # the results of all cases -> one status, duration and details
└── ResultDetails.cs  # a VSTest result -> its texts, capped
tests/Casetree.Helper.Tests/
```

```csharp
internal static class ProjectLoader
{
    public static IAsyncEnumerable<LoadedProject> Load(string folder, Action<string> onProblem);
}

internal sealed record LoadedProject(
    string Path, string Name, IReadOnlyList<Compilation> Compilations, IReadOnlyList<string> Assemblies);

internal static class TestReader
{
    public static IReadOnlyList<LocatedClass> Read(IReadOnlyList<Compilation> compilations);
}

internal sealed record LocatedClass(TestClass Class, IReadOnlyList<TestLocation> Locations);
```

`TestReader` is the only code that decides what a test is. It takes one `Compilation` for each target framework and lists a test once. It does not care where the files came from. When a reference is missing, it recognizes attributes by name.

`ProjectLoader` uses `MSBuildWorkspace`, Roslyn's own project loader. It loads projects one at a time, and each project is shown when it is ready. Projects without tests are not shown.

The helper is published once, without a platform-specific executable, and started with `dotnet Casetree.Helper.dll`. Standard output carries only events. Logs go to standard error through `Log.Write`, and the extension shows them in the "Casetree" Output channel (#51).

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

## Running tests (#7)

### Who owns what during a run

| State                                         | Owner          | Others                                                |
| --------------------------------------------- | -------------- | ----------------------------------------------------- |
| The queue, the last run and the latest result | Extension host | The panel gets them in `PanelState`                   |
| The build, VSTest and their processes         | Helper         | The host only sends `run` and `stop`                  |
| Which engine case belongs to which case       | Helper         | The host sees a case's name, never an engine ID (#10) |
| When a case is finished, and its status       | Helper         | Over every target framework                           |
| A method's status, from its cases             | Panel          | See "Data-driven cases (#10)"                         |
| What a Run button covers                      | Panel          | It sends key prefixes, and the host selects the tests |

### Keys

Every key ends with `|`, so one `startsWith` selects any part of the tree:

| Part      | Prefix                                                                                       |
| --------- | -------------------------------------------------------------------------------------------- |
| Solution  | (empty)                                                                                      |
| Project   | `path\|`                                                                                     |
| Namespace | `path\|Shop.`                                                                                |
| Class     | `path\|Shop.Cart\|`                                                                          |
| Method    | `path\|Shop.Cart\|Adds\|`                                                                    |
| Case      | `path\|Shop.Cart\|Adds\|("SEK")\|Adds(1)#2\|`, with an empty fixture part when there is none |

### Rules

- Runs that are asked for while the projects load start when all of them are loaded.
- The host sends the next run when the helper reports `loaded` or `finished`. The helper therefore never has two jobs.
- Stop ends the current run and clears the queue. A test that did not finish keeps its previous result.
- All selected projects are built together. Projects that fail to build are shown in a banner, and the others still run.
- Each project is restored on its own, one at a time, so that a failed restore stops only that project. The build log is read from a UTF-8 file, because the console cannot show every path. The helper stops reading the console output when `dotnet build` exits, because build servers that it starts can keep that output open for minutes.
- A method is failed as soon as one case fails. It is passed or skipped when all its cases have finished, in every target framework. It is skipped only if every case was. Its duration is the sum of its cases.
- The class comes from the fixture name without arguments. If that is not a known class, for example because of `[TestFixture(TestName = "x")]`, it is the class that declares the method. Generic classes are compared by name and number of type parameters, because the source says `Box<T>` and the engine says `Box<Int32>`.
- New NUnit adapters report the declaring class and the method. Older ones report only a name, a source file and a line. The helper then reads the class and method from that line. The file was just built, so the line is correct.
- Results are never looked up by VSTest ID, because tests of different methods can have the same one.
- A project that cannot start a test process, such as a library with tests, is left out and named. VSTest would otherwise run nothing at all.
- An `[Explicit]` test runs only when nothing else is selected. This is how NUnit works.
- A selected method that the engine does not list is named in the problems. It is never silently left out. The same goes for a project that the helper has not loaded.
- `Session` changes its state in place. Copying it for every result would be slow with thousands of tests.
- The host sends the whole state to the panel at most every 100 ms.
- Stop sends `stop`. The helper ends the build or the VSTest session, which also ends the test processes, and then sends `finished`.
- When the extension shuts down, it closes the helper's input. The helper then stops the active run the same way and exits. If it has not exited after 5 seconds, the host ends it.

### Measurements

Measured on Windows with VSTest 18.13, NUnit 5.0 and the .NET 10 SDK.

| Question                                                 | Result                                                                     |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| Can one VSTest request run several projects in parallel? | Yes, with `MaxCpuCount`, also with .NET 8 and .NET 10 mixed. 16 s became 6 |
| Does `CancelTestRun` stop an endless loop?               | No. It was still running after 15 s                                        |
| Does `EndSession` stop one?                              | Yes. All test processes were gone within 0.5 s                             |
| Do test processes survive if the helper is killed?       | No                                                                         |
| Does a crash in one project stop the others?             | No. But results it had not sent yet are lost                               |
| How often do results arrive?                             | About every 1.5 s, or sooner when there are many                           |
| How long does discovery before a run take?               | 1 to 2 s                                                                   |
| How long does building 6 unchanged projects take?        | 2 s together, 11 s one after another                                       |
| Do older NUnit adapters report the method?               | Not 3.17 to 6.1. They report a name, a file and a line                     |
| Is `NUnit.FixtureName` always the class name?            | No. `[TestFixture(TestName = "x")]` replaces it                            |
| How large is the state with 10,000 tests?                | 2.4 MB. Writing and reading it as JSON takes about 15 ms                   |

### The shape we did not choose

The other design made the host run the show. It would start `dotnet build`, ask the helper for engine cases, pick the matching ones and send their IDs back.

It was rejected because the host would have to know about engine IDs, which are not unique, and about output paths and target frameworks. Two parts would also start and stop processes.

### Limits

- A renamed fixture that inherits its test methods cannot be matched, because NUnit reports only the new name and the base class. Its tests are named as not found, or counted for the base class if that can run too.
- The list is read when the folder is opened, so a test that was added later cannot be run until #11.
- Results that had not been sent when a test process crashed are lost.
- Processes that a test starts itself were not tested with Stop.
- On macOS, a test that reads standard input can take the helper's commands (#29).
- Loading and every build use the Debug configuration, also when a project makes Release its default, and at most four projects run at once, until #21 adds settings.

## Opening a test's source (#9)

| State                                   | Owner          | Others                                               |
| --------------------------------------- | -------------- | ---------------------------------------------------- |
| Where a class or method is declared     | Helper         | Sends it with each `project` event                   |
| Where it is now, after edits in VS Code | Extension host | The panel sends only `open` with a key, never a path |

- `TestReader` gives each class and method the place of its name. An inherited method points to the class that declares it. A class with several parts points to the first one.
- `Locations` moves a place when a change in VS Code adds or removes text before it. Each range in one change event is in the text before the event, so they are applied from the end of the file.
- Lines and characters count from zero, as in Roslyn and VS Code.
- Double-click and Enter open a class or a method. A single click only selects a row. The chevron of a class, and the arrow keys, open or close its section.

The other shape put the place on each method in `TestProject`. It was rejected because the panel and the run command would carry file paths that only the host uses.

Limits:

- The helper reads files from disk. Places are wrong for a file with unsaved edits when the folder is loaded again, and for edits made while it loads. An edit that is closed without saving still moves the places, and a change outside VS Code does not. #11 fixes all of these when it reads the open documents.
- A test that a derived class overrides without its attribute opens the base method.
- Tests from a compiled base class have no place of their own and open their class (#10).

## Data-driven cases (#10)

The user accepted this sketch before the work started. It ships in two PRs: first the case rows, their results, running one case, Copy Name and opening a case, then "Go to data source".

| State                                       | Owner  | Others                                                       |
| ------------------------------------------- | ------ | ------------------------------------------------------------ |
| Which cases a method has                    | Helper | Part of `TestProject`, sent again with `project`             |
| Which engine case is which case             | Helper | Matched by exact name, then by order for repeated names (#4) |
| A case's result, over all target frameworks | Helper | Sent per case                                                |
| A method's status and duration              | Panel  | Worked out from its cases, as a section counts its methods   |

```ts
interface TestClass {
  namespace: string;
  name: string;
  methods: TestMethod[];
}
interface TestMethod {
  name: string;
  cases: Case[];
} // no cases for a plain test
interface Case {
  name: string; // exactly as the engine gives it, "Adds_prices(1,2,3)" or "No discount"
  fixture?: string; // '("SEK",2)' for a TestFixtureSource fixture
  occurrence?: number; // 2 and up for a repeated fixture and name
}
// ResultEvent gets case?: Case. TestLocation gets case?: Case and dataSource?: true.
// In a run command a method without cases runs all of them, also run-time cases that are new.
```

- A case key is its method key and one part made of the fixture, the name and the occurrence. `keys.ts` escapes `|`.
- `TestReader` reads inline `TestCase` cases with their names and attribute lines. Run-time cases from `TestCaseSource` and `TestFixtureSource` appear after a run of their project, because each run asks VSTest which tests exist. #12 adds this on save.
- Cases with the same fixture and name cannot be told apart by VSTest, so running one runs all of them. The panel says so. Their results are given to the rows in the order they arrive.
- A case row shows only what differs from the method: `(1,2,3)`, `("SEK",2) (1)` or the name from `SetName`. Hovering shows the full name, and Copy Name copies it.
- Opening a case without a place of its own opens its method. "Go to data source" looks for a place of the case, then the method, then the class. A case has one only when its `SetName` text appears exactly once in the data source.

The other shape kept cases out of `TestProject`. The helper would send the engine's cases in an event of their own, and the host would attach them to methods. It was rejected because the test list would then have two owners, and the host would repeat the matching rule.

### Changes made during the work

The user accepted these on 2026-12-15.

- A run command sends a whole method with `cases: []`, not without cases. The field is always there, so the messages need no optional list.
- A case key has two parts, the fixture (empty without one) and the name with `#2` for a repeat. `keys.ts` escapes `\`, `|` and `#`.
- A case read from source has no fixture. Running it runs it in every fixture, because the fixtures are known only after a run.
- Opening finds the place with the longest key that starts the row's key. A case without a place opens its method, and a test from a compiled base class now opens its class.
- After a run, an inline case of a `TestFixtureSource` fixture gets the place of the case with its name that was read from source. The reviewer found that it opened its method.
- Copy Name is in the context menu of method and case rows. A case that runs with others of the same name shows "together", and its tooltip and screen reader text say why.
- NUnit's name for an argument is matched by a test that compares names read from source with the names NUnit gives, for numbers, limits such as `int.MaxValue`, characters, strings with control characters, enums, types and the `TestName` placeholders `{m}`, `{M}`, `{c}`, `{n}`, `{a}` and `{0}` to `{9}`.

### Go to data source (part 2)

The user accepted this sketch on 2026-12-15, before the work started.

| State                                   | Owner     | Others                                                        |
| --------------------------------------- | --------- | ------------------------------------------------------------- |
| Where each data source is               | Helper    | Sent as locations with `dataSource: true`                     |
| Where a data source is now, after edits | Locations | `TestsState.dataSources` lists the keys that have one         |
| Whether a row has a data source         | Panel     | Worked out from `dataSources` and the prefixes of the row key |

```ts
interface TestLocation {
  dataSource?: true; // the declaration of a TestCaseSource or TestFixtureSource member, or a case written in it
}
interface TestsState {
  dataSources: string[]; // keys of the classes, methods and cases with a data source of their own
}
// Locations.dataSource(key) finds the nearest data source: the case, then the method, then the class.
```

- The helper reads `TestCaseSource` on a method and `TestFixtureSource` on a class. The member is looked up by name in the named type or in the test class with its base classes. Given only a type, the place is that type.
- A case gets a place of its own when it sets its name with a `SetName` string that appears once in the member and is not inside a loop. Its place is the start of the expression that ends with `SetName`.
- A row's context menu shows "Go to Data Source" only when the row has a data source. Its context carries the row key.

The other shape put a `dataSource` flag on `TestClass` and `TestMethod`. It was rejected because the test tree would then carry places, which `Locations` owns, and run commands would send the flag back.

Changes made during the work, accepted by the user on 2026-12-15:

- A `SetName` inside a lambda counts as inside a loop, because `Select(x => new TestCaseData(x).SetName("a"))` gives many cases from one line.
- After a run, a case of a `TestFixtureSource` fixture gets the place of the case with its name, as inline cases already did.
- The reviewer found four ways the first version could guess. Now a `SetName` in a local function counts as inside a loop. A data source with any `SetName` that is not plain text, or that holds a `{` placeholder, gives none of its cases a place. An overloaded member name gives no data source. A test method inherited by the fixture looks the name up in the fixture, as NUnit does.

### Limits

- Data sources are read only from a restored project, like inline cases. A project restored by its first run shows "Go to Data Source" after the folder is opened again, until #12 reads projects again.
- A fixture named with `TestFixtureData.SetName` opens the declaration of its data source, not its own line.
- A `TestCaseSource` that names an overloaded member shows no "Go to Data Source".
- A class row has no "Go to Data Source". Its methods open the data source of a `TestFixtureSource` class.
- Inline cases are read only from a restored project, because Roslyn knows the arguments of an attribute only when its type is known. Before a restore, a method shows no cases until it has run.
- Other `TestName` placeholders, such as `{C}` and `{p}`, are shown as written until the method has run.
- A case with an array among its `TestCase` arguments shows a wrong name until its method has run.
- Before the first run of a `TestFixtureSource` class, its cases have no fixture. Running one runs it in every fixture, and the row does not say so.

## Details area (#17)

The user accepted this sketch on 2026-12-15, before the work started. It ships in two PRs. Part 1 has the details, stack links, output and the group summary in a fixed layout. Part 2 has the expected and actual difference, the splitter and the layout beside the tree.

| State                                       | Owner                  | Others                                                       |
| ------------------------------------------- | ---------------------- | ------------------------------------------------------------ |
| A case's details over all target frameworks | Helper, `Tally`        | The first failure, otherwise the last result                 |
| The cap of 100,000 characters per text      | Helper                 | Output keeps its end and says how much was cut               |
| The latest details of each key              | `Session`, not `state` | `detailsOf(key)`                                             |
| Which key the panel shows details of        | `Panel` in `main.ts`   | Posts them when asked, and again when that key gets a result |
| The selected row                            | Panel, `App`           | A failed test in a group summary selects its row             |

```ts
interface Details {
  message?: string; // shown as "Reason" when skipped
  stackTrace?: string;
  output?: string; // standard output
  errors?: string; // standard error
  info?: string; // the framework's additional info
}
// ResultEvent gets details?: Details, only when the status is not "running".
type PanelMessage = ... | { kind: "details"; key: string } | { kind: "openFile"; file: string; line: number };
type HostMessage = PanelState | { kind: "details"; key: string; details: Details | undefined };
```

- `PanelState` carries no details, because the host sends it every 100 ms and output can be long. Only the details of the selected row are ever in the page.
- A test that is queued or running keeps showing its previous details.
- A stack frame with `in <file>:line N` is a link. A file that is not there shows the same error as opening a source.
- NUnit's adapter adds each failure's trace as `1) …`, `2) …` after the test's own trace. The helper drops a lone `1)` that repeats that trace (#54), and a frame after `N)` is still a link.
- A class or a method with cases shows a summary: counts, not run, total duration and up to 50 failed tests.

### Changes made during the work

The user accepted these on 2026-12-15.

- Clicking a frame whose file is missing shows the error that opening a source already shows, "Casetree could not open <file>: …", not a warning of its own. A separate check gave `main.ts` more functions than code-ratchet allows, for the same result.
- Only classes, methods and cases are rows, so a summary is shown for a class or a method with cases. Namespaces and projects can be run but not selected.
- Selecting a failure in a summary opens its section if it is closed.
- `menuContextOf` moved from `main.ts` to `menu.ts` and got a test, to make room for the new messages under code-ratchet's function limit.
- The reviewer found that details were posted at once while the state waits up to 100 ms, so new details briefly showed under the old status. The host now marks them changed when a finished result of the key arrives, and posts them right after the state in the same throttled post. A running result no longer posts them.

### Expected and actual difference (part 2)

The user accepted this design on 2026-12-15, see the comment on #17. It is the first of the two PRs of part 2. The splitter, the layout beside the tree, #48 and #50 follow in the second.

- `differenceOf(message)` in `src/panel/difference.ts` is a pure function. It finds an `Expected:` line followed directly by `But was:` (NUnit) or `Actual:` (xUnit), so a custom message line that starts with `Expected:` is skipped. It returns `undefined` without such a pair, or when the values are empty or equal.
- A value in quotes, with xUnit's `···` outside them, has its escaped newlines, tabs and backslashes read left to right, then is split into lines. The diff is a plain LCS by line, then by character inside each changed pair, paired in order.
- `Difference` in `difference-view.tsx` shows it above the message, only for a failed test. The message stays as it is.
- Above 2,000 × 2,000 cells, lines are shown as all changed and characters are not marked, so a huge value cannot keep the panel busy. The diff is computed again only when the message or status changes.
- The spec reviewer found that a Windows path such as `"C:\\temp\\new"` was split at `\n`, that a custom `Expected:` line was paired with the framework's actual value, and that the size guard marked every character. All three are fixed and tested.

### Layout and totals (part 2, second PR)

The user accepted this sketch on 2026-12-15, before the work started.

| State                            | Owner                                       | Others                                                             |
| -------------------------------- | ------------------------------------------- | ------------------------------------------------------------------ |
| Collapsed keys and the two sizes | `main.tsx`, through `savedOf` in `saved.ts` | `App` keeps them in `layout` and saves each change                 |
| Below or beside                  | `useBeside` in `app.tsx`, `matchMedia`      | The CSS uses the same 600 px in a media query                      |
| The selection, now also empty    | `App`                                       | Escape, which `move` turns into `clear`, or a click below the rows |

- `Saved` is `{ collapsed, below, beside }`. The sizes are the details' share of the panel, between 0.2 and 0.8. The state of the panel before this change, a plain array of collapsed keys, still reads as `collapsed`.
- `keyResize` and `dragResize` in `resize.ts` hold the splitter's rules: 10 px per arrow key, Home and End go to the limits. `Splitter` is a focusable `role="separator"` with pointer capture.
- With no row selected, `AllTests` shows `summaryOf` with the empty prefix: the latest result of every test, under "All tests". Without any test it keeps the hint.
- `arcsOf` in `ring.ts` gives the arcs in the order passed, failed, skipped, not run. `Ring` draws them as SVG circles with `stroke-dasharray`, hidden from screen readers because the counts are text.
- The tree has `user-select: none` (#48). The details area keeps normal selection.

Changes made during the work, accepted by the user on 2026-12-15 when they asked for the PR:

- `AllTests`, `Ring` and `Splitter` each have a file of their own with one caller. code-ratchet's `unrelated-groups` rule counts two components in one file that do not call each other as two groups.
- The spec reviewer found that Home set the separator's value to its maximum, that a drag selected text in the details, and that a class without tests drew no ring at all. The value is now the separator's position, the drag calls `preventDefault`, and the ring has a track circle.
- A click below the rows clears the selection only when the list has empty space below them. When the rows fill the list, Escape is the way.

### Limits

- The values are what the framework printed, which it may have shortened. Only the frameworks' own English labels are found.
- Message and stack trace keep their start when cut. Output, errors and additional info keep their end.
- Only English stack traces have links, because the pattern is `at … in <file>:line N`. A build with `/_/` paths, such as one with `ContinuousIntegrationBuild`, gives links that show the error.
- A summary counts finished results, like a section. A queued or running test counts with its previous result, or as not run.

The other shape let the panel ask again when it saw in `PanelState` that the key was no longer pending. It was rejected because the throttle can merge "queued" and "done" of a fast test, so the panel would miss the change.

## Showing what a run does (#51)

The toolbar says "Building 3 projects…" and then "Running 12 tests…", with a spinner. `Session` counts the projects and keys of a run when it starts and puts them in `Run`. The counts do not change during the run, also when the engine finds more cases. `phaseText` in `src/panel/phase.ts` makes the text.

The "Casetree" Output channel shows every line the helper writes to standard error. `startHelper` takes anything with `appendLine`, and `main.ts` passes the channel. The helper logs "Run started" with the date, the projects it builds, the `dotnet build` command with its arguments, each build line as it reads it, and "Run finished", also when the run was stopped or failed. Its standard error is UTF-8, like its standard output. The channel keeps earlier runs and never opens by itself. When the last run has problems, a "Show output" link under them sends `showOutput`, which opens it.

The other shape sent log lines as a `log` event on standard output through `Session`. It was rejected because the session has no use for them, and standard error already carried the helper's logs.

### Changes made during the work

- `startHelper` takes `log: { appendLine }` instead of the sketched `onLog` callback, because the callback put `main.ts` over code-ratchet's function limit. Accepted by the user.

### Limits

- The build lines come from `dotnet build`'s console, which uses the system's own encoding, so a character it cannot show is a `?` in the channel. The build errors in the panel still come from the UTF-8 log file.
- When the helper crashes, its stop message ends with its last line on standard error. After a build without a crash message, that can be a build line.
- Nothing tests that build lines arrive while the build runs rather than at its end. The code writes each line as it reads it.

## Debugging (#15)

The agreed scope is in the comment on #15: https://github.com/johanpearson/vscode-testrunner/issues/15#issuecomment-7752692988

```mermaid
sequenceDiagram
    participant D as debugger.ts
    participant E as Extension host
    participant H as Helper
    participant V as VSTest
    E->>H: run, debug
    H->>V: RunTestsWithCustomTestHost, launcher with IsDebug
    V->>H: AttachDebuggerToProcess(pid), the test process waits
    H->>E: attach, pid and project
    E->>D: start a coreclr attach
    D->>E: started, or VS Code's error
    E->>H: attached, with the pid and the error if any
    H->>V: true or false
```

### Messages

| Message               | Content                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `run` command         | `debug: true` for a debug run                                                                                                                                                      |
| `attach` event        | The test process ID and the project name, for "Casetree: <project>"                                                                                                                |
| `attached` command    | The answer to `attach`, with its test process ID and VS Code's message when the attach failed. The helper drops an answer for another process, which VS Code can send after a stop |
| `debugEnded` command  | The ID of the test process whose debug session ended                                                                                                                               |
| `run` request (panel) | `debug: true` from the Debug button                                                                                                                                                |
| `Run` in `PanelState` | `debug`, so the toolbar says "Debugging 12 tests…"                                                                                                                                 |

### Who owns what

| State                                 | Owner         | Others                                                                |
| ------------------------------------- | ------------- | --------------------------------------------------------------------- |
| The test processes and their lifetime | Helper        | The host only reports that the debug session ended                    |
| Waiting for the debugger              | Helper        | Its launcher (`ITestHostLauncher3`) waits for `attached`, or for Stop |
| Whether a queued run debugs           | `Session`     | Repeat last keeps the last run's flag. Rerun failed never debugs      |
| The C# extension, the debug session   | `debugger.ts` | It imports `vscode`, holds VS Code calls and no logic to test         |

### Rules

- A debug run runs one project at a time (`MaxCpuCount` 1), and only the newest target framework of each project. The helper reads it from `tfm` in the assembly's `.runtimeconfig.json`. A config without `tfm` still starts, so it counts as the oldest.
- The helper names the project of an `attach` event by comparing `AttachDebuggerInfo.Sources` with the project's assemblies. The two never differ in case or slashes, because VSTest passes on the paths that the helper gave it for discovery.
- VSTest starts the test process itself and calls `AttachDebuggerToProcess`. No test runs until the helper returns.
- When the attach fails, the run problem is "The debugger could not attach: " and VS Code's message. VSTest then runs that project's tests without the debugger.
- VS Code's Stop on an attach session only detaches, and the tests would go on. On `debugEnded` the helper therefore stops the run if that test process is still alive. If it has exited, the session ended because its project finished, and the run goes on. The command names the process, because the next project's process can already wait for the debugger when the previous session ends.
- Casetree's Stop needs nothing new: ending the test process ends the debug session.
- During a debug session VS Code shows Run and Debug, for the variables and the call stack. The Debug Console never opens, because for an attached test process it only lists the modules it loads. When our session ends, Casetree focuses its panel, so the results are in view. Agreed with the user after trying it.
- A debug run shows the "Casetree" Output channel, without focus, when the debugger attaches. This is the only time the channel opens by itself (see #51). Agreed with the user after trying it.
- A row's Run and Debug buttons also select the row, so that its details show afterwards. Debug Tests... in the Command Palette does not, because the panel alone owns the selection. Agreed with the user after trying it. The panel saves the selected key with its layout in the webview state, because VS Code builds the panel again when Casetree comes back.
- Without `ms-dotnettools.csharp`, a Debug request starts nothing and VS Code shows a notification with an Install button. "Debug Tests..." checks before it shows the quick pick.
- Debugging uses the Debug configuration. The loader and the build set `Configuration=Debug` for every run, because the assembly paths are read when the folder is loaded. #21 must keep debugging on Debug when it adds the configuration setting.
- The C# extension stops on failed assertions as "user-unhandled" exceptions. The README says how to turn that off in the Breakpoints view.
- `smoke/debug.cjs` debugs one passing sample test with C# extension 11.10.7, which `smoke/run.mjs` installs from the Marketplace into its own extensions folder. The test calls `run` on Casetree's API, because it cannot press a button in the webview. A failing test would stop in the debugger.

### Measurements

Measured on Windows with VSTest 18.13, C# extension 11.10.7 without C# Dev Kit, and the NUnit sample.

| Question                                               | Result                                         |
| ------------------------------------------------------ | ---------------------------------------------- |
| Which launcher method does VSTest call with `IsDebug`? | `ITestHostLauncher3.AttachDebuggerToProcess`   |
| Does a test run before the attach returns?             | No                                             |
| How long does a `coreclr` attach take?                 | 4 to 8 s                                       |
| Does VSTest time out while a test is paused?           | No, not in almost 5 minutes                    |
| What does VS Code's Stop do to an attach session?      | It detaches. The tests run to the end          |
| What happens to the test process when VS Code closes?  | It ends, and VSTest reports the run as aborted |
| How long does the smoke test's C# install take?        | 13 s and 322 MB, debugger included             |

### Changes made during the work

- After a failed attach, the tests run without the debugger, instead of the project being aborted. VSTest does this by itself when the launcher returns false, and aborting would need extra code and hide a "Test host process crashed" message. Accepted by the user.
- The attach event's field is `projectName`, because `project` is a whole project in other events.
- `startHelper` gives `attach` events to an optional `debugger` object, and `onEvent` gets every other event, typed `SessionEvent`. The sketch routed them in `main.ts`, but that branch put `load` over code-ratchet's complexity limit.

### Limits

- A debug session of your own that is named "Casetree: …" and attaches to a process by its ID is taken for one of Casetree's. When it ends while that process still runs, the helper stops the current Casetree run.
- With several projects, each has its own debug session. Between two projects the sidebar shows Casetree for a moment, until the next session starts.

### The shape we did not choose

The host would decide that the end of the debug session means Stop, by checking the process ID from Node. It was rejected because the helper owns the test processes and their lifetime.

## Tests in the editor (#16)

The agreed scope is in the comment on #16: https://github.com/johanpearson/vscode-testrunner/issues/16#issuecomment-7766516566. Part 1 adds the Run and Debug links above each class and method and the commands at the cursor. Part 2 adds the status icons and the failure messages.

| State                                      | Owner        | Others                                                             |
| ------------------------------------------ | ------------ | ------------------------------------------------------------------ |
| Where each declaration starts and ends     | Helper       | Sends it as `extents` on each class and method location            |
| Where it is now, after edits in VS Code    | `Locations`  | Moves the extents along with the names                             |
| Which keys a link or the cursor stands for | `Locations`  | `places(file)` for the links, `at(file, position)` for the cursor  |
| The links and the commands at the cursor   | `editor.ts`  | Gets the session, `request` and `reveal` from the panel host       |
| The selected row                           | Panel        | `reveal` only asks it to select a key, now or when it says `ready` |
| Whether a result is outdated               | `Session`    | Counts when each result arrived and each file was last edited      |
| The icons and failures of a file           | `marks.ts`   | `marksOf(session, file)`, a plain function                         |
| The decorations                            | `marking.ts` | Draws `marksOf` in each visible C# editor                          |

- An extent is a whole declaration, attributes included. A partial class has one for each part, and its parts can be in other files. Cases and data sources have none.
- Several tests can come from one place: an inherited method in each derived class. A link and the cursor run all of them, so a run request has a list of key prefixes. "Show Test in Panel" shows the first.
- At the cursor, the innermost declaration wins. That is the method in a class, and the nested class in its outer class. On the line of a case with a place of its own it is the case (#64).
- Casetree starts when a C# file is opened, and loads the tests then, so the links appear without the panel. It also starts with its panel or a command, which load them too.
- The links, icons and failures are drawn again each time the panel's state is sent, at most every 100 ms. After an edit, VS Code asks for the links again by itself, and the edited editor is drawn again.
- A class, method or inline case shows the status of all its tests, with the panel's rule from `shared/status.ts`. Several tests at one place, such as an inherited method, show one status together.
- A result is outdated when its file was edited after it arrived. Its icon is dimmed, its hover says so and its failure is hidden, until the test runs again. A queued or running test is not outdated. A test that never ran has no result, so its icon is not dimmed.
- A failure is shown in the file of its method only, at the top stack frame in that file. Without one, such as for a failure in a helper in another file, it is shown at the method. Several failures on one line show the first message and how many more.
- The status shows when hovering over the name, because VS Code shows an extension's hover over text only, not over a gutter icon.
- A gutter icon is an image, so it has VS Code's default test colors for light and dark themes, and does not follow a custom or high contrast theme. Its shape tells the status without color.
- The running icon turns, as in the panel. The scope asked for a static icon, but the user wanted to see which test runs after trying it. An image cannot use CSS, so the SVG animates itself.
- `marksOf` looks only at the classes with a place in the file. With 10,000 tests and 100 in the file it took 7 ms, against 145 ms when it looked at every test.
- Casetree registers no test controller, so its tests never appear in VS Code's Testing view.

The other shape sent one run for each key of a place. It was rejected because an inherited method would build and run once for each derived class, and the panel's buttons would still work differently from the links.

Limits:

- Tests added after the folder was loaded get no links or icons until #11.
- A partial class has its links above its first part only. The commands at the cursor work in every part.
- The links and icons are always on until #21 adds a setting.
- Every edit of a file dims all its icons, also of tests the edit did not touch, until #11. Failure lines are not moved by edits, because an edit hides them. #11 must move them if it narrows the dimming.
- Nothing checks automatically that the Testing view stays empty, because VS Code's API does not list the test controllers of other extensions.

## Data cases in the editor (#64)

The agreed scope is in the comment on #64: https://github.com/johanpearson/vscode-testrunner/issues/64#issuecomment-7773723875.

| State                                    | Owner       | Others                                                         |
| ---------------------------------------- | ----------- | -------------------------------------------------------------- |
| Which cases have a place of their own    | `Locations` | Inline cases and cases written out in a data source            |
| The files whose edits outdate a result   | `Locations` | `files(key)`: the test's place and its line in a data source   |
| What a run asks for a case not yet known | `Session`   | Runs its method, because the case is known only after that run |

- A case written out in a data source shows a status on its line, also when the data source is in another file. The declaration of the data source shows none. Failures stay in the file of the method.
- On the line of a case with a place of its own, inline or in a data source, the commands at the cursor run, debug or show that case. A line with a case of several methods, such as a data source they share, runs all of them.
- A case's result is outdated when the file of its method or the file of its line in a data source is edited after it arrived. As for any outdated result, its method and class icons dim too and its failure is hidden.
- A data case is in the test list only after its method has run. Before that, its line shows "Not run", running it runs its method, and its line shows the method's queued or running status during that run.

Limits:

- Only the line where a case starts counts at the cursor. On a later line of a case written over several lines, the cursor finds the class or method around it.
- Opening a data case from the panel still opens its method. "Go to Data Source" opens its line.
- Before its method's first run, "Show Test in Panel" on a data case line selects nothing, because the case has no row yet.
- Any run request for a case that is not known runs its method, not only the commands at the cursor. Only a case read from source before its first run, or one removed since, can be such a case.

## The panel's context menu (#65)

The agreed scope is in the comment on #65: https://github.com/johanpearson/vscode-testrunner/issues/65#issuecomment-7798641173.

- Class, method and case rows have Run Test, Debug Test and Go to Test. They send the same request as the row's buttons and the same open as a double-click. The right-click that opens the menu selects the row, as a row button does.
- Their context carries the row key. A class row now carries it too.
- A right-click selects its row first, so the selection and the details show the row the menu acts on. Selecting several rows is #67.
- The commands are in `editor.ts`, because `main.ts` is at code-ratchet's function limit. `Tests` gives them the panel host's `openSource`.
- Menu groups are `1_run`, `2_go` and `3_copy`, so the run commands come first. VS Code always shows a group named `navigation` first.

## Limits

- The helper needs the .NET 10 SDK or later, because Roslyn's project loader has no version for older runtimes. Test projects can still target .NET 8.
- If the opened folder itself has exactly one solution file, its projects are loaded. Otherwise every C# project in the folder is loaded, until #21 adds the solution picker.
- Before a restore, tests that only have NUnit's `[Theory]` are not found, because xUnit has an attribute with the same name.
- The panel creates an element for every row. #23 measures if it has to draw only the visible ones.
- CI must keep one job named `check`, because the repo ruleset requires it. The Windows and Linux jobs run beside it, and `check` waits for them. macOS runs only when CI is started by hand (#33).
