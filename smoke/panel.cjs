const assert = require("node:assert/strict");
const { basename } = require("node:path");
const vscode = require("vscode");
const { openPanel, waitForRun } = require("./open.cjs");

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
  const prices = `${state.projects[0].path}|Shop.Pricing.PriceTests|`;
  assert.deepEqual(runProblems, []);
  // One result for each case and each plain test.
  assert.equal(Object.keys(results).length, 35);
  assert.equal(results[`${prices}Adds_prices||Adds_prices(2,2,5)|`]?.status, "failed");
  assert.equal(results[`${prices}Price_is_positive|`]?.status, "passed");
  await opensCases(prices);
  await runsFromTheEditor(state.projects[0].path);
};

// Lines count from zero. The links of an inherited test run it in every class. The cursor runs the method it is in.
async function runsFromTheEditor(path) {
  const [rules] = await vscode.workspace.findFiles("**/OrderRules.cs");
  const lenses = await vscode.commands.executeCommand("vscode.executeCodeLensProvider", rules);
  const inherited = ["StoreOrderTests", "WebOrderTests"].map((name) => `${path}|Shop.Orders.${name}|Accepts_one_item|`);
  assert.deepEqual(
    lenses.filter(({ range }) => range.start.line === 9).map(({ command }) => [command.title, ...command.arguments]),
    [
      ["Run", { kind: "run", prefixes: inherited }],
      ["Debug", { kind: "run", prefixes: inherited, debug: true }],
    ],
  );

  const [prices] = await vscode.workspace.findFiles("**/PriceTests.cs");
  await vscode.window.showTextDocument(prices, { selection: new vscode.Range(70, 8, 70, 8) });
  await vscode.commands.executeCommand("casetree.runTestAtCursor");
  const casetree = vscode.extensions.getExtension("johanpearson.casetree").exports;
  assert.deepEqual(casetree.state().pending, { [`${path}|Shop.Pricing.PriceTests|Price_is_positive|`]: "queued" });
  await waitForRun(90_000);
}

// An inline case opens its attribute. A case from a data source, known after the run, opens its method.
async function opensCases(prices) {
  assert.equal(await opened(`${prices}Adds_prices||Adds_prices(2,2,5)|`), "PriceTests.cs:26");
  assert.equal(await opened(`${prices}Discount_is_applied||No discount#2|`), "PriceTests.cs:50");
}

async function opened(key) {
  await vscode.extensions.getExtension("johanpearson.casetree").exports.open(key);
  const editor = vscode.window.activeTextEditor;
  return `${basename(editor.document.fileName)}:${editor.selection.active.line}`;
}

// Lines count from zero. An inherited test opens in its base class, and an edit above it moves it.
async function opensSource(classKey) {
  assert.equal(await opened(classKey), "InheritedTests.cs:9");
  assert.equal(await opened(`${classKey}Accepts_one_item|`), "OrderRules.cs:9");

  const edit = new vscode.WorkspaceEdit();
  edit.insert(vscode.window.activeTextEditor.document.uri, new vscode.Position(0, 0), "\n\n");
  await vscode.workspace.applyEdit(edit);
  assert.equal(await opened(`${classKey}Accepts_one_item|`), "OrderRules.cs:11");
  await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
}

async function runAll() {
  await vscode.commands.executeCommand("casetree.runAll");
  return waitForRun(90_000);
}
