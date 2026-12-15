const assert = require("node:assert/strict");
const { basename } = require("node:path");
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
  await opensSource(`${state.projects[0].path}|Shop.Orders.WebOrderTests|`);

  const { results, runProblems } = await runAll();
  const statuses = Object.entries(results).map(([key, { status }]) => [key.split("|").slice(1, 3).join("."), status]);
  assert.deepEqual(runProblems, []);
  assert.equal(statuses.length, 15);
  assert.equal(Object.fromEntries(statuses)["Shop.Pricing.PriceTests.Adds_prices"], "failed");
  assert.equal(Object.fromEntries(statuses)["Shop.Pricing.PriceTests.Price_is_positive"], "passed");
};

// Lines count from zero. An inherited test opens in its base class, and an edit above it moves it.
async function opensSource(classKey) {
  const casetree = vscode.extensions.getExtension("johanpearson.casetree").exports;
  const opened = async (key) => {
    await casetree.open(key);
    const editor = vscode.window.activeTextEditor;
    return `${basename(editor.document.fileName)}:${editor.selection.active.line}`;
  };
  assert.equal(await opened(classKey), "InheritedTests.cs:9");
  assert.equal(await opened(`${classKey}Accepts_one_item|`), "OrderRules.cs:9");

  const edit = new vscode.WorkspaceEdit();
  edit.insert(vscode.window.activeTextEditor.document.uri, new vscode.Position(0, 0), "\n\n");
  await vscode.workspace.applyEdit(edit);
  assert.equal(await opened(`${classKey}Accepts_one_item|`), "OrderRules.cs:11");
  await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
}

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
