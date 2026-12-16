const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const vscode = require("vscode");
const { openPanel } = require("./open.cjs");

// A passing test, because the debugger stops on a failing assertion.
exports.run = async () => {
  const state = await openPanel();
  const key = `${state.projects[0].path}|Shop.Pricing.PriceTests|Price_is_positive|`;
  const sessions = [];
  const started = vscode.debug.onDidStartDebugSession(({ name, type }) => sessions.push(`${type} ${name}`));

  const casetree = vscode.extensions.getExtension("johanpearson.casetree").exports;
  await casetree.run({ kind: "run", prefix: key, debug: true });
  // The C# extension downloads its debugger on first start.
  const deadline = Date.now() + 300_000;
  while (casetree.state().run) {
    assert(Date.now() < deadline, `The debug run did not finish: ${JSON.stringify(casetree.state())}`);
    await wait(200);
  }
  started.dispose();

  const { results, runProblems } = casetree.state();
  assert.deepEqual(runProblems, []);
  assert.deepEqual(sessions, ["coreclr Casetree: NUnit.Sample"]);
  assert.deepEqual(
    Object.entries(results).map(([name, result]) => [name, result.status]),
    [[key, "passed"]],
  );
};
