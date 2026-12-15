import type { Arc } from "./ring.js";

// The counts are written as text next to the ring, so screen readers skip it.
export function Ring({ arcs }: { arcs: Arc[] }) {
  return (
    <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
      <circle class="track" cx="18" cy="18" r="15" />
      {arcs.map(({ outcome, length, offset }) => (
        <circle
          key={outcome}
          class={outcome}
          cx="18"
          cy="18"
          r="15"
          pathLength={100}
          stroke-dasharray={`${length * 100} ${100 - length * 100}`}
          stroke-dashoffset={-offset * 100}
        />
      ))}
    </svg>
  );
}
