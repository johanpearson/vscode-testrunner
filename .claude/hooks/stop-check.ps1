# Stop hook: typecheck, lint, format, test, the C# checks and code-ratchet must pass before Claude stops.
# Exit 2 blocks the stop and sends stderr to Claude. code-ratchet exit 2 (could
# not run, e.g. no origin/main) only warns the user and does not block.

$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$null = [Console]::In.ReadToEnd()

function Invoke-Check([string] $command) {
  $output = cmd /c "$command 2>&1" | Out-String
  [pscustomobject]@{ Command = $command; Code = $LASTEXITCODE; Output = $output }
}

function Format-Failure($result) {
  $tail = ($result.Output -split "`r?`n" | Select-Object -Last 60) -join "`n"
  "`n=== $($result.Command) failed (exit $($result.Code)) ===`n$tail"
}

$failures = @()
foreach ($command in 'npm run -s typecheck', 'npm run -s lint', 'npm run -s format:check', 'npm test --silent', 'npm run -s check:cs') {
  $result = Invoke-Check $command
  if ($result.Code -ne 0) { $failures += Format-Failure $result }
}

$ratchet = Invoke-Check 'npx code-ratchet'
if ($ratchet.Code -eq 1) { $failures += Format-Failure $ratchet }
if ($ratchet.Code -ge 2) {
  $warning = "code-ratchet could not run (exit $($ratchet.Code)): " + $ratchet.Output.Trim()
  @{ systemMessage = $warning } | ConvertTo-Json -Compress
}

if ($failures.Count -gt 0) {
  [Console]::Error.WriteLine("Checks failed. Fix them before stopping:" + ($failures -join "`n"))
  exit 2
}
exit 0
