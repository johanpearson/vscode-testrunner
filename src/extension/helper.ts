import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import type { AttachEvent, HelperCommand, SessionEvent } from "../shared/messages.js";
import { parseHelperEvent } from "./events.js";

export interface Helper {
  send(command: HelperCommand): void;
  dispose(): void;
}

interface HelperOptions {
  command: [string, ...string[]];
  onEvent: (event: SessionEvent) => void;
  log?: { appendLine(line: string): void }; // gets each line the helper writes to standard error
  debugger?: { attach(event: AttachEvent): void };
  onStopped: (message: string) => void;
}

const missingSdk = "Casetree needs the .NET 10 SDK or later. Install it from https://dot.net and restart VS Code.";

// The dotnet command exits with one of these when the .NET version the helper needs is not installed.
const missingRuntimeCodes = [150, 0x80008096];

export function startHelper({
  command: [file, ...args],
  onEvent,
  log,
  debugger: debug,
  onStopped,
}: HelperOptions): Helper {
  const child = spawn(file, args, { windowsHide: true });
  let disposed = false;
  let lastError = "";

  const stopped = (message: string) => {
    if (!disposed) onStopped(message);
    disposed = true;
  };

  createInterface(child.stdout).on("line", (line) => {
    const event = parseHelperEvent(line);
    if (disposed) return;
    if (event.kind === "attach") debug?.attach(event);
    else onEvent(event);
  });
  createInterface(child.stderr).on("line", (line) => {
    lastError = line || lastError;
    log?.appendLine(line);
  });
  // Writing to a helper that just stopped fails. The close event already reports that.
  child.stdin.on("error", () => undefined);
  child.on("error", () => stopped(missingSdk));
  child.on("close", (code) => stopped(explain(code, lastError)));

  return {
    send: (command) => {
      if (!disposed) child.stdin.write(`${JSON.stringify(command)}\n`);
    },
    dispose: () => {
      disposed = true;
      // The end of its input makes the helper stop the build and the tests it started, and then itself.
      child.stdin.end();
      setTimeout(() => child.kill(), 5000).unref();
    },
  };
}

function explain(code: number | null, lastError: string): string {
  if (code !== null && missingRuntimeCodes.includes(code)) return missingSdk;
  return `The Casetree helper stopped (exit code ${code}). ${lastError}`.trim();
}
