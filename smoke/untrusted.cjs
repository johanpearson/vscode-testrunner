const assert = require("node:assert/strict");
const vscode = require("vscode");
const { openPanel } = require("./open.cjs");

exports.run = async () => {
  // VS Code shares its list of trusted folders between profiles, so a developer's machine may trust this one.
  if (vscode.workspace.isTrusted && !process.env.CI) {
    console.log("SKIPPED: this machine already trusts the folder");
    return;
  }
  assert.deepEqual(await openPanel(), { kind: "untrusted" });
};
