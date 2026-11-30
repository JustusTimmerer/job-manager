# Builds the Linux version of Job Manager and starts it in a container with a virtual display.
# The container saves screenshots of the window and the logs in the output folder.
# Needs Podman or Docker. On Windows, Docker Desktop must run.
param(
    [string]$Publish = (Join-Path $PSScriptRoot 'publish'),
    [string]$Out = (Join-Path $PSScriptRoot 'output'),
    [ValidateSet('podman', 'docker')][string]$Engine
)
# No ErrorActionPreference Stop: the container engine writes its progress to stderr. Each step checks
# its exit code instead.
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
# Podman first: Docker Desktop on Linux sees only the folders it shares.
$engine = if ($Engine) { $Engine }
    elseif (Get-Command podman -ErrorAction SilentlyContinue) { 'podman' }
    elseif (Get-Command docker -ErrorAction SilentlyContinue) { 'docker' }
    else { throw 'Podman or Docker is missing. Install one of them.' }

Write-Host 'Building the Linux server...'
dotnet publish (Join-Path $root 'src\JobManager\JobManager.csproj') -c Release -r linux-x64 --self-contained -o $Publish --nologo -v quiet
if ($LASTEXITCODE -ne 0) { throw 'The build failed. Read the build output above.' }

Write-Host 'Building the Linux window program...'
& (Join-Path $root 'shell\build-linux.ps1') -Out $Publish -Engine $engine

New-Item -ItemType Directory -Force $Out | Out-Null
$previousRun = '*.log', '*.png'
foreach ($name in $previousRun) {
    Remove-Item (Join-Path $Out $name) -Force -ErrorAction SilentlyContinue
}

Write-Host 'Building the test container...'
& $engine build -t jm-tauri-shell-linux-test $PSScriptRoot
if ($LASTEXITCODE -ne 0) { throw 'The container build failed.' }

Write-Host 'Starting Job Manager in the container...'
$tools = Join-Path $root 'tools'
# The limits keep the load of the container off the rest of the computer.
$runArguments = @(
    'run', '--rm', '--cpus=2', '--memory=4g',
    '-v', "${Publish}:/app:ro,z",
    '-v', "${tools}:/repo/tools:ro,z",
    '-v', "${Out}:/out:z",
    'jm-tauri-shell-linux-test'
)
& $engine @runArguments
if ($LASTEXITCODE -ne 0) { throw 'The test in the container failed. Read output\app.log.' }

Write-Host "The screenshot is $(Join-Path $Out 'linux-window.png')."
