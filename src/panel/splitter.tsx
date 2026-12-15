import type { TargetedKeyboardEvent, TargetedPointerEvent } from "preact";
import { dragResize, keyResize, limits } from "./resize.js";

export type Side = "below" | "beside"; // where the details are, next to the tree

interface SplitterProps {
  side: Side;
  size: number;
  resize: (size: number) => void;
}

interface Axis {
  orientation: "horizontal" | "vertical";
  start: (box: DOMRect) => number;
  length: (box: DOMRect) => number;
  at: (event: PointerEvent) => number;
}

const axes: Record<Side, Axis> = {
  below: { orientation: "horizontal", start: (box) => box.top, length: (box) => box.height, at: (e) => e.clientY },
  beside: { orientation: "vertical", start: (box) => box.left, length: (box) => box.width, at: (e) => e.clientX },
};

// preventDefault keeps a drag from selecting the text it passes over.
const startDrag = (event: TargetedPointerEvent<HTMLDivElement>) => {
  event.preventDefault();
  event.currentTarget.setPointerCapture(event.pointerId);
};

const boxOf = (element: HTMLElement): DOMRect =>
  element.parentElement?.getBoundingClientRect() ?? new DOMRect(0, 0, 1, 1);

export function Splitter({ side, size, resize }: SplitterProps) {
  const axis = axes[side];
  const onPointerMove = (event: TargetedPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = boxOf(event.currentTarget);
    resize(dragResize({ offset: axis.at(event) - axis.start(box), total: axis.length(box) }));
  };
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>) => {
    const next = keyResize({ size, key: event.key, total: axis.length(boxOf(event.currentTarget)) });
    if (next === undefined) return;
    event.preventDefault();
    resize(next);
  };
  return (
    <div
      class="splitter"
      role="separator"
      aria-label="Resize the test details"
      aria-orientation={axis.orientation}
      // The value is where the separator is, so Home, the minimum, puts it at the start.
      aria-valuemin={Math.round((1 - limits.largest) * 100)}
      aria-valuemax={Math.round((1 - limits.smallest) * 100)}
      aria-valuenow={Math.round((1 - size) * 100)}
      tabIndex={0}
      onPointerDown={startDrag}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    />
  );
}
