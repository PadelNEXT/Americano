# One-time setup on the reception PC (shared "Receptie" account). Run via install.cmd.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
$vbs = Join-Path $PSScriptRoot 'Americano.vbs'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js not found. Install Node.js LTS from https://nodejs.org and run install.cmd again.' }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Warning 'Git not found: Update.cmd needs Git for Windows.' }
New-Item -ItemType Directory -Force -Path 'C:\PadelData' | Out-Null
$sh = New-Object -ComObject WScript.Shell
function Link($file, $target, $arguments, $desc) {
  $l = $sh.CreateShortcut($file); $l.TargetPath = $target; $l.Arguments = $arguments
  $l.WorkingDirectory = $repo; $l.Description = $desc; $l.Save()
}
$desktop = [Environment]::GetFolderPath('Desktop')
Link (Join-Path $desktop 'Padel Americano.lnk') 'wscript.exe' "`"$vbs`" /open" 'Open Padel Americano'
Link (Join-Path ([Environment]::GetFolderPath('Startup')) 'Padel Americano server.lnk') 'wscript.exe' "`"$vbs`"" 'Start Padel Americano server at log-on'
Link (Join-Path $desktop 'Update Padel Americano.lnk') (Join-Path $PSScriptRoot 'Update.cmd') '' 'Update Padel Americano from GitHub'
Start-Process wscript.exe -ArgumentList "`"$vbs`""
Write-Host 'Done. Desktop: "Padel Americano" and "Update Padel Americano". Data folder: C:\PadelData'
Write-Host 'Next: put the managers'' e-mail addresses in C:\PadelData\config.json'
