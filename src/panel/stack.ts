export interface Frame {
  text: string;
  source?: { file: string; line: number }; // the line counts from zero
}

// .NET writes "at Method() in <file>:line <n>". A method name has no " in ", a folder can.
// NUnit puts "1) " before the first frame of each failure in a test with several.
const withSource = /^\s*(?:\d+\)\s*)?at .+? in (?<file>.+):line (?<line>\d+)\s*$/;

export function framesOf(stackTrace: string): Frame[] {
  return stackTrace
    .split(/\r?\n/)
    .filter((text) => text !== "")
    .map((text) => {
      const { file, line } = withSource.exec(text)?.groups ?? {};
      return file && line ? { text, source: { file, line: Number(line) - 1 } } : { text };
    });
}
