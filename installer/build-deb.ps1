# Builds the Linux package of Job Manager into installer\out, for example
# installer\out\job-manager_1.0.0_amd64.deb. Needs the .NET 10 SDK, Node.js and
# Podman or Docker, as the README says. Run it from any folder.
# No ErrorActionPreference Stop: the container engine writes its progress to stderr. Each step
# checks its exit code instead.
param(
    [ValidateSet('podman', 'docker')][string]$Engine
)
# Podman first: Docker Desktop on Linux sees only the folders it shares.
$engine = if ($Engine) { $Engine }
    elseif (Get-Command podman -ErrorAction SilentlyContinue) { 'podman' }
    elseif (Get-Command docker -ErrorAction SilentlyContinue) { 'docker' }
    else { throw 'Podman or Docker is missing. Install one of them.' }
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$out = Join-Path $root 'installer\out'
$stage = Join-Path $out 'linux'
$scripts = Join-Path $PSScriptRoot 'linux'

$project = Join-Path $root 'src\JobManager\JobManager.csproj'
$version = (dotnet msbuild $project -getProperty:Version -nologo | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $version) { throw 'The version could not be read.' }
Write-Host "Version $version"

if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction Stop }
New-Item -ItemType Directory -Force $stage | Out-Null

Write-Host 'Building the app...'
$appStage = Join-Path $stage 'app'
# Debug symbols and build paths name the folders of the build computer.
dotnet publish $project -c Release -r linux-x64 --self-contained -o $appStage --nologo -v quiet `
    -p:DebugType=none -p:DebugSymbols=false -p:ContinuousIntegrationBuild=true
if ($LASTEXITCODE -ne 0) { throw 'The build failed. Read the build output above.' }
Write-Host 'Building the window program...'
& (Join-Path $root 'shell\build-linux.ps1') -Out $appStage -Engine $engine

$files = [ordered]@{
    'extension' = 'extension'
    'THIRD-PARTY-NOTICES.md' = 'THIRD-PARTY-NOTICES.md'
    'src\JobManager\app.png' = 'icon.png'
}
foreach ($source in $files.Keys) {
    $from = Join-Path $root $source
    $to = Join-Path $stage $files[$source]
    Copy-Item -Path $from -Destination $to -Recurse -ErrorAction Stop
}
. (Join-Path $PSScriptRoot 'shared/copy-release-licenses.ps1')
Copy-ReleaseLicenses $root $appStage (Join-Path $stage 'licenses')
. (Join-Path $PSScriptRoot 'shared\convert-license.ps1')
Write-PlainLicense (Join-Path $root 'LICENSE') (Join-Path $stage 'LICENSE') "`n"

Write-Host 'Building the package in a container...'
$mounts = @('-v', "${stage}:/stage:ro,z", '-v', "${out}:/out:z", '-v', "${scripts}:/scripts:ro,z")
# The digest fixes the image, so a new upload under the same tag cannot change the package.
$image = 'ubuntu:24.04@sha256:fe81560990fae86dc4743202b2cb4d3df98d0bcf949173cecef15ce1127ef852'
& $engine run --rm --cpus=2 --memory=4g @mounts $image sh /scripts/make-deb.sh $version
if ($LASTEXITCODE -ne 0) { throw 'The package build failed. Read the output above.' }
Write-Host "The package is $(Join-Path $out "job-manager_${version}_amd64.deb")."
