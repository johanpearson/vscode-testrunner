import { render } from "preact";
import type { DetailsMessage, HostMessage, PanelMessage, PanelState } from "../shared/messages.js";
import { App } from "./app.js";
import { type Saved, savedOf } from "./saved.js";
import "./panel.css";

declare function acquireVsCodeApi(): {
  postMessage(message: PanelMessage): void;
  getState(): unknown;
  setState(saved: Saved): void;
};

const vscode = acquireVsCodeApi();

let state: PanelState | undefined;
let details: DetailsMessage | undefined;
let reveal: { key: string } | undefined; // a new object for each request, so the same key can be shown again

window.addEventListener("message", ({ data }: MessageEvent<HostMessage>) => {
  if (data.kind === "details") details = data;
  else if (data.kind === "select") reveal = { key: data.key };
  else state = data;
  if (!state) return;
  render(
    <App
      state={state}
      details={details}
      reveal={reveal}
      send={(message) => vscode.postMessage(message)}
      saved={savedOf(vscode.getState())}
      save={(saved) => vscode.setState(saved)}
    />,
    document.body,
  );
});

vscode.postMessage({ kind: "ready" });
