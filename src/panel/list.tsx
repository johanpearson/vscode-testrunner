import { useEffect, useMemo, useState } from "preact/hooks";
import type { TestProject } from "../shared/messages.js";
import { type Action, move } from "./move.js";
import { RowView } from "./row.js";
import { rowsOf } from "./rows.js";

interface ListProps {
  projects: TestProject[];
  collapsed: string[];
  saveCollapsed: (keys: string[]) => void;
}

export function TestList({ projects, collapsed: saved, saveCollapsed }: ListProps) {
  const [collapsed, setCollapsed] = useState(() => new Set(saved));
  const [selected, setSelected] = useState<string>();
  const rows = useMemo(() => rowsOf(projects, collapsed), [projects, collapsed]);
  const selectedIndex = rows.findIndex((row) => row.key === selected);
  const selectedId = selectedIndex < 0 ? undefined : `row-${selectedIndex}`;

  useEffect(() => {
    if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const act = (action: Action | undefined) => {
    if (!action) return;
    if ("select" in action) return setSelected(action.select);
    const next = collapsed.symmetricDifference(new Set([action.toggle]));
    setSelected(action.toggle);
    setCollapsed(next);
    saveCollapsed([...next]);
  };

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
    >
      {rows.map((row, index) => (
        <RowView
          key={row.key}
          row={row}
          id={`row-${index}`}
          selected={index === selectedIndex}
          onClick={() => act(row.kind === "section" ? { toggle: row.key } : { select: row.key })}
        />
      ))}
    </div>
  );
}
