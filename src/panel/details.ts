import type { Details, Outcome } from "../shared/messages.js";

export interface DetailsSection {
  name: keyof Details;
  heading: string;
  text: string;
}

const headings: [keyof Details, string][] = [
  ["message", "Message"],
  ["stackTrace", "Stack trace"],
  ["output", "Output"],
  ["errors", "Errors"],
  ["info", "Additional info"],
];

export function detailsSections(status: Outcome, details: Details): DetailsSection[] {
  return headings.flatMap(([name, heading]) => {
    const text = details[name];
    if (!text) return [];
    return [{ name, heading: name === "message" && status === "skipped" ? "Reason" : heading, text }];
  });
}
