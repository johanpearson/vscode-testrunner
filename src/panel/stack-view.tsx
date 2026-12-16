import { framesOf } from "../shared/stack.js";

export function Stack({ trace, openFile }: { trace: string; openFile: (file: string, line: number) => void }) {
  return framesOf(trace).map(({ text, source }, index) =>
    source ? (
      <button key={index} class="link frame" onClick={() => openFile(source.file, source.line)}>
        {text}
      </button>
    ) : (
      <span key={index} class="frame">
        {text}
      </span>
    ),
  );
}
