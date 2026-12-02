# Packs the Thunderbird add-in into thunderbird/out, for example
# thunderbird/out/send-mail-to-job-manager-1.0.5.0.xpi. An .xpi file is a zip of the
# add-in files. Runs in PowerShell 7 on Windows and Linux, and in Windows
# PowerShell 5.1. Run it from any folder.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$manifestPath = Join-Path $PSScriptRoot 'manifest.json'
$version = (Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json).version
if (-not $version) { throw 'manifest.json has no version.' }

$files = @(
    'manifest.json'
    'background.js'
    'icons/icon16.png'
    'icons/icon32.png'
    'icons/icon48.png'
    'icons/icon128.png'
)

$out = Join-Path $PSScriptRoot 'out'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$xpi = Join-Path $out "send-mail-to-job-manager-$version.xpi"
if (Test-Path -LiteralPath $xpi) { Remove-Item -LiteralPath $xpi -Force }

# Zip entry names always use a forward slash. Thunderbird does not find a file
# whose entry name holds a backslash.
$archive = [System.IO.Compression.ZipFile]::Open($xpi, 'Create')
try {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $archive, (Join-Path $PSScriptRoot '../LICENSE'), 'LICENSE', 'Optimal') | Out-Null
    foreach ($file in $files) {
        $source = Join-Path $PSScriptRoot ($file -split '/' -join [IO.Path]::DirectorySeparatorChar)
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $archive, $source, $file, 'Optimal') | Out-Null
    }
}
finally {
    $archive.Dispose()
}

Write-Host "Packed $xpi"
