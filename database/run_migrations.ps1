<#
.SYNOPSIS
    Chạy toàn bộ PostgreSQL migrations (và seed tùy chọn) cho English Center V3.
.EXAMPLE
    .\run_migrations.ps1 -DatabaseUrl "postgresql://postgres:postgres@localhost:5432/english_center_v3" -Seed
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$DatabaseUrl,

    [switch]$Seed
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$migrationsDir = Join-Path $scriptDir 'migrations'
$seedFile = Join-Path $scriptDir 'seed\001_seed_core_data.sql'

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
    throw 'Không tìm thấy lệnh psql trong PATH. Hãy cài PostgreSQL Client hoặc thêm thư mục bin của PostgreSQL vào PATH.'
}

$files = Get-ChildItem -Path $migrationsDir -Filter '*.sql' | Sort-Object Name

foreach ($file in $files) {
    $name = $file.Name
    if ($name -eq '001_extensions_and_helpers.sql') {
        Write-Host "Applying $name..." -ForegroundColor Cyan
        psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $file.FullName
        if ($LASTEXITCODE -ne 0) { throw "Migration failed: $name" }
        psql $DatabaseUrl -v ON_ERROR_STOP=1 -c "INSERT INTO _migrations (filename) VALUES ('$name') ON CONFLICT (filename) DO NOTHING;"
        continue
    }

    $already = psql $DatabaseUrl -tAc "SELECT 1 FROM _migrations WHERE filename = '$name';"
    if ($LASTEXITCODE -ne 0) { throw "Cannot query _migrations table." }
    if ($already.Trim() -eq '1') {
        Write-Host "Skipping $name (already applied)." -ForegroundColor DarkGray
        continue
    }

    Write-Host "Applying $name..." -ForegroundColor Cyan
    psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $file.FullName
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $name" }
    psql $DatabaseUrl -v ON_ERROR_STOP=1 -c "INSERT INTO _migrations (filename) VALUES ('$name');"
    if ($LASTEXITCODE -ne 0) { throw "Failed to record migration: $name" }
}

if ($Seed) {
    Write-Host 'Running seed: 001_seed_core_data.sql...' -ForegroundColor Green
    psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $seedFile
    if ($LASTEXITCODE -ne 0) { throw 'Seed failed.' }
}

Write-Host 'Database migrations completed successfully!' -ForegroundColor Green
