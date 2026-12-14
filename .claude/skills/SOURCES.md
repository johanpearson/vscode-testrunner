# Skill sources

Each skill was copied from its source repo at the commit below. `skills-lock.json` at the repo root holds the same commits and each skill's upstream path. Its `computedHash` is the hash of the upstream copy, before our edits.

To update a skill, run `scripts/update-skills.ps1 -Skill <name> -Sha <commit>`, review the diff, re-apply the edits listed here, and update the commit in this file. Don't use `npx skills update`: it overwrites local edits without showing them.

## Sources

| Skill | Source repo | Upstream path | Commit |
|---|---|---|---|
| grill-me | mattpocock/skills | skills/productivity/grill-me | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| grilling | mattpocock/skills | skills/productivity/grilling | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| to-spec | mattpocock/skills | skills/engineering/to-spec | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| to-tickets | mattpocock/skills | skills/engineering/to-tickets | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| tdd | mattpocock/skills | skills/engineering/tdd | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| diagnosing-bugs | mattpocock/skills | skills/engineering/diagnosing-bugs | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| spec-review | mattpocock/skills | skills/engineering/code-review | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| pr | mattpocock/skills | skills/engineering/pr | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| handoff | mattpocock/skills | skills/productivity/handoff | dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf |
| ponytail | DietrichGebert/ponytail | skills/ponytail | 5cc61361772831d090f2f4c37129580d3be692ff |
| verification-before-completion | obra/superpowers | skills/verification-before-completion | 522986dabe61efd8bee711a6ffe30df679cf6195 |
| architect | michael-denyer/pstack-claude | plugins/pstack/skills/architect | 98f4ce56eda63d296d038ad96fae152d62b5ee71 |
| blast-radius | michael-denyer/pstack-claude | plugins/pstack/skills/blast-radius | 98f4ce56eda63d296d038ad96fae152d62b5ee71 |
| typescript-best-practices | michael-denyer/pstack-claude | plugins/pstack/skills/typescript-best-practices | 98f4ce56eda63d296d038ad96fae152d62b5ee71 |
| unslop | michael-denyer/pstack-claude | plugins/pstack/skills/unslop | 98f4ce56eda63d296d038ad96fae152d62b5ee71 |
| principle-type-system-discipline | michael-denyer/pstack-claude | plugins/pstack/skills/principle-type-system-discipline | 98f4ce56eda63d296d038ad96fae152d62b5ee71 |
| principle-boundary-discipline | michael-denyer/pstack-claude | plugins/pstack/skills/principle-boundary-discipline | 98f4ce56eda63d296d038ad96fae152d62b5ee71 |

typescript-best-practices refers to the two principle skills by name. Copying them was enough to make those references work.

## Local edits

All skills: `agents/openai.yaml` removed. It is Codex metadata, and only Claude Code is supported here.

| Skill | Edit | Why |
|---|---|---|
| spec-review | Renamed from `code-review` (folder and `name:`). Added `disable-model-invocation: true`. | Avoids a clash with Claude Code's built-in `/code-review`. Manual only. |
| architect | Removed the four Codex, Copilot, Muse and Antigravity platform-mapping lines and the `arena` sentence. Added `disable-model-invocation: true`. | Those lines linked to `poteto-mode` and `arena`, which aren't installed. Manual only. |
| blast-radius | Removed the "Companion to `how` and `why`" line and step 6 (`arena`). Added `disable-model-invocation: true`. | Those skills aren't installed. Manual only. |
| typescript-best-practices | Removed the four platform-mapping lines. | Dead links to `poteto-mode`. |
| tdd | Seams named in the spec or issue count as confirmed. | Ready-for-agent issues already carry agreed seams. Asking again blocks the work. |
| tdd | Replaced the `codebase-design` pointer with "suggest `/architect`". | `codebase-design` isn't installed. architect owns interface shape. |
| tdd | Added the "Ratchet-clean tests" section. | code-ratchet penalizes duplicated tests and long assertion runs. |
| tdd | "Refactoring is not part of the loop" became "Ratchet after green". | code-ratchet runs after each green step. Larger refactors still go to `spec-review`. |

Already set upstream: `disable-model-invocation: true` on grill-me, to-spec, to-tickets and handoff.

`setup-matt-pocock-skills` is not installed. Some skills say to run it when the issue tracker is not configured. It already is: `docs/agents/` holds its adapted output, without the triage and wayfinder sections.

## Licences

Every source is MIT licensed. The notices are in `LICENSES.md` in this folder. Keep them: this repo is public.
