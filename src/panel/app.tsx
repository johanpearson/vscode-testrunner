import type { PanelState } from "../shared/messages.js";
import { type ListProps, TestList } from "./list.js";
import { Message, type Send } from "./message.js";
import { noticeOf } from "./notice.js";
import { Problems } from "./problems.js";

interface AppProps extends Omit<ListProps, "projects"> {
  state: PanelState;
  send: Send;
}

export function App({ state, send, ...list }: AppProps) {
  const notice = noticeOf(state);
  const message = notice && <Message {...notice} send={send} />;
  if (state.kind !== "tests") return <>{message}</>;
  return (
    <>
      <div class={state.loading ? "progress loading" : "progress"} />
      <Problems problems={state.problems} />
      {message ?? <TestList projects={state.projects} {...list} />}
    </>
  );
}
