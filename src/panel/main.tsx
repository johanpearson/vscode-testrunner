import { render } from "preact";
import type { DetailsMessage, HostMessage, PanelMessage, PanelState } from "../shared/messages.js";
import { App } from "./app.js";
import "./panel.css";

declare function acquireVsCodeApi(): {
  postMessage(message: PanelMessage): void;
  getState(): unknown;
  setState(collapsed: string[]): void;
};

const vscode = acquireVsCodeApi();

let state: PanelState | undefined;
let details: DetailsMessage | undefined;

window.addEventListener("message", ({ data }: MessageEvent<HostMessage>) => {
  if (data.kind === "details") details = data;
  else state = data;
  if (!state) return;
  render(
    <App
      state={state}
      details={details}
      send={(message) => vscode.postMessage(message)}
      collapsed={savedKeys()}
      saveCollapsed={(keys) => vscode.setState(keys)}
    />,
    document.body,
  );
});

function savedKeys(): string[] {
  const saved = vscode.getState();
  return Array.isArray(saved) ? saved.filter((key) => typeof key === "string") : [];
}

vscode.postMessage({ kind: "ready" });
