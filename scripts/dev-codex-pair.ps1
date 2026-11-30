param(
  [ValidateRange(1024,65535)][int]$Codex2Port = 3002,
  [ValidateRange(1024,65535)][int]$OriginalPort = 3003
)
$ErrorActionPreference = 'Stop'
if ($Codex2Port -eq $OriginalPort) { throw 'Choose two different ports.' }
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$originalRoot = Join-Path $projectRoot '.build/codex-original'
Push-Location $projectRoot
try {
  if (!(Test-Path -LiteralPath $originalRoot)) {
    & git worktree add --detach $originalRoot origin/codex/original-journey
    if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the original checkout.' }
  }
  foreach ($relative in @('node_modules','apps/codex/node_modules')) {
    $target = Join-Path $projectRoot $relative
    $link = Join-Path $originalRoot $relative
    if (!(Test-Path -LiteralPath $target)) { throw "Install workspace dependencies first: $relative" }
    if (!(Test-Path -LiteralPath $link)) { New-Item -ItemType Junction -Path $link -Target $target | Out-Null }
  }
  $originalEnv = Join-Path $originalRoot 'apps/codex/.env.local'
  if (!(Test-Path -LiteralPath $originalEnv)) { Copy-Item -LiteralPath 'apps/codex/.env.local' -Destination $originalEnv }
  $nextCli = Join-Path $projectRoot 'apps/codex/node_modules/next/dist/bin/next'
  foreach ($version in @(@{Name='codex2';Root=$projectRoot;Port=$Codex2Port},@{Name='codex-original';Root=$originalRoot;Port=$OriginalPort})) {
    $probe = New-Object System.Net.Sockets.TcpClient
    try { $probe.Connect('127.0.0.1', $version.Port); $listening = $probe.Connected }
    catch { $listening = $false }
    finally { $probe.Dispose() }
    if (!$listening) {
      $appRoot = Join-Path $version.Root 'apps/codex'
      $out = Join-Path $projectRoot ".build/$($version.Name)-pair.stdout.log"
      $err = Join-Path $projectRoot ".build/$($version.Name)-pair.stderr.log"
      $previousBuildDir = $env:NEXT_BUILD_DIR
      try {
        $env:NEXT_BUILD_DIR = '.next-local'
        $process = Start-Process -FilePath (Get-Command node).Source -ArgumentList @(('"{0}"' -f $nextCli),'dev','--port',$version.Port) -WorkingDirectory $appRoot -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
      } finally { $env:NEXT_BUILD_DIR = $previousBuildDir }
      Write-Output "$($version.Name): started PID $($process.Id)"
    }
    Write-Output "$($version.Name): http://localhost:$($version.Port)"
  }
} finally { Pop-Location }
