import type { RunAction } from "../shared/messages.js";
import { attributesOf } from "./attributes.js";
import { IconButton } from "./icon-button.js";
import { Method } from "./method.js";
import { type Click, clicked } from "./click.js";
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
  const handle = (type: Click["type"]) => (event: MouseEvent) =>
    act(clicked({ type, onChevron: onChevron(event), key: row.key }));
  return (
    <div
      id={id}
      class={`row ${row.kind}`}
      role="treeitem"
      aria-selected={selected}
      {...attributesOf(row)}
      onClick={handle("click")}
      onDblClick={handle("dblclick")}
      onContextMenu={handle("contextmenu")}
    >
      {content}
      {/* The list is one stop for the Tab key, so these buttons are for the mouse. Run Tests and Debug Tests do the same. */}
      <IconButton icon="run" label="Run" focusable={false} onClick={start(act, run, row.key)} />
      <IconButton icon="debug" label="Debug" focusable={false} onClick={start(act, run, row.key, { debug: true })} />
    </div>
  );
}

// A button selects its row too, so that the details show what ran.
function start(act: RowProps["act"], run: RowProps["run"], key: string, debug?: { debug: true }) {
  return () => {
    act({ kind: "select", key });
    run({ kind: "run", prefixes: [key], ...debug });
  };
}

// A click on a section's chevron opens or closes it. Anywhere else it only selects the row.
function onChevron({ target }: MouseEvent): boolean {
  return target instanceof Element && target.closest(".chevron") !== null;
}
