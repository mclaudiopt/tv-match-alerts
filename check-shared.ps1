# check-shared.ps1 - the shared library is one source (shared/) copied into every Shard at build
# time. This checks the copies sitting in the build staging against shared/, so a hand-edited or
# forgotten copy cannot reach the TV. build.ps1 runs it after staging and before packing.
#
#   pwsh -File check-shared.ps1                 # both Shards (build/stage-desporto, build/stage-news)
#   pwsh -File check-shared.ps1 desporto news
#
# Exit codes: 0 = all copies match, 1 = a copy is missing or has drifted.
param([string[]]$Shard = @("desporto", "news"))

$ErrorActionPreference = "Stop"
& node (Join-Path $PSScriptRoot "tools\check-shared.js") @Shard
exit $LASTEXITCODE
