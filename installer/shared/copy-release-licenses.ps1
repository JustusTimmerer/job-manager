# The runtime packs are selected by dotnet publish and can change with an SDK servicing update.
function Copy-ReleaseLicenses([string]$Root, [string]$AppStage, [string]$Destination) {
    $assets = Get-Content -Raw -LiteralPath (Join-Path $Root 'src/JobManager/obj/project.assets.json') | ConvertFrom-Json
    $deps = Get-Content -Raw -LiteralPath (Join-Path $AppStage 'JobManager.Server.deps.json') | ConvertFrom-Json
    $cacheFolders = $assets.packageFolders.PSObject.Properties.Name
    $packs = @($deps.libraries.PSObject.Properties | Where-Object { $_.Value.type -eq 'runtimepack' })
    if ($packs.Count -ne 2) { throw "Expected .NET and ASP.NET runtime packs, found $($packs.Count)." }
    Copy-Item -LiteralPath (Join-Path $Root 'installer/licenses') -Destination $Destination -Recurse -ErrorAction Stop
    foreach ($pack in $packs) {
        $path = $pack.Name.ToLowerInvariant() -replace '^runtimepack\.', ''
        $source = $cacheFolders | ForEach-Object { Join-Path $_ $path } |
            Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        if (-not $source) { throw "Missing restored package $path." }
        $folder = New-Item -ItemType Directory -Path (Join-Path $Destination ($path -replace '/', '-')) -Force
        foreach ($name in 'LICENSE.txt', 'THIRD-PARTY-NOTICES.txt') {
            $file = Get-ChildItem -LiteralPath $source -File | Where-Object { $_.Name -ieq $name }
            if (-not $file) { throw "Missing $name in $path." }
            Copy-Item -LiteralPath $file.FullName -Destination $folder.FullName -ErrorAction Stop
        }
    }
}
