# Installs the Job Manager add-in for classic Outlook for the current Windows
# user. No administrator rights are needed. Run it again to update the add-in.
# Use -WhatIf to see the changes without making them.
[CmdletBinding(SupportsShouldProcess)]
param()

$ErrorActionPreference = 'Stop'
$clsid = '{8C3E5A7B-2F4D-4B9A-9E61-5D0C7A1B3F42}'
$progId = 'JobManager.OutlookAddin'
$className = 'JobManager.OutlookAddin.Connect'
$project = Join-Path $PSScriptRoot 'JobManager.OutlookAddin\JobManager.OutlookAddin.csproj'
$buildOutput = Join-Path $PSScriptRoot 'JobManager.OutlookAddin\bin\Release\net48'
$target = Join-Path $env:LOCALAPPDATA 'JobManager\OutlookAddin'

function New-RegistryKey([string]$Path) {
    if (Test-Path $Path) { return }
    if ($WhatIfPreference) { Write-Host "What if: create the registry key $Path"; return }
    New-Item -Path $Path -Force | Out-Null
}

function Set-RegistryValue([string]$Path, [string]$Name, $Value, [string]$Type = 'String') {
    if ($WhatIfPreference) { Write-Host "What if: set $Path [$Name] = $Value"; return }
    New-RegistryKey $Path
    if ($Name -eq '(default)') { Set-Item -Path $Path -Value $Value }
    else { New-ItemProperty -Path $Path -Name $Name -Value $Value -PropertyType $Type -Force | Out-Null }
}

if ($WhatIfPreference) {
    Write-Host "What if: build the add-in into $buildOutput"
    Write-Host "What if: copy the add-in to $target"
}
else {
    Write-Host 'Building the add-in...'
    dotnet build $project -c Release --nologo -v quiet
    if ($LASTEXITCODE -ne 0) { throw 'The build failed. Read the build output above.' }

    Write-Host "Copying the add-in to $target..."
    if (-not (Test-Path $target)) { New-Item -ItemType Directory -Path $target -Force | Out-Null }
    try {
        Copy-Item -Path (Join-Path $buildOutput '*') -Destination $target -Recurse -Force
    }
    catch {
        throw ('Outlook uses the installed add-in files. Close Outlook, then run ' +
            "this script again. ($($_.Exception.Message))")
    }
}

$dllSource = Join-Path $buildOutput 'JobManager.OutlookAddin.dll'
$assemblyName = if ($WhatIfPreference -and -not (Test-Path $dllSource)) {
    '<the assembly name of the build>'
}
else {
    [System.Reflection.AssemblyName]::GetAssemblyName($dllSource).FullName
}

$dll = Join-Path $target 'JobManager.OutlookAddin.dll'
# The loader inside Outlook does not decode %XX, so the path stays raw, as
# RegAsm writes it.
$codeBase = 'file:///' + $dll.Replace('\', '/')

if (-not $WhatIfPreference) { Write-Host 'Registering the add-in for the current user...' }
$classKey = "HKCU:\Software\Classes\CLSID\$clsid"
Set-RegistryValue $classKey '(default)' $className
foreach ($key in "$classKey\InprocServer32", "$classKey\InprocServer32\1.0.0.0") {
    Set-RegistryValue $key 'Class' $className
    Set-RegistryValue $key 'Assembly' $assemblyName
    Set-RegistryValue $key 'RuntimeVersion' 'v4.0.30319'
    Set-RegistryValue $key 'CodeBase' $codeBase
}
Set-RegistryValue "$classKey\InprocServer32" '(default)' 'mscoree.dll'
Set-RegistryValue "$classKey\InprocServer32" 'ThreadingModel' 'Both'
Set-RegistryValue "$classKey\ProgId" '(default)' $progId
New-RegistryKey "$classKey\Implemented Categories\{62C8FE65-4EBB-45E7-B440-6E39B2CDBF29}"
Set-RegistryValue "HKCU:\Software\Classes\$progId" '(default)' $className
Set-RegistryValue "HKCU:\Software\Classes\$progId\CLSID" '(default)' $clsid

$addinKey = "HKCU:\Software\Microsoft\Office\Outlook\Addins\$progId"
Set-RegistryValue $addinKey 'LoadBehavior' 3 'DWord'
Set-RegistryValue $addinKey 'FriendlyName' 'Job Manager'
Set-RegistryValue $addinKey 'Description' 'Sends a copy of the selected mail to the Job Manager app.'

# Outlook turns off add-ins that start slowly. The first start of .NET can be
# slow, so this add-in is excluded.
Set-RegistryValue 'HKCU:\Software\Microsoft\Office\16.0\Outlook\Resiliency\DoNotDisableAddinList' $progId 1 'DWord'

Write-Host ''
if ($WhatIfPreference) {
    Write-Host 'This was a test run. Nothing was changed.'
    return
}
Write-Host 'The add-in is installed. Restart Outlook to load it.'
Write-Host ('In Outlook, right-click a mail and select ' +
    '"Job Manager: Attach", or use the Job Manager button on the Home tab.')
