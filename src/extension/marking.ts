import * as vscode from "vscode";
import { iconPaths } from "../shared/icons.js";
import type { Status } from "../shared/status.js";
import type { Tests } from "./editor.js";
import { type Failure, type Icon, marksOf } from "./marks.js";

type Theme = "light" | "dark";

// A gutter icon is an image, so it cannot use the theme's colors. These are VS Code's default test colors.
const colors: Record<Status, Record<Theme, string>> = {
  notRun: { light: "#848484", dark: "#848484" },
  queued: { light: "#cca700", dark: "#cca700" },
  running: { light: "#cca700", dark: "#cca700" },
  passed: { light: "#388a34", dark: "#73c991" },
  failed: { light: "#f14c4c", dark: "#f14c4c" },
  skipped: { light: "#848484", dark: "#848484" },
};
const statuses: Status[] = ["notRun", "queued", "running", "passed", "failed", "skipped"];

// The status icons in the gutter and the failure messages after their lines. Changed fires each time the panel's
// state is sent.
export function markers(tests: Pick<Tests, "session">, changed: vscode.Event<void>) {
  const icons = new Map(
    statuses.flatMap((status) =>
      [false, true].map((outdated) => [nameOf({ status, outdated }), iconType({ status, outdated })] as const),
    ),
  );
  const failures = vscode.window.createTextEditorDecorationType({
    after: { color: new vscode.ThemeColor("testing.message.error.decorationForeground"), margin: "0 0 0 2em" },
  });
  const draw = (editor: vscode.TextEditor) => {
    const { document } = editor;
    const marks = tests.session ? marksOf(tests.session, document.uri.fsPath) : { icons: [], failures: [] };
    for (const [name, type] of icons)
      editor.setDecorations(
        type,
        marks.icons.filter((icon) => nameOf(icon) === name).map((icon) => iconOptions(document, icon)),
      );
    editor.setDecorations(
      failures,
      marks.failures
        .filter(({ line }) => line < document.lineCount)
        .map((failure) => failureOptions(document, failure)),
    );
  };
  const drawAll = (only?: vscode.TextDocument) =>
    vscode.window.visibleTextEditors
      .filter(({ document }) => document.languageId === "csharp" && (only === undefined || document === only))
      .forEach(draw);
  return [
    ...icons.values(),
    failures,
    changed(() => drawAll()),
    vscode.window.onDidChangeVisibleTextEditors(() => drawAll()),
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      tests.session?.edit(document.uri.fsPath, contentChanges);
      drawAll(document);
    }),
  ];
}

type Look = Pick<Icon, "status" | "outdated">;

const nameOf = ({ status, outdated }: Look) => `${status}${outdated ? " outdated" : ""}`;

function iconType(look: Look): vscode.TextEditorDecorationType {
  return vscode.window.createTextEditorDecorationType({
    light: { gutterIconPath: iconUri(look, "light"), gutterIconSize: "75%" },
    dark: { gutterIconPath: iconUri(look, "dark"), gutterIconSize: "75%" },
  });
}

// The running icon turns, as in the panel. An image cannot use CSS animations, so it uses SVG's own.
const spin =
  '<animateTransform attributeName="transform" type="rotate" from="0 8 8" to="360 8 8" dur="1s" ' +
  'repeatCount="indefinite"/>';

function iconUri({ status, outdated }: Look, theme: Theme): vscode.Uri {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="${iconPaths[status]}" fill="none" ` +
    `stroke="${colors[status][theme]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ` +
    `opacity="${outdated ? 0.4 : 1}">${status === "running" ? spin : ""}</path></svg>`;
  return vscode.Uri.parse(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`);
}

// VS Code shows a decoration's hover over text only, so the status shows on the name.
function iconOptions(document: vscode.TextDocument, { line, character, hover }: Icon): vscode.DecorationOptions {
  const position = new vscode.Position(line, character);
  const range = document.getWordRangeAtPosition(position) ?? new vscode.Range(position, position);
  return { range, hoverMessage: hover };
}

function failureOptions(document: vscode.TextDocument, { line, text, hover }: Failure): vscode.DecorationOptions {
  return {
    range: document.lineAt(line).range,
    hoverMessage: new vscode.MarkdownString().appendCodeblock(hover, "text"),
    renderOptions: { after: { contentText: text } },
  };
}
