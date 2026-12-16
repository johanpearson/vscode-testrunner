import type { Status } from "./rows.js";

// Each status has its own shape, so that it can be read without color.
export type IconName = keyof typeof paths;

const paths = {
  notRun: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2",
  queued: "M8 2a6 6 0 1 0 0 12A6 6 0 1 0 8 2M8 5v3l2 1.5",
  running: "M8 2a6 6 0 1 0 6 6",
  passed: "M3 8.5l3.5 3.5L13 4.5",
  failed: "M4 4l8 8M12 4l-8 8",
  skipped: "M4 3l5 5-5 5M12 3v10",
  chevron: "M6 4l4 4-4 4",
  run: "M5 3l8 5-8 5z",
  debug: "M3 3l7 5-7 5zM13 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3",
  runAll: "M2 3l6 5-6 5zM8 3l6 5-6 5z",
  rerunFailed: "M13 5A6 6 0 1 0 14 9M13 2v3h-3M6 7l4 4M10 7l-4 4",
  repeat: "M13 5A6 6 0 1 0 14 9M13 2v3h-3",
  stop: "M4 4h8v8H4z",
} satisfies Record<Status, string> & Record<string, string>;

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg class={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
