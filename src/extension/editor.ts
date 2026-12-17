import * as vscode from "vscode";
import type { RunAction, RunRequest } from "../shared/messages.js";
import type { SourceLocation } from "./locations.js";
import { menuContextOf, rowRequest } from "./menu.js";
import type { Session } from "./session.js";

// What the editor needs from the panel host. An interface, because main.ts imports this file.
export interface Tests {
  readonly session: Session | undefined;
  request(request: RunRequest): Promise<void>;
  reveal(key: string): Promise<void>;
  openSource(key: string): Promise<void>;
}

type Keys = [string, ...string[]];

// Changed fires each time the panel's state is sent.
export function editorParts(tests: Tests, changed: vscode.Event<void>): vscode.Disposable[] {
  const run = (request: RunAction) => tests.request(request);
  return [
    vscode.languages.registerCodeLensProvider(
      { language: "csharp", scheme: "file" },
      {
        onDidChangeCodeLenses: changed,
        provideCodeLenses: ({ uri }) =>
          (tests.session?.locations.places(uri.fsPath) ?? []).flatMap(({ line, character, keys: prefixes }) => {
            const range = new vscode.Range(line, character, line, character);
            const lens = (title: string, request: RunAction) =>
              new vscode.CodeLens(range, { title, command: "casetree.runPlace", arguments: [request] });
            return [lens("Run", { kind: "run", prefixes }), lens("Debug", { kind: "run", prefixes, debug: true })];
          }),
      },
    ),
    vscode.commands.registerCommand("casetree.runPlace", run),
    vscode.commands.registerCommand("casetree.runTestAtCursor", () =>
      atCursor(tests, changed, (prefixes) => run({ kind: "run", prefixes })),
    ),
    vscode.commands.registerCommand("casetree.debugTestAtCursor", () =>
      atCursor(tests, changed, (prefixes) => run({ kind: "run", prefixes, debug: true })),
    ),
    vscode.commands.registerCommand("casetree.runTest", (context: unknown) => runRow(tests, context)),
    vscode.commands.registerCommand("casetree.debugTest", (context: unknown) =>
      runRow(tests, context, { debug: true }),
    ),
    vscode.commands.registerCommand("casetree.goToTest", async (context: unknown) => {
      const { key } = menuContextOf(context);
      if (key !== undefined) await tests.openSource(key);
    }),
    vscode.commands.registerCommand("casetree.goToDataSource", (context: unknown) => goToDataSource(tests, context)),
    vscode.commands.registerCommand("casetree.showTestInPanel", () =>
      atCursor(tests, changed, ([key]) => tests.reveal(key)),
    ),
  ];
}

// Like a run, a command used while the projects load waits for them.
async function atCursor(tests: Tests, changed: vscode.Event<void>, act: (keys: Keys) => Promise<void>): Promise<void> {
  while (tests.session?.state.loading) await new Promise<void>((resolve) => once(changed, resolve));
  const editor = vscode.window.activeTextEditor;
  const keys = editor ? (tests.session?.locations.at(editor.document.uri.fsPath, editor.selection.active) ?? []) : [];
  if (!isKeys(keys)) return void vscode.window.showInformationMessage("There is no test at the cursor.");
  await act(keys);
}

const isKeys = (keys: string[]): keys is Keys => keys.length > 0;

function once(event: vscode.Event<void>, listener: () => void): void {
  const subscription = event(() => {
    subscription.dispose();
    listener();
  });
}

// Like the row's buttons, it selects the row so that the details show what ran.
async function runRow(tests: Tests, context: unknown, debug?: { debug: true }): Promise<void> {
  const request = rowRequest(context, debug);
  if (!request) return;
  await Promise.all([...request.prefixes.map((key) => tests.reveal(key)), tests.request(request)]);
}

async function goToDataSource(tests: Tests, context: unknown): Promise<void> {
  const { key } = menuContextOf(context);
  const location = key === undefined ? undefined : tests.session?.locations.dataSource(key);
  if (location) await showSource(location);
}

export async function showSource({ file, line, character }: SourceLocation): Promise<void> {
  const position = new vscode.Position(line, character);
  const selection = new vscode.Range(position, position);
  await vscode.window
    .showTextDocument(vscode.Uri.file(file), { selection })
    .then(undefined, (error: unknown) =>
      vscode.window.showErrorMessage(`Casetree could not open ${file}: ${String(error)}`),
    );
}
