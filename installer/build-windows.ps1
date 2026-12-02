# Builds the Windows setup of Job Manager into installer\out, for example
# installer\out\JobManager-Setup-1.0.0.exe. Needs the .NET 10 SDK, Node.js, Rust
# and Inno Setup 6.3 or later, as the README says. Run it from any folder.
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$out = Join-Path $root 'installer\out'
$stage = Join-Path $out 'windows'
$cache = Join-Path $out 'cache'

function Invoke-Step([string]$What, [scriptblock]$Command) {
    Write-Host $What
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "$What failed. Read the output above." }
}

function Find-InnoCompiler {
    $onPath = Get-Command ISCC.exe -ErrorAction SilentlyContinue
    $places = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
        (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe')
    )
    # Chocolatey puts an ISCC.exe launcher on PATH. The compiler's own
    # installation contains the matching license and versioned uninstaller.
    if ($onPath) { $places += $onPath.Source }
    $found = $places | Where-Object {
        (Test-Path -LiteralPath $_ -PathType Leaf) -and
            (Test-Path -LiteralPath (Join-Path (Split-Path $_) 'license.txt') -PathType Leaf)
    } | Select-Object -First 1
    if (-not $found) {
        throw ('Inno Setup 6.3 or later is missing. Install it with ' +
            '"winget install JRSoftware.InnoSetup", then run this ' +
            'script again.')
    }
    # ISCC.exe has no version. The uninstaller of an installed Inno Setup
    # carries the version.
    $uninstaller = Join-Path (Split-Path $found) 'unins000.exe'
    $installed = if (Test-Path -LiteralPath $uninstaller) {
        (Get-Item -LiteralPath $uninstaller).VersionInfo.ProductVersion -as
            [version]
    }
    if ($installed -and $installed -lt [version]'6.3') {
        throw ("Inno Setup $installed is too old. The setup script needs " +
            '6.3 or later. Update it with ' +
            '"winget upgrade JRSoftware.InnoSetup".')
    }
    $found
}

$iscc = Find-InnoCompiler
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    throw ('Rust is missing. Install it with "winget install Rustlang.Rustup", ' +
        'then run this script again.')
}
$project = Join-Path $root 'src\JobManager\JobManager.csproj'
$version = (dotnet msbuild $project -getProperty:Version -nologo | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $version) { throw 'The version could not be read.' }
Write-Host "Version $version"

# Debug symbols and build paths name the folders of the build computer.
$releaseBuild = @('-p:DebugType=none', '-p:DebugSymbols=false',
    '-p:ContinuousIntegrationBuild=true')

if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
New-Item -ItemType Directory -Force $stage, $cache | Out-Null

