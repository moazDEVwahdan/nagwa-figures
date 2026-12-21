# Figure Studio AI: installs what is missing (Node, Claude CLI), logs you in to Claude, starts the local bridge.
# Windows PowerShell:  irm https://moazdevwahdan.github.io/nagwa-figures/ai-bridge/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$Site = if ($env:FIGURE_STUDIO_SITE) { $env:FIGURE_STUDIO_SITE } else { 'https://moazdevwahdan.github.io/nagwa-figures' }
$Dir = Join-Path $env:USERPROFILE '.figure-studio'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
$env:Path = "$env:USERPROFILE\.local\bin;$Dir\node;$env:Path"

# 1. Node 18+
$needNode = $true
if (Get-Command node -ErrorAction SilentlyContinue) { if ([int](((node -v) -replace '^v','') -split '\.')[0] -ge 18) { $needNode = $false } }
if ($needNode) {
  Write-Host "`n== Installing Node.js (private copy in $Dir\node)"
  $ver = 'v22.11.0'; $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $zip = Join-Path $Dir 'node.zip'
  Invoke-WebRequest "https://nodejs.org/dist/$ver/node-$ver-win-$arch.zip" -OutFile $zip
  if (Test-Path "$Dir\node") { Remove-Item "$Dir\node" -Recurse -Force }
  Expand-Archive $zip -DestinationPath $Dir -Force
  Rename-Item "$Dir\node-$ver-win-$arch" 'node'; Remove-Item $zip
}

# 2. Claude CLI
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
  Write-Host "`n== Installing the Claude CLI"
  irm https://claude.ai/install.ps1 | iex
  $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { Write-Host 'Claude CLI installed but not found. Close this window, open a new PowerShell and run the line again.'; return }
}

# 3. Log in (opens your browser)
$st = (claude auth status --json 2>$null) -join ''
if ($st -notmatch '"loggedIn":\s*true') { Write-Host "`n== Log in to your Claude account (a browser window will open)"; claude auth login }

# 4. Fetch the newest bridge and run it
Write-Host "`n== Starting the Figure Studio AI bridge"
Invoke-WebRequest "$Site/ai-bridge/studio-bridge.mjs" -OutFile "$Dir\studio-bridge.mjs"
node "$Dir\studio-bridge.mjs"
