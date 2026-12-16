import { randomUUID } from "node:crypto";
import * as vscode from "vscode";
import { resultKey } from "../shared/keys.js";
import type { HostMessage, PanelMessage, PanelState, RunAction, RunRequest, SessionEvent } from "../shared/messages.js";
import { Debugger } from "./debugger.js";
import { editorParts, showSource } from "./editor.js";
import { type Helper, startHelper } from "./helper.js";
import { type MenuContext, menuContextOf } from "./menu.js";
import { pageHtml } from "./page.js";
import { partsOf } from "./parts.js";
import { Session } from "./session.js";
import { throttle } from "./throttle.js";

// The smoke test uses these. Webview content cannot be inspected or clicked from outside.
export interface CasetreeApi {
  state(): PanelState;
  panelShown(): boolean;
  open(key: string): Promise<void>;
  run(request: RunRequest): Promise<void>;
}

export function activate(context: vscode.ExtensionContext): CasetreeApi {
  const output = vscode.window.createOutputChannel("Casetree");
  const lenses = new vscode.EventEmitter<void>();
  const panel = new Panel(context.extensionUri, output, lenses);
  context.subscriptions.push(
    output,
    lenses,
    panel,
    panel.debugger,
    ...panel.commands(),
    ...editorParts(panel, lenses.event),
    vscode.window.registerWebviewViewProvider("casetree.panel", panel),
    vscode.workspace.onDidGrantWorkspaceTrust(() => panel.load()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => panel.load()),
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) =>
      panel.session?.locations.edit(document.uri.fsPath, contentChanges),
    ),
  );
  // Casetree starts with its panel, a command or the first C# file. The editor's links need the tests in each case.
  panel.load();
  return {
    state: () => panel.state,
    panelShown: () => panel.shown,
    open: (key) => panel.openSource(key),
    run: panel.request.bind(panel),
  };
}

class Panel implements vscode.WebviewViewProvider, vscode.Disposable {
  state: PanelState = new Session().state;
  shown = false;
  readonly debugger = new Debugger(this);
  helper: Helper | undefined; // the debugger answers through it
  session: Session | undefined; // the editor reads its locations
  private view: vscode.WebviewView | undefined;
  private detailsKey: string | undefined;
  private detailsChanged = false;
  private ready = false; // the panel's script listens
  private revealed: string | undefined; // the key to select when the panel is ready

  constructor(
    private readonly extension: vscode.Uri,
    readonly output: vscode.OutputChannel, // the debugger shows it
    private readonly lenses: vscode.EventEmitter<void>,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.onDidDispose(() => (this.view = undefined));
    // A hidden panel loses its script, and says ready again when it is shown.
    view.onDidChangeVisibility(() => (this.ready &&= view.visible));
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

    const session = new Session();
    this.session = session;
    this.show(session.state);
    this.helper = startHelper({
      command: ["dotnet", vscode.Uri.joinPath(this.extension, "dist", "helper", "Casetree.Helper.dll").fsPath],
      onEvent: (event) => this.received(session, event),
      log: this.output,
      debugger: this.debugger,
      onStopped: (message) => {
        this.session = undefined;
        this.show({ kind: "stopped", message });
      },
    });
    this.helper.send({ kind: "open", folder: folder.uri.fsPath });
  }

  private received(session: Session, event: SessionEvent): void {
    const command = session.receive(event);
    if (command) this.helper?.send(command);
    if (event.kind !== "result") this.lenses.fire();
    if (event.kind === "result" && event.status !== "running")
      this.detailsChanged ||= resultKey(event) === this.detailsKey;
    this.post();
  }

  dispose(): void {
    this.helper?.dispose();
    this.helper = undefined;
    this.session = undefined;
  }

  async openSource(key: string): Promise<void> {
    const location = this.session?.locations.get(key);
    if (location) await showSource(location);
  }

  // The panel owns the selection, so the host only asks it to select a key, now or when it is ready.
  async reveal(key: string): Promise<void> {
    this.revealed = this.ready ? undefined : key;
    if (this.ready) void this.view?.webview.postMessage({ kind: "select", key } satisfies HostMessage);
    await vscode.commands.executeCommand("casetree.panel.focus");
  }

