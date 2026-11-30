# Starts a separate Job Manager instance for development, with its own port and database.
# It refuses port 47811 and the real data folder, so the real app and its data stay untouched.
# On Windows, it also refuses a data folder on a network path.
# -UiUrl lets the Vite dev server (http://localhost:5173) show and drive this instance.
# -ExePath is the window program (the shell). It starts the server -ServerPath, or the server next
# to itself. Without -ExePath, both are the debug builds of this repository.
# It runs in Windows PowerShell 5.1, and in PowerShell 7 on Windows and Linux.
param(
    [Parameter(Mandatory)][string]$DataDir,
    [int]$Port = 47899,
    [string]$UiUrl,
    [string]$ExePath,
    [string]$ServerPath
)
$ErrorActionPreference = 'Stop'
$onWindows = $env:OS -eq 'Windows_NT'
$exeSuffix = if ($onWindows) { '.exe' } else { '' }
if (-not $ExePath) {
    $ExePath = [IO.Path]::Combine($PSScriptRoot, '..', 'shell', 'target', 'debug', "job-manager$exeSuffix")
    if (-not $ServerPath) {
        $ServerPath = [IO.Path]::Combine($PSScriptRoot, '..', 'src', 'JobManager', 'bin', 'Debug', 'net10.0',
            "JobManager.Server$exeSuffix")
    }
}
if ($Port -eq 47811) { throw "Port 47811 belongs to the real app. Use another port." }

# Short names, junctions, links and subst drives give one folder many spellings.
# The system names the final folder only for a path that exists.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class JobManagerFinalPath
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateFileW(string name, uint access, uint share,
        IntPtr security, uint disposition, uint flags, IntPtr template);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern uint GetFinalPathNameByHandleW(IntPtr handle,
        StringBuilder path, uint size, uint flags);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    [DllImport("libc", SetLastError = true)]
    private static extern IntPtr realpath(string path, IntPtr resolved);

    [DllImport("libc")]
    private static extern void free(IntPtr pointer);

    public static string OnWindows(string path)
    {
        const uint ShareAll = 7, OpenExisting = 3, BackupSemantics = 0x02000000;
        IntPtr handle = CreateFileW(path, 0, ShareAll, IntPtr.Zero,
            OpenExisting, BackupSemantics, IntPtr.Zero);
        if (handle == new IntPtr(-1)) { throw Failure(path); }
        try
        {
            var final = new StringBuilder(1024);
            uint length = GetFinalPathNameByHandleW(handle, final, 1024, 0);
            if (length >= final.Capacity)
            {
                final.Capacity = (int)length + 1;
                length = GetFinalPathNameByHandleW(handle, final, length + 1, 0);
            }
            if (length == 0 || length >= final.Capacity) { throw Failure(path); }
            string name = final.ToString();
            if (name.StartsWith(@"\\?\UNC\", StringComparison.Ordinal))
            {
                return @"\\" + name.Substring(8);
            }
            return name.StartsWith(@"\\?\", StringComparison.Ordinal)
                ? name.Substring(4)
                : name;
        }
        finally
        {
            CloseHandle(handle);
        }
    }

    public static string OnUnix(string path)
    {
        IntPtr final = realpath(path, IntPtr.Zero);
        if (final == IntPtr.Zero) { throw Failure(path); }
        try
        {
            return Marshal.PtrToStringAnsi(final);
        }
        finally
        {
            free(final);
        }
    }

    private static InvalidOperationException Failure(string path)
    {
        return new InvalidOperationException(string.Format(
            "The folder {0} could not be resolved (system error {1}).",
            path, Marshal.GetLastWin32Error()));
    }
}
'@

function Resolve-FinalPath([string]$Path) {
    $existing = $Path
    $missing = @()
    while (-not (Test-Path -LiteralPath $existing)) {
        $parent = [IO.Path]::GetDirectoryName($existing)
        if (-not $parent) {
            throw "No part of $Path exists. Use another folder."
        }
        $missing = @([IO.Path]::GetFileName($existing)) + $missing
        $existing = $parent
    }
    $final = if ($onWindows) { [JobManagerFinalPath]::OnWindows($existing) }
        else { [JobManagerFinalPath]::OnUnix($existing) }
    foreach ($name in $missing) { $final = [IO.Path]::Combine($final, $name) }
    $final
}

# The app finds its real data folder the same way.
$appData = [Environment]::GetFolderPath('LocalApplicationData')
$real = Resolve-FinalPath ([IO.Path]::GetFullPath((Join-Path $appData 'JobManager')))
# .NET resolves a relative path against the start folder of the process, which Set-Location does not change.
$target = [IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DataDir))
$finalTarget = Resolve-FinalPath $target
# A share can lead back to the real data folder under another name.
if ($onWindows -and $finalTarget.StartsWith('\\')) {
    throw "The data folder is on a network path. Use a local folder."
}
$comparison = if ($onWindows) { [StringComparison]::OrdinalIgnoreCase }
    else { [StringComparison]::Ordinal }
if ($finalTarget.StartsWith($real, $comparison)) {
    throw "This is the real data folder. Use another folder."
}
if (-not (Test-Path $ExePath)) { throw "Job Manager was not found at $ExePath. Build it first." }
if ($ServerPath) {
    $ServerPath = [IO.Path]::GetFullPath(
        $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ServerPath))
}
if ($ServerPath -and -not (Test-Path $ServerPath)) {
    throw "The server of Job Manager was not found at $ServerPath. Build it first."
}
New-Item -ItemType Directory -Force -Path $target | Out-Null

$names = 'JOBMANAGER_DATA_DIR', 'JOBMANAGER_PORT', 'JOBMANAGER_UI_URL', 'JOBMANAGER_SERVER_PATH'
$callerValues = @{}
foreach ($name in $names) {
    $callerValues[$name] = [Environment]::GetEnvironmentVariable($name)
}
try {
    $env:JOBMANAGER_DATA_DIR = $target
    $env:JOBMANAGER_PORT = "$Port"
    $env:JOBMANAGER_UI_URL = $UiUrl
    $env:JOBMANAGER_SERVER_PATH = $ServerPath
    $process = Start-Process $ExePath -PassThru
}
finally {
    foreach ($name in $names) {
        [Environment]::SetEnvironmentVariable($name, $callerValues[$name])
    }
}
Start-Sleep -Seconds 4
"Dev instance: pid=$($process.Id) running=$(-not $process.HasExited) url=http://127.0.0.1:$Port data=$target"
"Stop it with: Stop-Process -Id $($process.Id)"
