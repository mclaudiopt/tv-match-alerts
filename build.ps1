# build.ps1 - check the Notification Center, build the Shard bundles, optionally install them.
#
#   pwsh -File build.ps1                          # check + build both Shards
#   pwsh -File build.ps1 -Shard desporto          # only Shard A (Desporto, id match-alerts)
#   pwsh -File build.ps1 -Shard news              # only Shard B (News, id news-alerts)
#   pwsh -File build.ps1 -Install                 # check + build + install (News first, then Desporto)
#   pwsh -File build.ps1 -Install -TvIp <TV-IP>[,<TV-IP>...]   (or set VETRO_TV_IP)
#
# The TVs come from -TvIp or the VETRO_TV_IP environment variable. The Vetro packer is vendored in
# tools/vetro/ (MIT, see tools/vetro/LICENSE) so the build never depends on a clone in %TEMP%.
# Staging lives in build/stage-desporto and build/stage-news and is gitignored; never pack the
# project folder itself (dist/ would then be embedded in the .vplugin).
#
# Staging layout (one decision, the simplest the packer accepts): each Shard is staged flat, with
# its own index.js at the staging root and the shared library in staging/shared/. The Shard sources
# require the library as '../shared/*' (they live one folder down, next to shared/); inside the
# bundle the library ships as './shared/*', so the build rewrites only that prefix in the copied JS
# files. Nothing else in the sources is touched.

param(
    [switch]$Install,
    [string[]]$TvIp = @(),
    [ValidateSet('desporto', 'news', 'all')][string]$Shard = 'all'
)

