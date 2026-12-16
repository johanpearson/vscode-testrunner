import type { RunAction } from "../shared/messages.js";
import { attributesOf } from "./attributes.js";
import { IconButton } from "./icon-button.js";
import { Method } from "./method.js";
import type { Action } from "./move.js";
import type { Row } from "./rows.js";
import { Section } from "./section.js";

interface RowProps {
  row: Row;
  id: string;
  selected: boolean;
  act: (action: Action) => void;
  run: (request: RunAction) => void;
}

export function RowView({ row, id, selected, act, run }: RowProps) {
  const content = row.kind === "section" ? <Section {...row} /> : <Method {...row} />;
  return (
    <div
      id={id}
      class={`row ${row.kind}`}
      role="treeitem"
      aria-selected={selected}
      {...attributesOf(row)}
      onClick={(event) => act({ kind: onChevron(event) ? "toggle" : "select", key: row.key })}
      onDblClick={() => act({ kind: "open", key: row.key })}
    >
      {content}
      {/* The list is one stop for the Tab key, so these buttons are for the mouse. Run Tests and Debug Tests do the same. */}
      <IconButton
        icon="run"
        label="Run"
        focusable={false}
        onClick={start(act, run, { kind: "run", prefix: row.key })}
      />
      <IconButton
        icon="debug"
        label="Debug"
        focusable={false}
        onClick={start(act, run, { kind: "run", prefix: row.key, debug: true })}
      />
    </div>
  );
}

// A button selects its row too, so that the details show what ran.
function start(act: RowProps["act"], run: RowProps["run"], request: RunAction) {
  return () => {
    act({ kind: "select", key: request.prefix });
    run(request);
  };
}

// A click on a section's chevron opens or closes it. Anywhere else it only selects the row.
function onChevron({ target }: MouseEvent): boolean {
  return target instanceof Element && target.closest(".chevron") !== null;
}
