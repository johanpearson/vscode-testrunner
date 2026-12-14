import { randomUUID } from "node:crypto";
import * as vscode from "vscode";
import type { PanelMessage, PanelState } from "../shared/messages.js";
import { type Helper, startHelper } from "./helper.js";
import { pageHtml } from "./page.js";
import { applyEvent, loadingState } from "./state.js";

// The smoke test reads these. Webview content cannot be inspected from outside.
export interface CasetreeApi {
  state(): PanelState;
  panelShown(): boolean;
}

export function activate(context: vscode.ExtensionContext): CasetreeApi {
  const panel = new Panel(context.extensionUri);
  context.subscriptions.push(
    panel,
    vscode.window.registerWebviewViewProvider("casetree.panel", panel),
    vscode.workspace.onDidGrantWorkspaceTrust(() => panel.load()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => panel.load()),
  );
  return { state: () => panel.state, panelShown: () => panel.shown };
}

class Panel implements vscode.WebviewViewProvider, vscode.Disposable {
  state: PanelState = loadingState;
  shown = false;
  private helper: Helper | undefined;
  private view: vscode.WebviewView | undefined;

  constructor(private readonly extension: vscode.Uri) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.onDidDispose(() => (this.view = undefined));
    const dist = vscode.Uri.joinPath(this.extension, "dist");
    view.webview.options = { enableScripts: true, localResourceRoots: [dist] };
    view.webview.onDidReceiveMessage((message: PanelMessage) => this.receive(message));
    view.webview.html = pageHtml({
      cspSource: view.webview.cspSource,
      nonce: randomUUID(),
      script: String(view.webview.asWebviewUri(vscode.Uri.joinPath(dist, "panel.js"))),
      style: String(view.webview.asWebviewUri(vscode.Uri.joinPath(dist, "panel.css"))),
    });
    if (!this.helper) this.load();
  }

  load(): void {
    this.dispose();
    // shortcut: only the first folder of a multi-root workspace is read, until the solution picker (#21)
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) return this.show({ kind: "noFolder" });
    if (!vscode.workspace.isTrusted) return this.show({ kind: "untrusted" });

    this.show(loadingState);
    this.helper = startHelper({
      command: ["dotnet", vscode.Uri.joinPath(this.extension, "dist", "helper", "Casetree.Helper.dll").fsPath],
      onEvent: (event) => this.show(applyEvent(this.state, event)),
      onStopped: (message) => this.show({ kind: "stopped", message }),
    });
    this.helper.send({ kind: "open", folder: folder.uri.fsPath });
  }

  dispose(): void {
    this.helper?.dispose();
    this.helper = undefined;
  }

  private receive(message: PanelMessage): void {
    switch (message.kind) {
      case "ready":
        this.shown = true;
        return this.show(this.state);
      case "restart":
        return this.load();
      case "trust":
        void vscode.commands.executeCommand("workbench.trust.manage");
        return;
      case "openFolder":
        void vscode.commands.executeCommand("workbench.action.files.openFolder");
        return;
      default: {
        const _exhaustive: never = message.kind;
        return _exhaustive;
      }
    }
  }

  // shortcut: the whole state is sent on every change, split it when live results make that slow (#7)
  private show(state: PanelState): void {
    this.state = state;
    void this.view?.webview.postMessage(state);
  }
}