$ErrorActionPreference = "Stop"
# A TV list on the command line wins; otherwise the environment variable.
if (-not $TvIp -or $TvIp.Count -eq 0) {
    if ($env:VETRO_TV_IP) { $TvIp = @($env:VETRO_TV_IP) } else { Write-Error "No TV address: pass -TvIp <TV-IP> or set VETRO_TV_IP."; exit 1 }
}
$TvIp = @($TvIp | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$root = $PSScriptRoot
$dist = Join-Path $root "dist"
$packer = Join-Path $root "tools\vetro\scripts\vetro-plugin.cjs"
$buildUi = Join-Path $root "tools\build-ui.js"
$checkShared = Join-Path $root "tools\check-shared.js"

function Fail($message) { Write-Error $message; exit 1 }

# One entry per Shard: the source folder, the manifest id, the staging folder and the shipped files.
$shards = @{
    desporto = @{
        folder = "desporto"
        id     = "match-alerts"
        stage  = "build\stage-desporto"
        files  = @("index.js", "providers\espn.js", "providers\af.js", "ui.html", "manifest.json", "README.md", "LICENSE")
    }
    news = @{
        folder = "news"
        id     = "news-alerts"
        stage  = "build\stage-news"
        files  = @("index.js", "news.js", "relevance.js", "newsscene.js", "logos.js", "civscene.js", "wxscene.js", "ui.html", "manifest.json", "README.md", "LICENSE")
    }
}
# News (Shard B, the new id) is built and installed first: it must already be on the TV before the
# old id (match-alerts) is updated, so the migration target exists.
$order = @("news", "desporto")
$names = if ($Shard -eq 'all') { $order } else { @($Shard) }

Write-Host "== Notification Center drift check"
foreach ($ip in $TvIp) {
    & (Join-Path $root "check-nc.ps1") -Tv "${ip}:8099"
    if ($LASTEXITCODE -ne 0) { Fail "Notification Center changed or unreachable on $ip; fix that before packing." }
}

$built = @()
foreach ($name in $names) {
    $s = $shards[$name]
    $shardDir = Join-Path $root $s.folder
    $stage = Join-Path $root $s.stage

    Write-Host "== Build $name ($($s.id))"
    Write-Host "-- Panel (tools/build-ui.js $name)"
    & node $buildUi $name
    if ($LASTEXITCODE -ne 0) { Fail "Panel build failed for $name." }

    Write-Host "-- Clean staging"
    if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $stage | Out-Null
    foreach ($f in $s.files) {
        $src = Join-Path $shardDir $f
        $dst = Join-Path $stage $f
        New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
        if ($f -like "*.js") {
            # Only the shared-library prefix changes: ../shared/ -> ./shared/ (staging is flat).
            $text = [System.IO.File]::ReadAllText($src)
            [System.IO.File]::WriteAllText($dst, $text.Replace("'../shared/", "'./shared/"))
        } else {
            Copy-Item $src $dst
        }
    }
    Write-Host "-- Copy shared library"
    New-Item -ItemType Directory -Force -Path (Join-Path $stage "shared") | Out-Null
    foreach ($f in @("core.js", "scenes.js", "panel-core.css", "panel-core.js")) {
        Copy-Item (Join-Path $root "shared\$f") (Join-Path $stage "shared\$f")
    }

    Write-Host "== check-shared ($name)"
    & node $checkShared $name
    if ($LASTEXITCODE -ne 0) { Fail "check-shared failed for $name." }

    Write-Host "== Vetro check"
    & node $packer check $stage
    if ($LASTEXITCODE -ne 0) { Fail "Vetro check failed for $name." }

    Write-Host "== Vetro pack"
    & node $packer pack $stage $dist
    if ($LASTEXITCODE -ne 0) { Fail "Vetro pack failed for $name." }

    $version = (Get-Content (Join-Path $shardDir "manifest.json") -Raw | ConvertFrom-Json).version
    # Each Shard documents its own version; the old AGENTS/README/MELHORIAS/package check is gone.
    $readme = Get-Content (Join-Path $shardDir "README.md") -Raw
    if ($readme.IndexOf($version) -lt 0) { Fail "$name\README.md does not mention version $version; update it before packing." }
    $bundle = Join-Path $dist "$($s.id)-$version.vplugin"
    if (-not (Test-Path $bundle)) { Fail "Bundle not found: $bundle" }
    $sha = (Get-FileHash $bundle -Algorithm SHA256).Hash.ToLowerInvariant()
    $size = (Get-Item $bundle).Length
    Write-Host "Bundle: $bundle"
    Write-Host "sha256: $sha"
    Write-Host "size: $size bytes"

    # dist/ is gitignored, but old bundles still pile up. Keep the current one and its predecessor.
    $old = Get-ChildItem $dist -Filter "$($s.id)-*.vplugin" | Sort-Object LastWriteTime -Descending | Select-Object -Skip 2
    foreach ($f in $old) { Remove-Item $f.FullName -Force; Write-Host "Removed old bundle: $($f.Name)" }

    $built += @{ name = $name; id = $s.id; version = $version; bundle = $bundle; sha = $sha; size = $size }
}

if ($Install) {
    foreach ($ip in $TvIp) {
        $base = "http://${ip}:8099"
        Write-Host "== Install on $ip"
        foreach ($b in $built) {
            Write-Host "-- $($b.id) $($b.version)"
            # disable -> install -> enable -> verify, by Shard id. A disable of a Shard that is not
            # installed yet (the first News install) is not an error.
            try { $null = Invoke-WebRequest -Uri "$base/plugins/$($b.id)/disable" -Method POST -UseBasicParsing -TimeoutSec 20 } catch { }
            $r = Invoke-WebRequest -Uri "$base/plugins/install" -Method POST -InFile $b.bundle -ContentType "application/octet-stream" -Headers @{ "X-Vetro-Sha256" = $b.sha } -UseBasicParsing -TimeoutSec 60
            $answer = $r.Content | ConvertFrom-Json
            if (-not $answer.ok) { Fail "Install failed on $ip`: $($r.Content)" }
            $null = Invoke-WebRequest -Uri "$base/plugins/$($b.id)/enable" -Method POST -UseBasicParsing -TimeoutSec 20
            $list = (Invoke-WebRequest -Uri "$base/plugins" -UseBasicParsing -TimeoutSec 15).Content | ConvertFrom-Json
            $e = $list.plugins | Where-Object { $_.id -eq $b.id } | Select-Object -First 1
            if (-not $e -or $e.version -ne $b.version -or -not $e.enabled -or $e.state -ne "running" -or $e.errors -ne 0) {
                Fail "TV verification failed on $ip`: $($e | ConvertTo-Json -Compress)"
            }
            Write-Host "TV OK: $ip $($e.id) $($e.version) enabled=$($e.enabled) state=$($e.state) errors=$($e.errors)"
        }
    }
}
