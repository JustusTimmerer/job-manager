# Builds the shell (the window program) for Linux in a container, because the
# build needs the development files of WebKitGTK. The container is Ubuntu
# 22.04, so the program runs on that system and newer ones. Writes the program
# to -Out as job-manager. Every build first runs rustfmt, clippy, the unit
# tests, and clippy for Windows. Needs Podman or Docker.
param(
    [Parameter(Mandatory)][string]$Out,
    [ValidateSet('podman', 'docker')][string]$Engine
)
# No ErrorActionPreference Stop: the container engine writes its progress to
# stderr. Each step checks its exit code instead.
# Podman first: Docker Desktop on Linux sees only the folders it shares.
$engine = if ($Engine) { $Engine }
    elseif (Get-Command podman -ErrorAction SilentlyContinue) { 'podman' }
    elseif (Get-Command docker -ErrorAction SilentlyContinue) { 'docker' }
    else { throw 'Podman or Docker is missing. Install one of them.' }
$image = 'jm-tauri-shell-build'

Write-Host 'Building the build container...'
& $engine build -q -t $image (Join-Path $PSScriptRoot 'linux') | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The build container could not be built.' }

New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
# Rootful Docker writes as root unless it gets the user. Rootless Podman maps
# the user itself.
$user = if ($engine -eq 'docker' -and $IsLinux) { @('--user', "$(id -u):$(id -g)") }
    elseif ($engine -eq 'podman') { @('--userns=keep-id') }
    else { @() }
$steps = @(
    'cargo fmt --check',
    'cargo clippy --all-targets --locked -- -D warnings',
    'cargo test --locked',
    'cargo clippy --all-targets --locked --target x86_64-pc-windows-msvc -- -D warnings',
    'cargo build --release --locked',
    'cp /build/target/release/job-manager /out/job-manager'
)
# The crates and the build output stay in volumes between the runs.
$runArguments = @(
    'run', '--rm', '--cpus=2', '--memory=4g'
) + $user + @(
    '-e', 'CARGO_TARGET_DIR=/build/target', '-e', 'HOME=/tmp',
    '-v', 'jm-tauri-shell-cargo:/opt/cargo/registry',
    '-v', 'jm-tauri-shell-target:/build/target',
    '-v', "${PSScriptRoot}:/repo/shell:z",
    # The icons of tauri.conf.json.
    '-v', "$(Join-Path $PSScriptRoot '..' 'src' 'JobManager'):/repo/src/JobManager:ro,z",
    '-v', "${Out}:/out:z",
    '-w', '/repo/shell',
    $image, 'sh', '-ec', ($steps -join ' && ')
)
& $engine @runArguments
if ($LASTEXITCODE -ne 0) { throw 'The build of the shell failed. Read the output above.' }
Write-Host "The shell is $(Join-Path $Out 'job-manager')."
