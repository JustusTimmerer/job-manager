# Tests the package that installer\build-deb.ps1 builds, in a clean ubuntu:24.04
# container: apt installs it with its dependencies, Job Manager starts on a virtual
# display and answers, and the data stays after apt removes the package. Needs Podman or Docker.
# With -PreviousPackage, it tests the update instead: apt installs that older package, the
# app saves data, apt installs the new package over it, and the data must still be there.
# No ErrorActionPreference Stop: the container engine writes its progress to stderr. Each step
# checks its exit code instead.
param(
    [string]$PreviousPackage,
    [ValidateSet('podman', 'docker')][string]$Engine
)
# Podman first: Docker Desktop on Linux sees only the folders it shares.
$engine = if ($Engine) { $Engine }
    elseif (Get-Command podman -ErrorAction SilentlyContinue) { 'podman' }
    elseif (Get-Command docker -ErrorAction SilentlyContinue) { 'docker' }
    else { throw 'Podman or Docker is missing. Install one of them.' }
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$out = Join-Path $root 'installer\out'
$scripts = Join-Path $PSScriptRoot 'linux'

$project = Join-Path $root 'src\JobManager\JobManager.csproj'
$version = (dotnet msbuild $project -getProperty:Version -nologo | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $version) { throw 'The version could not be read.' }
$package = Join-Path $out "job-manager_${version}_amd64.deb"
if (-not (Test-Path $package)) { throw "Build the package first: $package is missing." }

$mounts = @('-v', "${out}:/pkg:ro,z", '-v', "${scripts}:/scripts:ro,z")
if ($PreviousPackage) {
    $previous = Get-Item -LiteralPath $PreviousPackage -ErrorAction Stop
    $mounts += @('-v', "$($previous.DirectoryName):/previous:ro,z")
    & $engine run --rm --cpus=2 --memory=4g @mounts ubuntu:24.04 `
        sh /scripts/test-deb-upgrade.sh $previous.Name $version
    if ($LASTEXITCODE -ne 0) { throw 'The update test failed. Read the output above.' }
    return
}

& $engine run --rm --cpus=2 --memory=4g @mounts ubuntu:24.04 sh /scripts/test-deb.sh $version
if ($LASTEXITCODE -ne 0) { throw 'The package test failed. Read the output above.' }
