const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const vscode = require("vscode");
const { openPanel } = require("./open.cjs");

exports.run = async () => {
  const state = await openPanel();
  assert.equal(state.kind, "tests", JSON.stringify(state));
  assert.deepEqual(state.problems, []);
  assert.deepEqual(
    state.projects.map((project) => [project.name, project.classes.length]),
    [["NUnit.Sample", 4]],
  );

  const { results, runProblems } = await runAll();
  const statuses = Object.entries(results).map(([key, { status }]) => [key.split("|").slice(1, 3).join("."), status]);
  assert.deepEqual(runProblems, []);
  assert.equal(statuses.length, 15);
  assert.equal(Object.fromEntries(statuses)["Shop.Pricing.PriceTests.Adds_prices"], "failed");
  assert.equal(Object.fromEntries(statuses)["Shop.Pricing.PriceTests.Price_is_positive"], "passed");
};

async function runAll() {
  const casetree = vscode.extensions.getExtension("johanpearson.casetree").exports;
  await vscode.commands.executeCommand("casetree.runAll");
  const deadline = Date.now() + 90_000;
  while (casetree.state().run) {
    assert(Date.now() < deadline, `The run did not finish: ${JSON.stringify(casetree.state())}`);
    await wait(200);
  }
  return casetree.state();
}
