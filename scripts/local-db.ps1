param(
    [ValidateSet('start','stop','status')][string]$Action = 'start'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $root 'compose.yaml'
switch ($Action) {
    'start' { docker compose -f $compose up -d --wait }
    'stop' { docker compose -f $compose stop }
    'status' { docker compose -f $compose ps }
}
exit $LASTEXITCODE
