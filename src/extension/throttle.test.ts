import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { throttle } from "./throttle.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("runs at once, and then once for all calls in each interval", () => {
  let runs = 0;
  const run = throttle(() => runs++, 100);
  const counts = [0, 0, 60, 50, 200].map((wait) => {
    vi.advanceTimersByTime(wait);
    run();
    return runs;
  });
  expect(counts).toEqual([1, 1, 1, 2, 4]);
  vi.advanceTimersByTime(1000);
  expect(runs).toBe(4);
});
