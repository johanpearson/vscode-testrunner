// Starts a real VS Code with the built extension on the sample solution.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runTests } from "@vscode/test-electron";

const root = resolve(import.meta.dirname, "..");
// macOS limits the length of the socket path that VS Code creates in this folder.
const userData = mkdtempSync(join(tmpdir(), "casetree-"));

await runTests({
  extensionDevelopmentPath: root,
  extensionTestsPath: join(root, "smoke", "panel.cjs"),
  launchArgs: [
    join(root, "samples"),
    "--disable-extensions",
    "--disable-workspace-trust",
    `--user-data-dir=${userData}`,
  ],
});
