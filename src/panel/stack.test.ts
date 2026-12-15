import { describe, expect, it } from "vitest";
import { type Frame, framesOf } from "./stack.js";

const windows = String.raw`   at Shop.OrderTests.Adds() in C:\src\Shop Tests\OrderTests.cs:line 12`;
const linux = "   at Shop.OrderTests.Adds() in /home/me/src/OrderTests.cs:line 7";
const inName = String.raw`   at Shop.Tests.Works() in C:\a in b\Tests.cs:line 3`;
const numbered = "2)    at Shop.Tests.Works() in /src/Tests.cs:line 9";
const plain = "   at System.Linq.Enumerable.First[T](IEnumerable`1 source)";
const marker = "--- End of stack trace from previous location ---";

describe("framesOf", () => {
  it.each<{ name: string; trace: string; frames: Frame[] }>([
    {
      name: "a Windows path",
      trace: windows,
      frames: [{ text: windows, source: { file: String.raw`C:\src\Shop Tests\OrderTests.cs`, line: 11 } }],
    },
    {
      name: "a Unix path",
      trace: linux,
      frames: [{ text: linux, source: { file: "/home/me/src/OrderTests.cs", line: 6 } }],
    },
    {
      name: "a folder with ' in '",
      trace: inName,
      frames: [{ text: inName, source: { file: String.raw`C:\a in b\Tests.cs`, line: 2 } }],
    },
    {
      name: "an NUnit numbered failure",
      trace: numbered,
      frames: [{ text: numbered, source: { file: "/src/Tests.cs", line: 8 } }],
    },
    { name: "a frame without a file", trace: plain, frames: [{ text: plain }] },
    { name: "a line that is no frame", trace: marker, frames: [{ text: marker }] },
    {
      name: "several lines with Windows line ends",
      trace: `${plain}\r\n${linux}\r\n`,
      frames: [{ text: plain }, { text: linux, source: { file: "/home/me/src/OrderTests.cs", line: 6 } }],
    },
  ])("reads $name", ({ trace, frames }) => {
    expect(framesOf(trace)).toEqual(frames);
  });
});
