[CmdletBinding()]
param(
  [switch]$SkipWinget,
  [switch]$SkipGit,
  [switch]$SkipNode,
  [switch]$SkipJava,
  [switch]$SkipNpmInstall
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-Section {
  param([string]$Title)
  Write-Host ""
  Write-Host "== $Title =="
}

function Resolve-RepoRoot {
  $here = Split-Path -Parent $MyInvocation.MyCommand.Path
  if (Test-Path (Join-Path $here 'package.json')) { return $here }
  $parent = Split-Path -Parent $here
  if ($parent -and (Test-Path (Join-Path $parent 'package.json'))) { return $parent }
  throw "package.json not found. Run this script from the repo root."
}

function Resolve-CommandPath {
  param(
    [string]$Command,
    [string[]]$FallbackPaths
  )
  $cmd = Get-Command $Command -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  foreach ($path in $FallbackPaths) {
    if ([string]::IsNullOrWhiteSpace($path)) { continue }
    $item = Get-ChildItem -Path $path -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($item) { return $item.FullName }
    if (Test-Path $path) { return $path }
  }
  return $null
}

function Add-Path {
  param([string]$PathToAdd)
  if ([string]::IsNullOrWhiteSpace($PathToAdd)) { return }
  $parts = $env:Path -split ';'
  if ($parts -contains $PathToAdd) { return }
  $env:Path = "$PathToAdd;$env:Path"
}

function Ensure-Winget {
  if ($SkipWinget) { return $null }
  $cmd = Get-Command winget -ErrorAction SilentlyContinue
  if (-not $cmd) {
    Write-Warning "winget not found. Install 'App Installer' or use manual installers."
    return $null
  }
  return $cmd
}

function Install-WithWinget {
  param([string]$Id, [string]$Name)
  if (-not $winget) { return }
  Write-Host "Installing $Name via winget..."
  & winget install --id $Id -e --source winget --accept-package-agreements --accept-source-agreements
}

function Ensure-Tool {
  param(
    [string]$Name,
    [string]$Command,
    [string]$WingetId,
    [string[]]$FallbackPaths,
    [switch]$Skip
  )
  if ($Skip) {
    Write-Host "$Name: skipped."
    return (Resolve-CommandPath -Command $Command -FallbackPaths $FallbackPaths)
  }
  $path = Resolve-CommandPath -Command $Command -FallbackPaths $FallbackPaths
  if ($path) {
    Write-Host "$Name: already available."
    return $path
  }
  if ($winget -and $WingetId) {
    Install-WithWinget -Id $WingetId -Name $Name
    $path = Resolve-CommandPath -Command $Command -FallbackPaths $FallbackPaths
    if ($path) { return $path }
  }
  Write-Warning "$Name not found. Install it manually and re-run this script."
  return $null
}

function Get-EnvValueMap {
  param([string]$Path)
  $map = @{}
  foreach ($line in Get-Content -Path $Path -ErrorAction SilentlyContinue) {
    if ($line -match '^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$') {
      $name = $matches[1]
      $value = $matches[2].Trim()
      $map[$name] = $value
    }
  }
  return $map
}

Write-Section "AutoTestsBH setup"
$repoRoot = Resolve-RepoRoot
Write-Host "Repo: $repoRoot"

$programFiles = $env:ProgramFiles
$programFilesX86 = ${env:ProgramFiles(x86)}

$winget = Ensure-Winget

Write-Section "System dependencies"
$gitPath = Ensure-Tool -Name "Git" -Command "git" -WingetId "Git.Git" -FallbackPaths @(
  "$programFiles\\Git\\cmd\\git.exe",
  "$programFiles\\Git\\bin\\git.exe"
) -Skip:$SkipGit
if ($gitPath) { Add-Path (Split-Path -Parent $gitPath) }

$nodePath = Ensure-Tool -Name "Node.js LTS" -Command "node" -WingetId "OpenJS.NodeJS.LTS" -FallbackPaths @(
  "$programFiles\\nodejs\\node.exe",
  "$programFilesX86\\nodejs\\node.exe"
) -Skip:$SkipNode
if ($nodePath) { Add-Path (Split-Path -Parent $nodePath) }

$npmPath = Resolve-CommandPath -Command "npm" -FallbackPaths @(
  "$programFiles\\nodejs\\npm.cmd",
  "$programFilesX86\\nodejs\\npm.cmd"
)
if (-not $npmPath -and $nodePath) {
  $npmCandidate = Join-Path (Split-Path -Parent $nodePath) "npm.cmd"
  if (Test-Path $npmCandidate) { $npmPath = $npmCandidate }
}

if ($SkipJava) {
  Write-Host "Java: skipped."
} else {
  $javaPath = Ensure-Tool -Name "Java (JRE 17)" -Command "java" -WingetId "EclipseAdoptium.Temurin.17.JRE" -FallbackPaths @(
    "$programFiles\\Eclipse Adoptium\\*\\bin\\java.exe",
    "$programFiles\\AdoptOpenJDK\\*\\bin\\java.exe",
    "$programFiles\\Java\\*\\bin\\java.exe"
  )
  if ($javaPath) { Add-Path (Split-Path -Parent $javaPath) }
}

Write-Section "Project dependencies"
if ($SkipNpmInstall) {
  Write-Host "npm install: skipped."
} else {
  if (-not $npmPath) {
    throw "npm not found. Ensure Node.js is installed and open a new PowerShell session."
  }
  Push-Location $repoRoot
  & $npmPath install
  if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE." }
  Pop-Location
}

Write-Section "Environment files"
$envFile = Join-Path $repoRoot "env.txt"
if (-not (Test-Path $envFile)) {
  Write-Warning "env.txt not found. Create it and fill AUTH_SERVER/LOGIN_EMAIL/KEY_PATH/PINCODE."
} else {
  $required = @("AUTH_SERVER", "LOGIN_EMAIL", "KEY_PATH", "PINCODE")
  $values = Get-EnvValueMap -Path $envFile
  $missing = @()
  foreach ($name in $required) {
    if (-not $values.ContainsKey($name) -or [string]::IsNullOrWhiteSpace($values[$name]) -or $values[$name] -eq "...") {
      $missing += $name
    }
  }
  if ($missing.Count -gt 0) {
    Write-Warning ("env.txt has empty values for: " + ($missing -join ", "))
  }
  if ($values.ContainsKey("KEY_PATH") -and $values["KEY_PATH"] -and $values["KEY_PATH"] -ne "..." -and -not (Test-Path $values["KEY_PATH"])) {
    Write-Warning "KEY_PATH file not found. Check env.txt."
  }
}

$envDbFile = Join-Path $repoRoot "env.db.txt"
if (-not (Test-Path $envDbFile)) {
  Write-Host "env.db.txt not found. Only needed for SQL checks."
} else {
  Write-Host "env.db.txt found. Review it if SQL checks are required."
}

Write-Section "Done"
Write-Host "If you installed tools with winget, reopen PowerShell so PATH updates apply."
Write-Host "Next step: npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml"
