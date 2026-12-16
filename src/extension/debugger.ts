import * as vscode from "vscode";
import type { AttachEvent, RunRequest } from "../shared/messages.js";
import type { Helper } from "./helper.js";

const csharp = "ms-dotnettools.csharp";
const prefix = "Casetree: ";

// Attaches Microsoft's C# debugger to the test processes of a debug run. Only this file and main.ts import vscode.
export class Debugger implements vscode.Disposable {
  private readonly ended: vscode.Disposable;

  // The panel's helper changes when the folder is opened again.
  constructor(private readonly panel: { readonly helper: Helper | undefined; readonly output: vscode.OutputChannel }) {
    this.ended = vscode.debug.onDidTerminateDebugSession(({ name, configuration }) => {
      const processId: unknown = configuration["processId"];
      if (!name.startsWith(prefix) || typeof processId !== "number") return;
      panel.helper?.send({ kind: "debugEnded", processId });
      // VS Code shows Run and Debug during the session. The results are in Casetree.
      void vscode.commands.executeCommand("casetree.panel.focus");
    });
  }

  attach({ processId, projectName }: AttachEvent): void {
    // The Debug Console would only show the modules that the test process loads.
    const configuration = {
      type: "coreclr",
      request: "attach",
      name: `${prefix}${projectName}`,
      processId,
      internalConsoleOptions: "neverOpen",
    };
    // The Casetree output shows in place of the Debug Console. A normal run never opens it by itself.
    this.panel.output.show(true);
    void vscode.debug
      .startDebugging(undefined, configuration)
      .then(
        (started) => (started ? {} : { error: "VS Code could not start the debugger." }),
        (error: unknown) => ({ error: String(error) }),
      )
      .then((answer) => this.panel.helper?.send({ kind: "attached", processId, ...answer }));
  }

  // A debug request needs the C# extension. Without it, nothing starts and VS Code offers to install it.
  async allows(request: RunRequest): Promise<boolean> {
    if (request.kind !== "run" || request.debug !== true) return true;
    if (vscode.extensions.getExtension(csharp)) return true;
    const choice = await vscode.window.showErrorMessage("Debugging needs Microsoft's C# extension.", "Install");
    if (choice === "Install") await vscode.commands.executeCommand("workbench.extensions.installExtension", csharp);
    return false;
  }

  dispose(): void {
    this.ended.dispose();
  }
}
