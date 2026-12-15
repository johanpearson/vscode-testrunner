import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AttachEvent, HelperEvent } from "../shared/messages.js";
import { type Helper, startHelper } from "./helper.js";

// Runs a small Node script in place of the C# helper and resolves when it stops.
function run(script: string, use: (helper: Helper) => void = () => undefined) {
  const events: HelperEvent[] = [];
  const logs: string[] = [];
  const attached: AttachEvent[] = [];
  return new Promise<{ events: HelperEvent[]; logs: string[]; attached: AttachEvent[]; stopped: string }>((resolve) => {
    const helper = startHelper({
      command: [process.execPath, "-e", script],
      onEvent: (event) => events.push(event),
      log: { appendLine: (line) => logs.push(line) },
      debugger: { attach: (event) => attached.push(event) },
      onStopped: (stopped) => resolve({ events, logs, attached, stopped }),
    });
    use(helper);
  });
}

const missingSdk = "Casetree needs the .NET 10 SDK or later. Install it from https://dot.net and restart VS Code.";

describe("startHelper", () => {
  it("joins events that arrive in pieces and splits events that arrive together", async () => {
    const script = `
      process.stdout.write('{"kind":"loa');
      setTimeout(() => process.stdout.write('ded"}\\n{"kind":"problem","message":"å"}\\r\\n'), 50);`;
    const { events } = await run(script);
    expect(events).toEqual([{ kind: "loaded" }, { kind: "problem", message: "å" }]);
  });

  it("sends commands as lines", async () => {
    const script = `
      process.stdin.once("data", (data) => {
        console.log(JSON.stringify({ kind: "problem", message: String(data) }));
        process.stdin.destroy();
      });`;
    const { events } = await run(script, (helper) => helper.send({ kind: "open", folder: "/shop" }));
    expect(events).toEqual([{ kind: "problem", message: '{"kind":"open","folder":"/shop"}\n' }]);
  });

  it("gives the debugger the test processes to attach to", async () => {
    const attach = { kind: "attach", processId: 12, projectName: "A" };
    const { events, attached } = await run(`console.log('${JSON.stringify(attach)}\\n{"kind":"loaded"}')`);
    expect({ events, attached }).toEqual({ events: [{ kind: "loaded" }], attached: [attach] });
  });

  it("passes on each line the helper logs", async () => {
    const { logs } = await run("console.error('Building 2 projects\\n  Shop -> shop.dll')");
    expect(logs).toEqual(["Building 2 projects", "  Shop -> shop.dll"]);
  });

  it.each([
    ["process.exit(3)", "The Casetree helper stopped (exit code 3)."],
    ["console.error('first\\nlast\\n'); process.exit(3)", "The Casetree helper stopped (exit code 3). last"],
    ["process.exit(150)", missingSdk],
  ])("explains why %s stopped", async (script, expected) => {
    expect((await run(script)).stopped).toBe(expected);
  });

  it("explains that the .NET SDK is missing when the command does not exist", async () => {
    const stopped = await new Promise((resolve) => {
      startHelper({ command: ["casetree-no-such-command"], onEvent: () => undefined, onStopped: resolve });
    });
    expect(stopped).toBe(missingSdk);
  });

  it("stays silent when the extension stops it", async () => {
    const result = run("process.stdin.resume()", (helper) => {
      helper.dispose();
      helper.send({ kind: "open", folder: "/shop" });
    });
    const silence = new Promise((resolve) => setTimeout(() => resolve("silent"), 500));
    expect(await Promise.race([result, silence])).toBe("silent");
  });

  it("lets the helper end its test processes when the extension stops it", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "casetree-")), "ended.txt");
    const script = `process.stdin.resume().on("end", () => require("fs").writeFileSync(${JSON.stringify(file)}, ""));`;
    void run(script, (helper) => helper.dispose());
    await expect.poll(() => existsSync(file), { timeout: 4000 }).toBe(true);
  });
});
