param(
    [string]$GameDir = ""
)

$ErrorActionPreference = "Stop"

function Find-MeteoriteFallGameDir {
    param([string]$ExplicitDir)
    if ($ExplicitDir -and (Test-Path (Join-Path $ExplicitDir "savedata"))) { return $ExplicitDir }
    $candidates = New-Object System.Collections.Generic.List[string]
    $cur = $PSScriptRoot
    for ($i = 0; $i -lt 6; $i++) {
        if (-not $cur) { break }
        $candidates.Add((Join-Path $cur "common\METEORITEFALL\Game"))
        $candidates.Add((Join-Path $cur "steamapps\common\METEORITEFALL\Game"))
        $cur = Split-Path $cur -Parent
    }
    try {
        $regPath = (Get-ItemProperty -Path "HKCU:\Software\Valve\Steam" -ErrorAction SilentlyContinue).SteamPath
        if ($regPath) {
            $sr = $regPath -replace '/', '\'
            $candidates.Add((Join-Path $sr "steamapps\common\METEORITEFALL\Game"))
            $vdf = Join-Path $sr "steamapps\libraryfolders.vdf"
            if (Test-Path $vdf) {
                $txt = Get-Content $vdf -Raw -Encoding UTF8
                foreach ($m in [regex]::Matches($txt, '"path"\s+"([^"]+)"')) {
                    $libPath = $m.Groups[1].Value -replace '\\\\', '\'
                    $candidates.Add((Join-Path $libPath "steamapps\common\METEORITEFALL\Game"))
                }
            }
        }
    } catch {}
    foreach ($c in ($candidates | Select-Object -Unique)) {
        if (Test-Path (Join-Path $c "savedata")) { return $c }
    }
    throw "未找到《落星》存档目录 savedata。"
}

$resolvedDir = Find-MeteoriteFallGameDir -ExplicitDir $GameDir
$saveDir = Join-Path $resolvedDir "savedata"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$dest = Join-Path $PSScriptRoot "save_backups\savedata_$stamp"

New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Path (Join-Path $saveDir "*") -Destination $dest -Recurse -Force
Write-Host "[OK] 存档已备份到：$dest" -ForegroundColor Green
