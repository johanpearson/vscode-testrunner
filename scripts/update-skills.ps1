<#
.SYNOPSIS
  Re-fetch one skill from its source repo at a given commit SHA.

.DESCRIPTION
  Reads the skill's source repo and path from skills-lock.json, fetches that
  single commit into a temp folder outside the repo, and replaces
  .claude/skills/<Skill> with the upstream folder. It never runs anything from
  the fetched repo. Codex-only agents/ folders are dropped.

  Upstream content replaces local edits. Afterwards, review `git diff`,
  re-apply the edits listed in .claude/skills/SOURCES.md, and update the SHA there.

.EXAMPLE
  ./scripts/update-skills.ps1 -Skill tdd -Sha dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf
#>
param(
  [Parameter(Mandatory)] [string] $Skill,
  [Parameter(Mandatory)] [ValidatePattern('^[0-9a-f]{40}$')] [string] $Sha
)

# Continue: in Windows PowerShell 5.1, 'Stop' turns any git stderr line into a crash. Exit codes are checked instead.
$ErrorActionPreference = 'Continue'
$repoRoot = Split-Path -Parent $PSScriptRoot
$lockPath = Join-Path $repoRoot 'skills-lock.json'
$lock = Get-Content $lockPath -Raw | ConvertFrom-Json
$entry = $lock.skills.$Skill
if ($null -eq $entry) { throw "Skill '$Skill' is not in skills-lock.json" }

$sourceDir = Split-Path -Parent $entry.skillPath
$temp = Join-Path ([IO.Path]::GetTempPath()) ("skill-" + [guid]::NewGuid())
New-Item -ItemType Directory $temp | Out-Null
try {
  git -C $temp init -q 2>$null
  git -C $temp remote add origin "https://github.com/$($entry.source).git"
  git -C $temp fetch -q --depth 1 origin $Sha
  if ($LASTEXITCODE -ne 0) { throw "Could not fetch $Sha from $($entry.source)" }
  git -C $temp checkout -q FETCH_HEAD -- $sourceDir
  if ($LASTEXITCODE -ne 0) { throw "$sourceDir does not exist at $Sha" }

  $target = Join-Path $repoRoot ".claude/skills/$Skill"
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Copy-Item -Recurse (Join-Path $temp $sourceDir) $target
  $codexDir = Join-Path $target 'agents'
  if (Test-Path $codexDir) { Remove-Item -Recurse -Force $codexDir }

  # Edit the raw text: ConvertTo-Json in Windows PowerShell 5.1 reformats the whole file.
  $pattern = '("' + [regex]::Escape($Skill) + '":\s*\{\s*"commit":\s*")[0-9a-f]{40}'
  $raw = (Get-Content $lockPath -Raw) -replace $pattern, "`${1}$Sha"
  [IO.File]::WriteAllText($lockPath, $raw)
  Write-Host "Updated $Skill to $Sha. Review 'git diff' and re-apply local edits from SOURCES.md."
}
finally {
  Remove-Item -Recurse -Force $temp
}
