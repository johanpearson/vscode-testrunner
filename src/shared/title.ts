import type { TestClass } from "./messages.js";

// "Outer+Inner" is shown as "Outer.Inner".
export const classTitle = ({ name }: TestClass): string => name.replaceAll("+", ".");
