import type { Row } from "./rows.js";

export function sectionsOf(rows: Row[]) {
  const indexed = rows.map((row, index) => ({ row, index }));
  return Map.groupBy(indexed, ({ row }) => (row.kind === "section" ? row.key : row.section));
}
