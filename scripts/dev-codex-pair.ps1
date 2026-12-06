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
  # A page may return HTTP 200 while every data request fails. Check PostgreSQL first.
  $databaseReady = $false
  try { & node (Join-Path $projectRoot 'scripts/check-codex-db.mjs') 2>$null; $databaseReady = $LASTEXITCODE -eq 0 } catch {}
  if (!$databaseReady) {
    $dockerCommand = Get-Command docker -ErrorAction SilentlyContinue
    $dockerExe = if ($dockerCommand) { $dockerCommand.Source } else { $null }
    if (!$dockerExe) {
      foreach ($candidate in @(
        (Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin/docker.exe'),
        (Join-Path $env:ProgramFiles 'Docker/Docker/resources/bin/docker.exe')
      )) { if (Test-Path -LiteralPath $candidate) { $dockerExe = $candidate; break } }
    }
    if (!$dockerExe) { throw 'Codex database is unavailable. Start PostgreSQL; Docker CLI was not found.' }
    $engineReady = $false
    try { & $dockerExe info --format '{{.ServerVersion}}' *> $null; $engineReady = $LASTEXITCODE -eq 0 } catch {}
    if (!$engineReady) {
      $desktop = @(
        (Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/frontend/Docker Desktop.exe'),
        (Join-Path $env:ProgramFiles 'Docker/Docker/Docker Desktop.exe')
      ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
      if (!$desktop) { throw 'Start Docker Desktop, then run this launcher again.' }
      Start-Process -FilePath $desktop -WindowStyle Hidden
      Write-Output 'Starting Docker Desktop for Codex PostgreSQL...'
      for ($attempt = 0; $attempt -lt 25; $attempt++) {
        try { & $dockerExe info --format '{{.ServerVersion}}' *> $null; $engineReady = $LASTEXITCODE -eq 0 } catch {}
        if ($engineReady) { break }
        Start-Sleep -Seconds 2
      }
      if (!$engineReady) { throw 'Docker Desktop did not become ready. No Codex server was reported healthy.' }
    }
    $containerExists = $false
    try { & $dockerExe inspect habit-fire-postgres *> $null; $containerExists = $LASTEXITCODE -eq 0 } catch {}
    if ($containerExists) { & $dockerExe start habit-fire-postgres | Out-Null }
    else { & $dockerExe compose -f (Join-Path $projectRoot 'docker-compose.yml') up -d postgres }
    if ($LASTEXITCODE -ne 0) { throw 'Could not start Codex PostgreSQL.' }
    $databaseReady = $false
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
      try { & node (Join-Path $projectRoot 'scripts/check-codex-db.mjs') 2>$null; $databaseReady = $LASTEXITCODE -eq 0 } catch {}
      if ($databaseReady) { break }
      Start-Sleep -Seconds 2
    }
    if (!$databaseReady) { throw 'PostgreSQL or Codex schema is not ready. Check database configuration and migrations.' }
  }
  if (!(Test-Path -LiteralPath $originalRoot)) {
    & git worktree add --detach $originalRoot origin/codex/original-journey
    if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the original checkout.' }
  }
  foreach ($relative in @('node_modules','apps/codex/node_modules','packages/core/node_modules','packages/db/node_modules','packages/motion/node_modules')) {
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
    $healthy = $false
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
      try {
        $health = Invoke-RestMethod -Uri "http://localhost:$($version.Port)/api/health" -TimeoutSec 30
        if ($health.status -eq 'ok' -and $health.database -eq 'ready') { $healthy = $true; break }
      } catch {}
      Start-Sleep -Seconds 2
    }
    if (!$healthy) { throw "$($version.Name) is not ready; /api/health did not confirm PostgreSQL and schema." }
    Write-Output "$($version.Name): http://localhost:$($version.Port) (database and schema ready)"
  }
} finally { Pop-Location }
