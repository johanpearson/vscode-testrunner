import { locationKey, prefixesOf, projectKey } from "../shared/keys.js";
import type { Extent, Position, TestLocation } from "../shared/messages.js";

export type { Position };
export type SourceLocation = Pick<TestLocation, "file" | "line" | "character">;
// A class or method name, with the key of every test declared there, such as an inherited method in each class.
export interface Place extends Position {
  keys: string[];
}
// The shape of a change in VS Code's onDidChangeTextDocument. The range is in the text before the edit.
export interface Edit {
  range: { start: Position; end: Position };
  text: string;
}

// Where each class, method and data source is now, by key, moved along with edits since the helper read the file.
export class Locations {
  private readonly tests = new Map<string, SourceLocation>();
  private readonly sources = new Map<string, SourceLocation>();
  private readonly extents = new Map<string, Extent[]>();
  // The cases with a place of their own, inline in tests or written out in a data source in sources.
  private readonly cases = new Set<string>();

  replace(path: string, locations: TestLocation[]): void {
    for (const map of [this.tests, this.sources, this.extents, this.cases])
      for (const key of map.keys()) if (key.startsWith(projectKey({ path }))) map.delete(key);
    for (const location of locations) this.add(path, location);
  }

  private add(path: string, { file, line, character, dataSource, extents, ...test }: TestLocation): void {
    const key = locationKey(path, test);
    (dataSource ? this.sources : this.tests).set(key, { file: normalized(file), line, character });
    if (test.case) this.cases.add(key);
    if (extents)
      this.extents.set(
        key,
        extents.map((extent) => ({ ...extent, file: normalized(extent.file) })),
      );
  }

  // The classes and methods, which get links.
  places(file: string): Place[] {
    return this.grouped({ file, keys: this.extents.keys() });
  }

  // The classes, methods and cases, inline or written out in a data source, which show a status.
  marked(file: string): Place[] {
    return this.grouped({ file, keys: new Set([...this.tests.keys(), ...this.cases]) });
  }

  private grouped({ file, keys }: { file: string; keys: Iterable<string> }): Place[] {
    const located = [...keys].flatMap((key) => {
      const location = this.tests.get(key) ?? this.sources.get(key);
      return location?.file === normalized(file) ? [{ key, ...location }] : [];
    });
    return [...Map.groupBy(located, ({ line, character }) => `${line}:${character}`).values()].map((same) => ({
      ...positionOf(same[0] ?? { line: 0, character: 0 }),
      keys: same.map(({ key }) => key),
    }));
  }

  // The keys of the cases on the position's line, else of the innermost class or method whose declaration holds it.
  at(file: string, position: Position): string[] {
    const onLine = this.grouped({ file, keys: this.cases }).filter(({ line }) => line === position.line);
    if (onLine.length > 0) return onLine.flatMap(({ keys }) => keys);
    const holding = declarationsHolding(this.extents, normalized(file), position);
    const [innermost] = holding.toSorted((a, b) => compare(b.start, a.start));
    return holding.filter(({ start }) => innermost && compare(start, innermost.start) === 0).map(({ key }) => key);
  }

  // A case without a place of its own is found at its method, the nearest part that has one.
  get(key: string): SourceLocation | undefined {
    return nearest(this.tests, prefixesOf(key));
  }

  // Where a test is, and its line in a data source, whose edits can change it.
  files(key: string): string[] {
    const places = [this.get(key), this.cases.has(key) ? this.sources.get(key) : undefined];
    return places.flatMap((place) => (place ? [place.file] : []));
  }

  // The case, else its method, else its class.
  dataSource(key: string): SourceLocation | undefined {
    return nearest(this.sources, prefixesOf(key));
  }

  dataSourceKeys(): string[] {
    return [...this.sources.keys()];
  }

  edit(file: string, edits: readonly Edit[]): void {
    // Each range is in the text before all edits, so the last one in the file is applied first.
    const lastFirst = edits.toSorted((a, b) => compare(b.range.start, a.range.start));
    const edited = normalized(file);
    for (const map of [this.tests, this.sources])
      for (const [key, location] of map)
        if (location.file === edited) map.set(key, { file: edited, ...lastFirst.reduce(moved, location) });
    for (const [key, extents] of this.extents)
      this.extents.set(
        key,
        extents.map((extent) => movedExtent(extent, edited, lastFirst)),
      );
  }
}

function nearest(map: Map<string, SourceLocation>, prefixes: string[]): SourceLocation | undefined {
  const found = prefixes.findLast((prefix) => map.has(prefix));
  return found === undefined ? undefined : map.get(found);
}

function moved(position: Position, { range: { start, end }, text }: Edit): Position {
  if (compare(position, start) < 0) return position;
  if (compare(position, end) < 0) return start;
  const lines = text.split(/\r?\n/);
  const added = lines.length - 1;
  const line = position.line - (end.line - start.line) + added;
  if (position.line !== end.line) return { line, character: position.character };
  const lineStart = added === 0 ? start.character : 0;
  return { line, character: lineStart + (lines.at(-1)?.length ?? 0) + position.character - end.character };
}

const positionOf = ({ line, character }: Position): Position => ({ line, character });

function movedExtent(extent: Extent, edited: string, edits: readonly Edit[]): Extent {
  if (extent.file !== edited) return extent;
  return { file: edited, start: edits.reduce(moved, extent.start), end: edits.reduce(moved, extent.end) };
}

function declarationsHolding(extents: Map<string, Extent[]>, file: string, position: Position) {
  return [...extents].flatMap(([key, list]) =>
    list.filter((extent) => extent.file === file && holds(extent, position)).map(({ start }) => ({ key, start })),
  );
}

function holds({ start, end }: Extent, position: Position): boolean {
  return compare(start, position) <= 0 && compare(position, end) <= 0;
}

function compare(a: Position, b: Position): number {
  return a.line - b.line || a.character - b.character;
}

// VS Code writes a Windows drive letter in lower case, .NET as it was given.
export function normalized(file: string): string {
  return file.replace(/^[A-Z]:/, (drive) => drive.toLowerCase());
}
