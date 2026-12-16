const assert = require("node:assert/strict");
const vscode = require("vscode");
const { openPanel, waitForRun } = require("./open.cjs");

// A passing test, because the debugger stops on a failing assertion.
exports.run = async () => {
  const state = await openPanel();
  const key = `${state.projects[0].path}|Shop.Pricing.PriceTests|Price_is_positive|`;
  const sessions = [];
  const started = vscode.debug.onDidStartDebugSession(({ name, type }) => sessions.push(`${type} ${name}`));

  await vscode.extensions
    .getExtension("johanpearson.casetree")
    .exports.run({ kind: "run", prefixes: [key], debug: true });
  // The C# extension can take minutes on its first start.
  const { results, runProblems } = await waitForRun(300_000);
  started.dispose();

  assert.deepEqual(runProblems, []);
  assert.deepEqual(sessions, ["coreclr Casetree: NUnit.Sample"]);
  assert.deepEqual(
    Object.entries(results).map(([name, result]) => [name, result.status]),
    [[key, "passed"]],
  );
};
