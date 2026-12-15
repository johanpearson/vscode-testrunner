import * as vscode from "vscode";
import type { AttachEvent, RunRequest } from "../shared/messages.js";
import type { Helper } from "./helper.js";

const csharp = "ms-dotnettools.csharp";
const prefix = "Casetree: ";

// Attaches Microsoft's C# debugger to the test processes of a debug run. Only this file and main.ts import vscode.
export class Debugger implements vscode.Disposable {
  private readonly ended: vscode.Disposable;

  // The panel's helper changes when the folder is opened again.
  constructor(private readonly panel: { readonly helper: Helper | undefined }) {
    this.ended = vscode.debug.onDidTerminateDebugSession(({ name, configuration }) => {
      const processId: unknown = configuration["processId"];
      if (name.startsWith(prefix) && typeof processId === "number")
        panel.helper?.send({ kind: "debugEnded", processId });
    });
  }

  attach({ processId, projectName }: AttachEvent): void {
    const configuration = { type: "coreclr", request: "attach", name: `${prefix}${projectName}`, processId };
    void vscode.debug
      .startDebugging(undefined, configuration)
      .then(
        (started) => (started ? {} : { error: "VS Code could not start the debugger." }),
        (error: unknown) => ({ error: String(error) }),
      )
      .then((answer) => this.panel.helper?.send({ kind: "attached", ...answer }));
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
