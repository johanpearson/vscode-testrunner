const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const vscode = require("vscode");

exports.openPanel = async () => {
  await vscode.commands.executeCommand("casetree.panel.focus");
  const casetree = await vscode.extensions.getExtension("johanpearson.casetree").activate();
  return waitUntil(
    () => casetree.panelShown() && !casetree.state().loading,
    90_000,
    "The panel did not finish loading",
  );
};

exports.waitForRun = (timeout) => waitUntil((casetree) => !casetree.state().run, timeout, "The run did not finish");

async function waitUntil(done, timeout, failure) {
  const casetree = vscode.extensions.getExtension("johanpearson.casetree").exports;
  const deadline = Date.now() + timeout;
  while (!done(casetree)) {
    assert(Date.now() < deadline, `${failure}: ${JSON.stringify(casetree.state())}`);
    await wait(200);
  }
  return casetree.state();
}
