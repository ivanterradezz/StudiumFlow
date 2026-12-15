$ErrorActionPreference = 'Stop'
$root = $env:SF_DIR
$stage = $env:SF_STAGE
Set-Location $root
$incoming = Join-Path $stage 'new'
$old = Join-Path $stage 'old'
$items = @('backend','desktop','dist','server.js','start.mjs','update.mjs','install.ps1','WebView2Loader.dll','StudiumFlow.exe','package.json')
if (Test-Path -LiteralPath (Join-Path $root 'node.exe')) { $items += @('node.exe','NODE-LICENSE.txt') }
$moved = @()
$installed = @()
try {
  foreach ($id in @($env:SF_NODE,$env:SF_PID)) {
    $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($proc -and !$proc.WaitForExit(60000)) { throw 'Application still running' }
  }
  foreach ($item in $items) {
    if (!(Test-Path -LiteralPath (Join-Path $incoming $item))) { throw "Missing $item" }
  }
  $env:SMOKE_DATA_ROOT = Join-Path $stage 'test'
  $check = Start-Process -FilePath (Join-Path $incoming 'StudiumFlow.exe') -ArgumentList '--smoke-test' -WindowStyle Hidden -PassThru
  if (!$check.WaitForExit(30000) -or $check.ExitCode -ne 0) { throw 'Startup test failed' }
  New-Item -ItemType Directory -Path $old | Out-Null
  foreach ($item in $items) {
    Move-Item -LiteralPath (Join-Path $root $item) -Destination $old
    $moved += $item
    Move-Item -LiteralPath (Join-Path $incoming $item) -Destination $root
    $installed += $item
  }
} catch {
  $_ | Out-File (Join-Path $stage 'error.log')
  foreach ($item in $installed) { Move-Item -LiteralPath (Join-Path $root $item) -Destination $incoming }
  foreach ($item in $moved) { Move-Item -LiteralPath (Join-Path $old $item) -Destination $root }
  exit 1
}
if ((Split-Path $stage -Parent) -eq $root -and (Split-Path $stage -Leaf) -match '^\.update-[a-zA-Z0-9]{6}$') {
  Remove-Item -LiteralPath $stage -Recurse -Force
}
