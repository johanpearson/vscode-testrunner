import type { PanelState, TestsState } from "../shared/messages.js";
import { type ListProps, TestList } from "./list.js";
import { Message, type Send } from "./message.js";
import { noticeOf } from "./notice.js";
import { Problems } from "./problems.js";
import { Toolbar } from "./toolbar.js";

interface AppProps extends Omit<ListProps, "tests" | "run" | "open"> {
  state: PanelState;
  send: Send;
}

export function App({ state, send, ...list }: AppProps) {
  const notice = noticeOf(state);
  const message = notice && <Message {...notice} send={send} />;
  if (state.kind !== "tests") return <>{message}</>;
  return (
    <>
      <div class={progressClass(state)} />
      {!message && <Toolbar state={state} send={send} />}
      <Problems problems={state.problems} where="while reading the projects" />
      <Problems problems={state.runProblems} where="in the last run" open />
      {message ?? (
        <TestList
          tests={state}
          run={(prefix) => send({ kind: "run", prefix })}
          open={(key) => send({ kind: "open", key })}
          {...list}
        />
      )}
    </>
  );
}

function progressClass({ loading, run }: TestsState): string {
  if (run?.failed) return "progress loading failed";
  return loading || run ? "progress loading" : "progress";
}
