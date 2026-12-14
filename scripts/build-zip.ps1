<#
.SYNOPSIS
  Packages YT KeyControl runtime files into a clean Chrome Web Store ZIP archive.
#>
$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $PSScriptRoot
$ManifestPath = Join-Path $RootDir 'manifest.json'
$Manifest = Get-Content $ManifestPath -Raw | ConvertFrom-Json
$Version = $Manifest.version

$DistDir = Join-Path $RootDir 'dist'
$StageDir = Join-Path $DistDir 'stage'
$ZipPath = Join-Path $DistDir "yt-keycontrol-v$Version.zip"

if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
New-Item -ItemType Directory -Path $StageDir -Force | Out-Null

# Copy strictly runtime files required by manifest.json
Copy-Item $ManifestPath -Destination $StageDir
Copy-Item (Join-Path $RootDir 'src') -Destination (Join-Path $StageDir 'src') -Recurse

$IconsOut = Join-Path $StageDir 'assets\icons'
New-Item -ItemType Directory -Path $IconsOut -Force | Out-Null
Copy-Item (Join-Path $RootDir 'assets\icons\icon*.png') -Destination $IconsOut

Compress-Archive -Path (Join-Path $StageDir '*') -DestinationPath $ZipPath -CompressionLevel Optimal
Remove-Item $StageDir -Recurse -Force

Write-Host "Created Chrome Web Store package: $ZipPath"
