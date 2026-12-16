import * as vscode from "vscode";
import type { RunAction, RunRequest } from "../shared/messages.js";
import type { Locations, SourceLocation } from "./locations.js";
import { menuContextOf } from "./menu.js";

// What the editor needs from the panel host. An interface, because main.ts imports this file.
export interface Tests {
  readonly session: { readonly locations: Locations; readonly state: { loading: boolean } } | undefined;
  request(request: RunRequest): Promise<void>;
  reveal(key: string): Promise<void>;
}

type Keys = [string, ...string[]];

// Only this file, main.ts and debugger.ts import vscode. Changed fires after each helper event but results.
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
