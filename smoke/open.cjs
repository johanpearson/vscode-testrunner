const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const vscode = require("vscode");

exports.openPanel = async () => {
  await vscode.commands.executeCommand("casetree.panel.focus");
  const casetree = await vscode.extensions.getExtension("johanpearson.casetree").activate();
  const deadline = Date.now() + 90_000;
  while (!casetree.panelShown() || casetree.state().loading) {
    assert(Date.now() < deadline, `The panel did not finish loading: ${JSON.stringify(casetree.state())}`);
    await wait(200);
  }
  return casetree.state();
};
