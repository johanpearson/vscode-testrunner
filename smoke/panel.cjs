const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const vscode = require("vscode");

exports.run = async () => {
  await vscode.commands.executeCommand("casetree.panel.focus");
  const casetree = await vscode.extensions.getExtension("johanpearson.casetree").activate();

  const deadline = Date.now() + 90_000;
  while (!(casetree.panelShown() && finished(casetree.state()))) {
    assert(Date.now() < deadline, `The panel did not finish loading: ${JSON.stringify(casetree.state())}`);
    await wait(200);
  }

  const state = casetree.state();
  assert.equal(state.kind, "tests", JSON.stringify(state));
  assert.deepEqual(state.problems, []);
  assert.deepEqual(
    state.projects.map((project) => [project.name, project.classes.length]),
    [["NUnit.Sample", 4]],
  );
};

function finished(state) {
  return state.kind !== "tests" || !state.loading;
}
