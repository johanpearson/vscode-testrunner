import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { downloadAndUnzipVSCode, runVSCodeCommand } from "@vscode/test-electron";

const root = resolve(import.meta.dirname, "..");
const vscode = await downloadAndUnzipVSCode();
// VS Code's own terminal sets this, and it makes VS Code start as plain Node.
delete process.env.ELECTRON_RUN_AS_NODE;

smoke({ test: "panel.cjs", folder: join(root, "samples"), args: ["--disable-workspace-trust"] });
smoke({ test: "untrusted.cjs", folder: mkdtempSync(join(tmpdir(), "untrusted-")), args: [] });

// Debugging needs Microsoft's C# extension, so this test runs with it and no other.
const extensions = join(root, ".vscode-test", "extensions-csharp");
await runVSCodeCommand(["--extensions-dir", extensions, "--install-extension", "ms-dotnettools.csharp@11.10.7"], {
  reuseMachineInstall: true,
});
smoke({
  test: "debug.cjs",
  folder: join(root, "samples"),
  args: ["--disable-workspace-trust", `--extensions-dir=${extensions}`],
  disable: false,
});

// runTests from @vscode/test-electron always turns off workspace trust, so this starts VS Code itself.
function smoke({ test, folder, args, disable = true }) {
  // macOS limits the length of the socket path that VS Code creates in this folder.
  const userData = mkdtempSync(join(tmpdir(), "casetree-"));
  mkdirSync(join(userData, "User"));
  const settings = { "security.workspace.trust.startupPrompt": "never" };
  writeFileSync(join(userData, "User", "settings.json"), JSON.stringify(settings));

  const { status } = spawnSync(
    vscode,
    [
      folder,
      `--extensionDevelopmentPath=${root}`,
      `--extensionTestsPath=${join(root, "smoke", test)}`,
      `--user-data-dir=${userData}`,
      ...(disable ? ["--disable-extensions"] : []),
      "--disable-updates",
      "--skip-welcome",
      "--skip-release-notes",
      "--no-sandbox",
      ...args,
    ],
    { stdio: "inherit" },
  );
  console.log(`${test}: ${status === 0 ? "passed" : "failed"}`);
  if (status !== 0) process.exit(1);
}
