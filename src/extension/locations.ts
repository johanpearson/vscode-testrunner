import { locationKey, projectKey } from "../shared/keys.js";
import type { TestLocation } from "../shared/messages.js";

export type SourceLocation = Pick<TestLocation, "file" | "line" | "character">;
export interface Position {
  line: number;
  character: number;
}
// The shape of a change in VS Code's onDidChangeTextDocument. The range is in the text before the edit.
export interface Edit {
  range: { start: Position; end: Position };
  text: string;
}

// Where each class and method is declared, by key. Edits move these until the helper reads the file again.
export class Locations {
  private readonly byKey = new Map<string, SourceLocation>();

  replace(path: string, locations: TestLocation[]): void {
    for (const key of this.byKey.keys()) if (key.startsWith(projectKey({ path }))) this.byKey.delete(key);
    for (const { file, line, character, ...test } of locations)
      this.byKey.set(locationKey(path, test), { file: sameFile(file), line, character });
  }

  get(key: string): SourceLocation | undefined {
    return this.byKey.get(key);
  }

  edit(file: string, edits: readonly Edit[]): void {
    // Each range is in the text before all edits, so the last one in the file is applied first.
    const lastFirst = edits.toSorted((a, b) => compare(b.range.start, a.range.start));
    const edited = sameFile(file);
    for (const [key, location] of this.byKey) {
      if (location.file !== edited) continue;
      this.byKey.set(key, { file: location.file, ...lastFirst.reduce(moved, location) });
    }
  }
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

function compare(a: Position, b: Position): number {
  return a.line - b.line || a.character - b.character;
}

// VS Code writes a Windows drive letter in lower case, .NET as it was given.
function sameFile(file: string): string {
  return file.replace(/^[A-Z]:/, (drive) => drive.toLowerCase());
}