  commands(): vscode.Disposable[] {
    return [
      ...Object.entries(runRequests).map(([name, request]) =>
        vscode.commands.registerCommand(`casetree.${name}`, (context: unknown) => {
          const wanted = request(menuContextOf(context));
          if (wanted) void this.request(wanted);
        }),
      ),
      ...Object.entries(picks).map(([name, request]) =>
        vscode.commands.registerCommand(
          `casetree.${name}`,
          async () => (await this.debugger.allows(request)) && this.pick(request),
        ),
      ),
      vscode.commands.registerCommand("casetree.copyName", copyName),
    ];
  }

  private async pick(request: RunAction): Promise<void> {
    await this.open();
    const projects = this.state.kind === "tests" ? this.state.projects : [];
    const part = await vscode.window.showQuickPick(partsOf(projects), {
      placeHolder: `Select a project, namespace, class or test to ${request.debug ? "debug" : "run"}`,
      matchOnDescription: true,
    });
    if (part) await this.request({ ...request, prefixes: [part.prefix] });
  }

  async request(request: RunRequest): Promise<void> {
    if (!(await this.debugger.allows(request))) return;
    void this.open();
    const command = this.session?.request(request);
    if (command) this.helper?.send(command);
    this.post();
  }

  // A command can be used before the panel was ever shown.
  private async open(): Promise<void> {
    if (!this.helper) this.load();
    if (!this.view) await vscode.commands.executeCommand("casetree.panel.focus");
  }

  private receive(message: PanelMessage): void {
    switch (message.kind) {
      case "ready":
        this.shown = this.ready = true;
        this.show(this.state);
        if (this.revealed !== undefined) void this.reveal(this.revealed);
        return;
      case "restart":
        return this.load();
      case "trust":
        void vscode.commands.executeCommand("workbench.trust.manage");
        return;
      case "openFolder":
        void vscode.commands.executeCommand("workbench.action.files.openFolder");
        return;
      case "showOutput":
        return this.output.show(true);
      case "open":
        return void this.openSource(message.key);
      default:
        return this.ask(message);
    }
  }

  private ask(
    message: Exclude<PanelMessage, { kind: "ready" | "restart" | "trust" | "openFolder" | "showOutput" | "open" }>,
  ): void {
    if (message.kind === "openFile") return void showSource({ ...message, character: 0 });
    if (message.kind !== "details") return void this.request(message);
    this.detailsKey = message.key;
    this.postDetails();
  }

  private postDetails(): void {
    this.detailsChanged = false;
    const key = this.detailsKey;
    if (key === undefined) return;
    const message: HostMessage = { kind: "details", key, details: this.session?.detailsOf(key) };
    void this.view?.webview.postMessage(message);
  }

  private show(state: PanelState): void {
    this.state = state;
    this.post();
  }

  // Results can arrive faster than the panel can draw them. New details follow the state they belong to.
  private readonly post = throttle(() => {
    void this.view?.webview.postMessage(this.state);
    if (this.detailsChanged) this.postDetails();
  }, 100);
}

const picks: Record<string, RunAction> = {
  run: { kind: "run", prefixes: [""] },
  debug: { kind: "run", prefixes: [""], debug: true },
};

const runRequests: Record<string, (context: MenuContext) => RunRequest | undefined> = {
  runAll: () => ({ kind: "run", prefixes: [""] }),
  runNamespace: ({ namespace }) => prefixRequest(namespace),
  runProject: ({ project }) => prefixRequest(project),
  rerunFailed: () => ({ kind: "rerunFailed" }),
  repeatLast: () => ({ kind: "repeatLast" }),
  stop: () => ({ kind: "stop" }),
};

async function copyName(context: unknown): Promise<void> {
  const { fullName } = menuContextOf(context);
  if (fullName !== undefined) await vscode.env.clipboard.writeText(fullName);
}

function prefixRequest(prefix: string | undefined): RunRequest | undefined {
  return prefix === undefined ? undefined : { kind: "run", prefixes: [prefix] };
}
