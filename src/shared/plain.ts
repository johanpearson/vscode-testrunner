import type { TestMethod } from "./messages.js";

// Methods without cases, for tests that only need their names.
export const plain = (...names: string[]): TestMethod[] => names.map((name) => ({ name, cases: [] }));
