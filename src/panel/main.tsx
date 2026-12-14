import { render } from "preact";
import type { PanelMessage, PanelState } from "../shared/messages.js";
import { App } from "./app.js";
import "./panel.css";

declare function acquireVsCodeApi(): {
  postMessage(message: PanelMessage): void;
  getState(): string[] | undefined;
  setState(collapsed: string[]): void;
};

const vscode = acquireVsCodeApi();

window.addEventListener("message", ({ data }: MessageEvent<PanelState>) => {
  render(
    <App
      state={data}
      send={(kind) => vscode.postMessage({ kind })}
      collapsed={vscode.getState() ?? []}
      saveCollapsed={(keys) => vscode.setState(keys)}
    />,
    document.body,
  );
});

vscode.postMessage({ kind: "ready" });
