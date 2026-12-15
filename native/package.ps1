param([switch]$BundleNode)
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\.."
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { "$PSScriptRoot\target" }
cargo build --manifest-path native/Cargo.toml --release --locked
if ($LASTEXITCODE) { throw 'Cargo failed' }
$edition = if ($BundleNode) { 'portable' } else { 'lite' }
$out = "release\$edition"
New-Item -ItemType Directory -Force $out,"$out\desktop","$out\backend" | Out-Null
Copy-Item "$target\release\studiumflow.exe" "$out\StudiumFlow.exe" -Force
$loader = Get-ChildItem "$target\release\build" -Recurse -Filter WebView2Loader.dll | Where-Object { $_.Directory.Name -eq "x64" } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (!$loader) { throw 'WebView2 loader missing' }
Copy-Item $loader.FullName $out
Copy-Item server.js,native/start.mjs,native/update.mjs,native/install.ps1 $out
Copy-Item backend/database.js "$out\backend"
Copy-Item desktop/storage.cjs "$out\desktop"
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
@{type='module';version=$version;edition=$edition} | ConvertTo-Json -Compress | Set-Content "$out\package.json" -Encoding ascii
if ($BundleNode) {
  $node = (Get-Command node.exe).Source
  Copy-Item $node $out
  Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$(node -v)/LICENSE" -OutFile "$out\NODE-LICENSE.txt"
}
if (Test-Path "$out\dist") {
  $expected = Join-Path (Get-Location) "release\$edition\dist"
  if ((Resolve-Path "$out\dist").Path -ne $expected) { throw 'Invalid build path' }
  Remove-Item -LiteralPath $expected -Recurse -Force
}
Copy-Item dist $out -Recurse
$env:SMOKE_DATA_ROOT = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$test = Start-Process "$out\StudiumFlow.exe" -ArgumentList '--smoke-test' -WindowStyle Hidden -PassThru
if (!$test.WaitForExit(20000) -or $test.ExitCode -ne 0) { throw "Smoke test failed: $env:SMOKE_DATA_ROOT" }
Write-Host "OK $edition" ((Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB) 'MiB'
