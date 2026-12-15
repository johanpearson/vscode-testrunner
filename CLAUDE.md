# vscode-testrunner

## Project

A VS Code extension that finds, runs and debugs tests, for C# and TypeScript/JavaScript. Python and Java are out of scope for now.

The product is called Casetree; the spec is issue #2. `docs/architecture.md` says which part owns what and how the parts talk to each other. Keep it up to date. This repo is public: never put names or details from other, private repos in it.

Stack: TypeScript (strict), Node 24, Preact, esbuild, Vitest, ESLint flat config with typescript-eslint, code-ratchet (pinned exact version, one tool for TypeScript and one for C#).

C# stack: .NET 10 SDK (`global.json`), xUnit v3 for our own tests, package versions in `Directory.Packages.props`. The helper in `helper/` uses Roslyn's `MSBuildWorkspace`.

| Command                          | Use                                                      |
| -------------------------------- | -------------------------------------------------------- |
| `npm test`                       | Vitest                                                   |
| `npm run typecheck`              | `tsc --noEmit`                                           |
| `npm run lint`                   | ESLint                                                   |
| `npm run format`                 | Prettier, rewrites files                                 |
| `npm run format:check`           | Prettier, check only                                     |
| `npm run check:cs`               | C# build, format check and sample tests                  |
| `npm run check:cs:full`          | `check:cs` plus the helper tests, minutes                |
| `dotnet format Casetree.slnx`    | Fixes C# formatting                                      |
| `npm run build`                  | Extension, panel and helper into `dist/`                 |
| `npm run smoke`                  | Builds, then starts a real VS Code                       |
| `npm run package`                | Builds, then creates the `.vsix`                         |
| `npm run quality`                | code-ratchet for TypeScript and C# against `origin/main` |
| `npx code-ratchet --file <path>` | Score a file, repeat `--file` for more                   |
| `npx code-ratchet --list`        | Also list every file below 10                            |

A Stop hook runs typecheck, lint, format:check, tests, check:cs and code-ratchet before Claude may stop. After a pass it saves a hash of the working tree in `.git/casetree-stop-pass`. It skips when nothing changed since, and otherwise runs only the C# checks for C# changes, or only the TypeScript checks when no C# file changed. Delete that file to force a full run. Each check's start, end and exit code are logged with timestamps in `.git/casetree-stop.log`; a check with a start and no end is the one that hung. The hook leaves out the helper tests, which take minutes, so a stop takes well under a minute. `check:cs:full` runs them, and fails a helper test that runs longer than 5 minutes and names it. CI runs the same checks on every PR, and runs the tests and the smoke test on Windows and Linux. macOS runs only when CI is started by hand from the Actions tab, because it took over 30 minutes and hung (#33).

## C#

- Warnings are errors, with the built-in analyzers at `latest-recommended`. Fix findings instead of suppressing them.
- code-ratchet scores C# with its own .NET tool, pinned in `dotnet-tools.json`. Run `dotnet tool restore` once, then `dotnet code-ratchet` with the same options as the npm tool. Keep both on the same version.
- `samples/` holds tests that C# runners often get wrong. Some fail or are skipped on purpose, so never run `dotnet test` on `Casetree.slnx` or `samples/Samples.slnx` as a check. Use `npm run check:cs`.
- `samples/expected-tests.json` records the name, outcome and source line of every sample test. Update it in the same change as the samples. See `samples/README.md`.
- Use the `xunit.v3.mtp-off` package, not `xunit.v3`. The latter needs Microsoft.Testing.Platform, which the .NET 10 SDK does not run through VSTest.

## Principles

- TDD: every behavior change starts with a failing test.
- Modular design: add a new module only when a test or a second caller needs it.
- Keep the `vscode` API at the edge. Discovery, command building and result parsing are plain functions that Vitest can test without starting VS Code.
- Free tooling and hosting only. Adding any dependency is the user's decision: propose it, don't install it.

ponytail is always on at level full in this repo.

## Skill precedence

- Tests: tdd wins over ponytail. ponytail's "one small test or a self-check" never replaces a failing test first.
- Code size: ponytail wins. Write the smallest change that makes the test green.
- Shape: /architect settles module shape and public types. tdd then picks seams inside that shape. ponytail decides whether a new type is needed at all; typescript-best-practices decides how it looks once it is.
- Done means verification-before-completion passed: fresh output of typecheck, lint, test, check:cs:full and code-ratchet in the same message as the claim. blast-radius covers what lies outside the diff; it does not replace this.
- code-ratchet is a hard gate and beats every skill. Its rules are never loosened. New files score 10. Touched files never score lower than on main. Fix findings by simplifying, never by suppressing. Never add `@generated` to hand-written code.
- Tests are ratchet-clean too: table-driven `it.each`, shared fixtures and small assertion helpers instead of long assertion runs.
- Comments: none that restate the code. Allowed: one-line why-comments for non-obvious decisions, and ponytail's `shortcut: <the limit>, <when to upgrade>` comments.
- Prose (PR bodies, issues, README, docs, commit messages): pr, to-spec and to-tickets decide the structure, and their template headings stay as written. unslop cleans the wording before anything is posted. No em dashes. Product names such as code-ratchet are exempt from unslop's word list.
- Debugging: throwaway harnesses, repro scripts and fuzz loops from diagnosing-bugs go in `.scratch/` (gitignored, so code-ratchet ignores it). Delete them when done.
- typescript-best-practices asks for a schema library and a structured logger. Neither is installed. Until one is, validate by hand at boundaries and keep `console.log` out of shipped code paths.

## Triggers

- After the green step of each TDD cycle: run `npx code-ratchet` (TypeScript) or `dotnet code-ratchet` (C#) with one `--file` per changed file and refactor until clean.
- New idea or feature: suggest `/grill-me`, then `/to-spec` and `/to-tickets`.
- Code that crosses module boundaries or adds public types: `/architect` first.
- Changed an exported signature or touched 3 or more files: `/blast-radius` before the PR.
- Before `/spec-review`: `npx code-ratchet --list` and `dotnet code-ratchet --list` must show no regressions.
- Before opening a PR: `/spec-review`. Our `spec-review` is the two-axis standards and spec review. It is not the built-in `/code-review`.
- Session getting long: `/handoff`.

## Git workflow

- One branch per issue, named `<type>/<issue-number>-<slug>`.
- Open the PR with `gh`. Its body references the issue (`Closes #<n>`).
- Never push to main directly. A GitHub ruleset enforces this: PR required, CI `check` must pass on an up-to-date branch, squash merge only, no force push. `.claude/settings.json` also denies pushes to main and force pushes.

## Skills

Skills live in `.claude/skills/`, pinned by commit. Sources and local edits: `.claude/skills/SOURCES.md`. Update one only with `scripts/update-skills.ps1`, never with `npx skills update`, which would overwrite local edits.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with `gh`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
