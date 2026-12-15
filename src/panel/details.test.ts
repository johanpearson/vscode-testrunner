import { describe, expect, it } from "vitest";
import type { Details, Outcome } from "../shared/messages.js";
import { type DetailsSection, detailsSections } from "./details.js";

const all: Details = { info: "i", errors: "e", output: "o", stackTrace: "s", message: "m" };

describe("detailsSections", () => {
  it.each<{ name: string; status: Outcome; details: Details; sections: DetailsSection[] }>([
    {
      name: "every text of a failure in order",
      status: "failed",
      details: all,
      sections: [
        { name: "message", heading: "Message", text: "m" },
        { name: "stackTrace", heading: "Stack trace", text: "s" },
        { name: "output", heading: "Output", text: "o" },
        { name: "errors", heading: "Errors", text: "e" },
        { name: "info", heading: "Additional info", text: "i" },
      ],
    },
    {
      name: "the message of a skipped test as its reason",
      status: "skipped",
      details: { message: "slow" },
      sections: [{ name: "message", heading: "Reason", text: "slow" }],
    },
    {
      name: "no empty texts",
      status: "passed",
      details: { output: "", errors: "e" },
      sections: [{ name: "errors", heading: "Errors", text: "e" }],
    },
  ])("lists $name", ({ status, details, sections }) => {
    expect(detailsSections(status, details)).toEqual(sections);
  });
});
