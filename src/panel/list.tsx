import { useEffect, useMemo, useState } from "preact/hooks";
import type { RunAction, TestsState } from "../shared/messages.js";
import { prefixesOf } from "../shared/keys.js";
import { type Action, move } from "./move.js";
import { RowView } from "./row.js";
import { rowsOf } from "./rows.js";
import { sectionsOf } from "./sections.js";

export interface ListProps {
  tests: TestsState;
  run: (request: RunAction) => void;
  open: (key: string) => void;
  collapsed: string[];
  saveCollapsed: (keys: string[]) => void;
  selected: string | undefined;
  select: (key: string | undefined) => void;
}

export function TestList({ tests, run, open, collapsed: saved, saveCollapsed, selected, select }: ListProps) {
  const [collapsed, setCollapsed] = useState(() => new Set(saved));
  const rows = useMemo(() => rowsOf(tests, collapsed), [tests, collapsed]);
  // Each section is an element of its own, so that its header only sticks while its tests are in view.
  const sections = useMemo(() => [...sectionsOf(rows).values()], [rows]);
  const selectedIndex = rows.findIndex((row) => row.key === selected);
  const selectedId = selectedIndex < 0 ? undefined : `row-${selectedIndex}`;

  useEffect(() => {
    if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  // A row selected from outside the list, such as a failure in a summary, can be in a closed section.
  const closed = closedSectionOf(collapsed, selected);
  useEffect(() => {
    if (closed) toggle(closed);
  }, [closed]);

  const toggle = (key: string) => {
    const next = collapsed.symmetricDifference(new Set([key]));
    setCollapsed(next);
    saveCollapsed([...next]);
  };
  const act = actor({ select, toggle, open });

  const onKeyDown = (event: KeyboardEvent) => {
    const action = move({ rows, selected, key: event.key });
    if (action) event.preventDefault();
    act(action);
  };

  return (
    <div
      class="list"
      role="tree"
      aria-label="Tests"
      tabIndex={0}
      aria-activedescendant={selectedId}
      onKeyDown={onKeyDown}
      onClick={clearOnBackground(select)}
    >
      {sections.map((section) => (
        <div key={section[0]?.row.key} role="none">
          {section.map(({ row, index }) => (
            <RowView
              key={row.key}
              row={row}
              id={`row-${index}`}
              selected={index === selectedIndex}
              act={act}
              run={run}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

interface Handlers {
  select: ListProps["select"];
  toggle: (key: string) => void;
  open: (key: string) => void;
}

// Each action selects its row first, and "clear" leaves none selected.
function actor({ select, toggle, open }: Handlers) {
  const actions = { select: () => undefined, toggle, open };
  return (action: Action | undefined) => {
    if (action?.kind === "clear") return select(undefined);
    if (!action) return;
    select(action.key);
    actions[action.kind](action.key);
  };
}

// A click below the rows clears the selection, to show the totals of all tests.
const clearOnBackground = (select: ListProps["select"]) => (event: MouseEvent) => {
  if (event.target === event.currentTarget) select(undefined);
};

// The closed section that holds the row, if any. A section itself is never in a closed section.
function closedSectionOf(collapsed: ReadonlySet<string>, selected: string | undefined): string | undefined {
  if (selected === undefined) return undefined;
  return prefixesOf(selected).find((key) => key !== selected && collapsed.has(key));
}
