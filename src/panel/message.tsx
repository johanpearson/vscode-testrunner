import type { PanelMessage } from "../shared/messages.js";
import type { Notice } from "./notice.js";

export type Send = (message: PanelMessage) => void;

export function Message({ text, button, send }: Notice & { send: Send }) {
  return (
    <div class="notice" role="status">
      <p>{text}</p>
      {button && <button onClick={() => send({ kind: button.sends })}>{button.label}</button>}
    </div>
  );
}
