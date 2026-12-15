# Stop hook: typecheck, lint, format, test, the C# checks and code-ratchet must pass before Claude stops.
# Exit 2 blocks the stop and sends stderr to Claude. code-ratchet exit 2 (could
# not run, e.g. no origin/main) only warns the user and does not block.
# After a pass it saves the working tree's hash. The next stop skips when the tree
# is unchanged and otherwise runs only the checks for the files that changed since.
# Each check's start, end and exit code go to casetree-stop.log in the git dir, so
# a hung run shows which check never ended.

$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$null = [Console]::In.ReadToEnd()

$csArea = '^(helper|tests|samples)/|\.(cs|csproj|slnx|props)$|^(global|dotnet-tools)\.json$|^(nuget\.config|\.editorconfig)$'
$csOnly = '\.(cs|csproj|slnx|props)$'
$gitDir = git rev-parse --git-dir
$state = Join-Path $gitDir 'casetree-stop-pass'
$log = Join-Path $gitDir 'casetree-stop.log'

function Write-Log([string] $line) {
  Add-Content -Path $log -Value "$(Get-Date -Format o) $line" -Encoding ascii
}

# Hashes tracked and untracked files, ignored ones left out, without touching the real index.
function Get-TreeHash {
  $index = Join-Path $gitDir 'casetree-stop-index'
  Copy-Item (git rev-parse --git-path index) $index -Force
  $env:GIT_INDEX_FILE = $index
  git add -A 2>$null
  $tree = git write-tree
  Remove-Item Env:GIT_INDEX_FILE
  Remove-Item $index
  $tree
}

function Get-ChangedFiles([string] $last, [string] $tree) {
  if (-not $last) { return $null }
  $files = @(git diff --name-only --no-renames $last $tree 2>$null)
  if ($LASTEXITCODE -ne 0) { return $null }
  , $files
}

function Invoke-Check([string] $command) {
  Write-Log "start $command"
  $output = cmd /c "$command 2>&1" | Out-String
  $code = $LASTEXITCODE
  Write-Log "end   $command exit $code"
  [pscustomobject]@{ Command = $command; Code = $code; Output = $output }
}

function Format-Failure($result) {
  $tail = ($result.Output -split "`r?`n" | Select-Object -Last 60) -join "`n"
  "`n=== $($result.Command) failed (exit $($result.Code)) ===`n$tail"
}

$tree = Get-TreeHash
$last = if (Test-Path $state) { (Get-Content $state -Raw).Trim() }
if ($last -eq $tree) { exit 0 }

# Keeps the log short: the previous runs' tail plus this one.
if (Test-Path $log) { Set-Content -Path $log -Value (Get-Content $log -Tail 200) -Encoding ascii }
$changed = Get-ChangedFiles $last $tree
$runAll = $null -eq $changed
$runCs = $runAll -or @($changed -match $csArea).Count -gt 0
$runTs = $runAll -or @($changed -notmatch $csOnly).Count -gt 0

$checks = @()
$ratchets = @()
if ($runTs) {
  $checks += 'npm run -s typecheck', 'npm run -s lint', 'npm run -s format:check', 'npm test --silent'
  $ratchets += 'npx code-ratchet'
}
if ($runCs) {
  $checks += 'npm run -s check:cs'
  $ratchets += 'npm run -s quality:cs'
}

Write-Log "run tree $tree (C#: $runCs, TypeScript: $runTs)"
$failures = @()
foreach ($command in $checks) {
  $result = Invoke-Check $command
  if ($result.Code -ne 0) { $failures += Format-Failure $result }
}

$warnings = @()
foreach ($command in $ratchets) {
  $ratchet = Invoke-Check $command
  if ($ratchet.Code -eq 1) { $failures += Format-Failure $ratchet }
  if ($ratchet.Code -ge 2) { $warnings += "$command could not run (exit $($ratchet.Code)): " + $ratchet.Output.Trim() }
}
if ($warnings.Count -gt 0) { @{ systemMessage = $warnings -join "`n" } | ConvertTo-Json -Compress }

if ($failures.Count -gt 0) {
  [Console]::Error.WriteLine("Checks failed. Fix them before stopping:" + ($failures -join "`n"))
  exit 2
}
Set-Content -Path $state -Value $tree -Encoding ascii
exit 0
