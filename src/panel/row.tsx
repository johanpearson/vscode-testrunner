import type { Action } from "./move.js";
import type { Row } from "./rows.js";

interface RowProps {
  row: Row;
  id: string;
  selected: boolean;
  act: (action: Action) => void;
}

export function RowView({ row, id, selected, act }: RowProps) {
  const section = row.kind === "section";
  return (
    <div
      id={id}
      class={`row ${row.kind}`}
      role="treeitem"
      aria-level={section ? 1 : 2}
      aria-expanded={section ? row.open : undefined}
      aria-selected={selected}
      aria-label={section ? `${row.title}, ${row.location}, ${tests(row.count)}` : `${row.name}, not run`}
      onClick={() => act({ kind: section ? "toggle" : "select", key: row.key })}
    >
      {section ? (
        <>
          <svg class="chevron" viewBox="0 0 16 16">
            <path d="M6 4l4 4-4 4" />
          </svg>
          <span class="name">{row.title}</span>
          <span class="count">{row.count}</span>
          <span class="location">{row.location}</span>
        </>
      ) : (
        <>
          <svg class="status" viewBox="0 0 16 16">
            <circle cx="8" cy="8" r="6" />
          </svg>
          <span class="name" title={row.name}>
            {row.name}
          </span>
        </>
      )}
    </div>
  );
}

function tests(count: number): string {
  return count === 1 ? "1 test" : `${count} tests`;
}
