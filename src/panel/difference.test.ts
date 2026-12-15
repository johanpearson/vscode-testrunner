import { describe, expect, it } from "vitest";
import { type DiffLine, differenceOf } from "./difference.js";

// Lines are written as in a unified diff: "- " expected, "+ " actual, "  " the same.
// Changed characters are in «», so "- a«b»c" is "a", then a changed "b", then "c".
const diff = (...lines: string[]): DiffLine[] =>
  lines.map((text) => {
    const marked = text.slice(2);
    if (text.startsWith("  ")) return { kind: "same", text: marked };
    const parts = marked
      .split(/(«[^»]*»)/)
      .filter(Boolean)
      .map((part) =>
        part.startsWith("«") ? { text: part.slice(1, -1), changed: true } : { text: part, changed: false },
      );
    return { kind: text.startsWith("-") ? "expected" : "actual", parts };
  });

const long = "a".repeat(2000);

const differences = [
  {
    name: "NUnit numbers",
    message: "  Assert.That(3, Is.EqualTo(2))\n  Expected: 2\n  But was:  3\n",
    lines: diff("- «2»", "+ «3»"),
  },
  {
    name: "xUnit numbers",
    message: "Assert.Equal() Failure: Values differ\r\nExpected: 2\r\nActual:   3",
    lines: diff("- «2»", "+ «3»"),
  },
  {
    name: "NUnit strings with a marker line",
    message:
      '  Assert.That(text, Is.EqualTo("hello"))\n  String lengths are both 5. Strings differ at index 3.\n  Expected: "hello"\n  But was:  "helxo"\n  --------------^\n',
    lines: diff('- "hel«l»o"', '+ "hel«x»o"'),
  },
  {
    name: "xUnit strings with escaped newlines",
    message:
      'Assert.Equal() Failure: Strings differ\r\n                  ↓ (pos 6)\r\nExpected: "one\\ntwo\\nthree"\r\nActual:   "one\\ntw0\\nthree"\r\n                  ↑ (pos 6)',
    lines: diff('  "one', "- tw«o»", "+ tw«0»", '  three"'),
  },
  {
    name: "Windows newlines, tabs and an added line",
    message: 'Expected: "a\\tb\\r\\nc"\nActual:   "a\\tb\\r\\nc\\r\\nd"',
    lines: diff('  "a\tb', '- c«"»', "+ c", '+ «d"»'),
  },
  {
    name: "xUnit strings shortened at the start",
    message: 'Expected: ···"a\\nb"\r\nActual:   ···"a\\nc"',
    lines: diff('  ···"a', '- «b»"', '+ «c»"'),
  },
  {
    name: "unquoted values, which are not unescaped",
    message: "Expected: [a\\nb]\nActual:   [a\\nc]",
    lines: diff("- [a\\n«b»]", "+ [a\\n«c»]"),
  },
  {
    name: "values too long to compare by character",
    message: `Expected: x${long}\nActual:   y${long}`,
    lines: diff(`- x${long}`, `+ y${long}`),
  },
  {
    name: "escaped backslashes, as in Windows paths",
    message: 'Expected: "C:\\\\temp\\\\new"\nActual:   "C:\\\\temp\\\\old"',
    lines: diff('- "C:\\temp\\«new»"', '+ "C:\\temp\\«old»"'),
  },
  {
    name: "a custom message line that starts like a value",
    message: "Expected: x is 3\nAssert.True() Failure\nExpected: True\nActual:   False",
    lines: diff("- «Tru»e", "+ «Fals»e"),
  },
];

const noDifference = [
  { name: "no values", message: "Something went wrong" },
  { name: "only the expected value", message: "Expected: 2" },
  { name: "only the actual value", message: "Actual: 3" },
  { name: "values that are not next to each other", message: "Expected: 2\nsomething else\nActual: 3" },
  { name: "equal values", message: "  Expected: 1.0\n  But was:  1.0" },
  { name: "an empty value", message: "Expected:\nActual: 3" },
];

describe("differenceOf", () => {
  it.each(differences)("$name", ({ message, lines }) => {
    expect(differenceOf(message)).toEqual(lines);
  });

  it.each(noDifference)("is undefined with $name", ({ message }) => {
    expect(differenceOf(message)).toBeUndefined();
  });
});
