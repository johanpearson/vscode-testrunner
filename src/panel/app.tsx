import { useEffect, useState } from "preact/hooks";
import type { DetailsMessage, PanelState, TestsState } from "../shared/messages.js";
import { DetailsArea } from "./details-area.js";
import { TestList } from "./list.js";
import { Message, type Send } from "./message.js";
import { noticeOf } from "./notice.js";
import { Problems } from "./problems.js";
import type { Saved } from "./saved.js";
import { type Side, Splitter } from "./splitter.js";
import { Toolbar } from "./toolbar.js";

interface AppProps {
  state: PanelState;
  details: DetailsMessage | undefined;
  reveal: { key: string } | undefined;
  send: Send;
  saved: Saved;
  save: (saved: Saved) => void;
}

export function App({ state, details, reveal, send, saved, save }: AppProps) {
  const [selected, select] = useState(saved.selected);
  useEffect(() => {
    if (reveal) select(reveal.key);
  }, [reveal]);
  const [layout, setLayout] = useState(saved);
  useEffect(() => save({ ...layout, ...(selected !== undefined && { selected }) }), [layout, selected]);
  const beside = useBeside();
  const side: Side = beside ? "beside" : "below";
  useEffect(() => {
    if (selected !== undefined) send({ kind: "details", key: selected });
  }, [selected]);
  const notice = noticeOf(state);
  const message = notice && <Message {...notice} send={send} />;
  if (state.kind !== "tests") return <>{message}</>;
  return (
    <>
      <div class={progressClass(state)} />
      {!message && <Toolbar state={state} send={send} />}
      <Problems problems={state.problems} where="while reading the projects" />
      <Problems
        problems={state.runProblems}
        where="in the last run"
        open
        showOutput={() => send({ kind: "showOutput" })}
      />
      {message ?? (
        <div class="split" style={{ "--details": `${layout[side] * 100}%` }}>
          <TestList
            tests={state}
            run={send}
            open={(key) => send({ kind: "open", key })}
            selected={selected}
            select={select}
            collapsed={layout.collapsed}
            saveCollapsed={(collapsed) => setLayout((old) => ({ ...old, collapsed }))}
          />
          <Splitter side={side} size={layout[side]} resize={(size) => setLayout((old) => ({ ...old, [side]: size }))} />
          <DetailsArea
            tests={state}
            selected={selected}
            details={details}
            select={select}
            openFile={(file, line) => send({ kind: "openFile", file, line })}
          />
        </div>
      )}
    </>
  );
}

// From this width the details move beside the tree. The CSS uses the same width.
const wide = "(min-width: 600px)";

function useBeside(): boolean {
  const [beside, setBeside] = useState(() => matchMedia(wide).matches);
  useEffect(() => {
    const query = matchMedia(wide);
    const change = () => setBeside(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return beside;
}

function progressClass({ loading, run }: TestsState): string {
  if (run?.failed) return "progress loading failed";
  return loading || run ? "progress loading" : "progress";
}
