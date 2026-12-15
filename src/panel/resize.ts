const step = 10; // px per arrow key press

interface SeparatorKey {
  size: number; // the details' share of the panel
  key: string;
  total: number; // the panel's size in px
}

interface SeparatorDrag {
  offset: number; // px from the panel's start
  total: number;
}

// Up or left moves the separator toward the tree, so the details grow.
const directions = new Map([
  ["ArrowUp", 1],
  ["ArrowLeft", 1],
  ["ArrowDown", -1],
  ["ArrowRight", -1],
]);
const ends = new Map([
  ["Home", 1],
  ["End", 0],
]);

export const limits = { smallest: 0.2, largest: 0.8 };

export const clampSize = (size: number): number => Math.min(Math.max(size, limits.smallest), limits.largest);

// The details' new share after a key press on the separator, undefined for other keys.
export function keyResize({ size, key, total }: SeparatorKey): number | undefined {
  const direction = directions.get(key);
  const next = direction === undefined ? ends.get(key) : size + (direction * step) / total;
  return next === undefined ? undefined : clampSize(next);
}

export const dragResize = ({ offset, total }: SeparatorDrag): number => clampSize(1 - offset / total);
