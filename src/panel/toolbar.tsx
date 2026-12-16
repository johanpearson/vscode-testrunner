import type { TestsState } from "../shared/messages.js";
import { Icon } from "./icon.js";
import { IconButton } from "./icon-button.js";
import type { Send } from "./message.js";
import { phaseText } from "./phase.js";

export function Toolbar({ state, send }: { state: TestsState; send: Send }) {
  const { run, pending, results, canRepeat } = state;
  const busy = run !== undefined || Object.keys(pending).length > 0;
  const failed = Object.values(results).some(({ status }) => status === "failed");
  return (
    <div class="toolbar">
      <IconButton icon="runAll" label="Run all tests" onClick={() => send({ kind: "run", prefixes: [""] })} />
      <IconButton
        icon="rerunFailed"
        label="Rerun failed tests"
        disabled={!failed}
        onClick={() => send({ kind: "rerunFailed" })}
      />
      <IconButton
        icon="repeat"
        label="Repeat last run"
        disabled={!canRepeat}
        onClick={() => send({ kind: "repeatLast" })}
      />
      <IconButton icon="stop" label="Stop" disabled={!busy} onClick={() => send({ kind: "stop" })} />
      <span class="phase" role="status">
        {run && (
          <>
            <Icon name="running" className="status running" />
            {phaseText(run)}
          </>
        )}
      </span>
    </div>
  );
}
