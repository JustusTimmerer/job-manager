# Removes the Job Manager add-in for classic Outlook for the current Windows
# user. Run it again at any time. Use -WhatIf to see the changes without
# making them.
[CmdletBinding(SupportsShouldProcess)]
param()

$ErrorActionPreference = 'Stop'
$clsid = '{8C3E5A7B-2F4D-4B9A-9E61-5D0C7A1B3F42}'
$progId = 'JobManager.OutlookAddin'
$target = Join-Path $env:LOCALAPPDATA 'JobManager\OutlookAddin'

$keys = @(
    "HKCU:\Software\Microsoft\Office\Outlook\Addins\$progId",
    "HKCU:\Software\Classes\$progId",
    "HKCU:\Software\Classes\CLSID\$clsid"
)
foreach ($key in $keys) {
    if ((Test-Path $key) -and $PSCmdlet.ShouldProcess($key, 'Remove')) {
        Remove-Item -Path $key -Recurse -Force
        Write-Host "Removed $key"
    }
}

$resiliency = 'HKCU:\Software\Microsoft\Office\16.0\Outlook\Resiliency\DoNotDisableAddinList'
$listed = $false
if (Test-Path $resiliency) {
    $entry = Get-ItemProperty -Path $resiliency -Name $progId -ErrorAction SilentlyContinue
    $listed = $null -ne $entry
}
if ($listed -and $PSCmdlet.ShouldProcess("$resiliency [$progId]", 'Remove')) {
    Remove-ItemProperty -Path $resiliency -Name $progId -Force
    Write-Host "Removed $progId from the Outlook resiliency list"
}

if ((Test-Path $target) -and $PSCmdlet.ShouldProcess($target, 'Remove')) {
    try {
        Remove-Item -Path $target -Recurse -Force
        Write-Host "Removed $target"
    }
    catch {
        Write-Warning ('Outlook still uses the add-in files. Close Outlook, ' +
            "then run this script again to remove $target.")
    }
}

if ($WhatIfPreference) { Write-Host 'This was a test run. Nothing was changed.' }
else { Write-Host 'The add-in is removed. Restart Outlook to unload it.' }
