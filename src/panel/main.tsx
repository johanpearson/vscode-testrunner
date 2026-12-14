import { render } from "preact";
import type { PanelMessage, PanelState } from "../shared/messages.js";
import { App } from "./app.js";
import "./panel.css";

declare function acquireVsCodeApi(): {
  postMessage(message: PanelMessage): void;
  getState(): unknown;
  setState(collapsed: string[]): void;
};

const vscode = acquireVsCodeApi();

window.addEventListener("message", ({ data }: MessageEvent<PanelState>) => {
  render(
    <App
      state={data}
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