$appStage = Join-Path $stage 'app'
Invoke-Step 'Building the server...' {
    dotnet publish $project -c Release -r win-x64 --self-contained -o $appStage --nologo -v quiet `
        @releaseBuild
}

# Tauri takes a version of three numbers. The fourth goes into the build
# metadata, which becomes the fourth number of the file version. Rust writes
# the source paths of the crates into the program, so they are shortened.
$shell = Join-Path $root 'shell'
$manifest = Join-Path $shell 'Cargo.toml'
Invoke-Step 'Checking the format of the window program...' {
    cargo fmt --check --manifest-path $manifest
}
Invoke-Step 'Checking the window program with clippy...' {
    cargo clippy --all-targets --locked --manifest-path $manifest -- -D warnings
}
Invoke-Step 'Testing the window program...' {
    cargo test --locked --manifest-path $manifest
}
$numbers = $version.Split('.')
$cargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $env:USERPROFILE '.cargo' }
$callerValues = @{
    TAURI_CONFIG = $env:TAURI_CONFIG
    CARGO_ENCODED_RUSTFLAGS = $env:CARGO_ENCODED_RUSTFLAGS
}
try {
    $env:TAURI_CONFIG = ConvertTo-Json -Compress @{
        version = "$($numbers[0]).$($numbers[1]).$($numbers[2])+$($numbers[3])"
    }
    # The encoded form keeps the spaces of a path, for example of a user name.
    $env:CARGO_ENCODED_RUSTFLAGS = "--remap-path-prefix=$cargoHome=cargo" + [char]0x1f +
        "--remap-path-prefix=$root=job-manager"
    Invoke-Step 'Building the window program...' {
        cargo build --release --locked --manifest-path $manifest
    }
}
finally {
    foreach ($name in $callerValues.Keys) {
        [Environment]::SetEnvironmentVariable($name, $callerValues[$name])
    }
}
Copy-Item -LiteralPath (Join-Path $shell 'target\release\job-manager.exe') `
    -Destination (Join-Path $appStage 'JobManager.exe')

$addinFolder = Join-Path $root 'outlook\JobManager.OutlookAddin'
Invoke-Step 'Building the Outlook add-in...' {
    dotnet build (Join-Path $addinFolder 'JobManager.OutlookAddin.csproj') -c Release --nologo -v quiet `
        @releaseBuild
}
$addinStage = Join-Path $stage 'addin'
New-Item -ItemType Directory -Force $addinStage | Out-Null
Copy-Item -Path (Join-Path $addinFolder 'bin\Release\net48\*') -Destination $addinStage -Recurse
$addinDll = Join-Path $addinStage 'JobManager.OutlookAddin.dll'
$addinAssembly = [System.Reflection.AssemblyName]::GetAssemblyName($addinDll).FullName

Copy-Item -Path (Join-Path $root 'extension') -Destination (Join-Path $stage 'extension') -Recurse
. (Join-Path $PSScriptRoot 'shared/copy-release-licenses.ps1')
Copy-ReleaseLicenses $root $appStage (Join-Path $stage 'licenses')
. (Join-Path $PSScriptRoot 'shared\convert-license.ps1')
$license = Join-Path $stage 'LICENSE.txt'
Write-PlainLicense (Join-Path $root 'LICENSE') $license "`r`n"
$windowsLicenses = Join-Path $stage 'licenses'
Copy-Item -LiteralPath (Join-Path (Split-Path $iscc) 'license.txt') -Destination (Join-Path $windowsLicenses 'Inno-Setup.txt')
$webViewTerms = Join-Path $PSScriptRoot 'windows/WebView2-Runtime-Terms.txt'
Copy-Item -LiteralPath $webViewTerms -Destination $windowsLicenses
$setupLicense = Join-Path $stage 'Setup-License.txt'
$notice = 'Microsoft Edge WebView2 includes Microsoft Defender SmartScreen, which collects and sends information to Microsoft as described at https://aka.ms/privacy and https://learn.microsoft.com/microsoft-edge/privacy-whitepaper#smartscreen. By continuing, you agree to the following terms for the Microsoft component.'
$sections = (Get-Content -Raw -LiteralPath $license), $notice, (Get-Content -Raw -Encoding UTF8 -LiteralPath $webViewTerms)
[IO.File]::WriteAllText($setupLicense, ($sections -join "`r`n`r`n"), [Text.UTF8Encoding]::new($true))
$licenseHash = (Get-FileHash -LiteralPath $setupLicense -Algorithm SHA256).Hash

# Microsoft's Evergreen bootstrapper. Setup runs it only where WebView2 is missing.
$bootstrapper = Join-Path $cache 'MicrosoftEdgeWebview2Setup.exe'
if (-not (Test-Path $bootstrapper)) {
    Write-Host 'Downloading the WebView2 bootstrapper...'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $download = @{
        UseBasicParsing = $true
        Uri = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703'
        OutFile = $bootstrapper
    }
    Invoke-WebRequest @download
}
$microsoft = 'CN=Microsoft Corporation, O=Microsoft Corporation, ' +
    'L=Redmond, S=Washington, C=US'
$signature = Get-AuthenticodeSignature $bootstrapper
$byMicrosoft = $signature.Status -eq 'Valid' -and
    $signature.SignerCertificate.Subject -ceq $microsoft
if (-not $byMicrosoft) {
    Remove-Item -LiteralPath $bootstrapper -Force
    $signer = $signature.SignerCertificate.Subject
    throw ('The WebView2 bootstrapper has no valid signature of Microsoft. ' +
        "It was deleted. Found status $($signature.Status) and signer " +
        "'$signer'. Expected signer '$microsoft'.")
}
Copy-Item -LiteralPath $bootstrapper -Destination $stage

$compile = @(
    "/DAppVersion=$version",
    "/DStageDir=$stage",
    "/DAddinAssemblyName=$addinAssembly",
    "/DLicenseHash=$licenseHash",
    "/DOutputDir=$out",
    (Join-Path $root 'installer\windows\JobManager.iss')
)
Invoke-Step 'Building the setup...' { & $iscc @compile }
$setup = Get-Item -LiteralPath (Join-Path $out "JobManager-Setup-$version.exe")
$info = $setup.VersionInfo
$actual = [version]::new($info.FileMajorPart, $info.FileMinorPart, $info.FileBuildPart, $info.FilePrivatePart)
if ($actual -ne [version]$version) { throw "Expected setup version $version, found $actual." }
Write-Host "The setup is $($setup.FullName)."
