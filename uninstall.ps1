param(
    [string]$GameDir = ""
)

$ErrorActionPreference = "Stop"

function Find-MeteoriteFallGameDir {
    param([string]$ExplicitDir)
    if ($ExplicitDir -and (Test-Path (Join-Path $ExplicitDir "index.html"))) {
        return $ExplicitDir
    }
    $candidates = New-Object System.Collections.Generic.List[string]
    $cur = $PSScriptRoot
    for ($i = 0; $i -lt 6; $i++) {
        if (-not $cur) { break }
        $candidates.Add((Join-Path $cur "common\METEORITEFALL\Game"))
        $candidates.Add((Join-Path $cur "steamapps\common\METEORITEFALL\Game"))
        $cur = Split-Path $cur -Parent
    }
    $steamRoots = @()
    try {
        $regPath = (Get-ItemProperty -Path "HKCU:\Software\Valve\Steam" -ErrorAction SilentlyContinue).SteamPath
        if ($regPath) { $steamRoots += ($regPath -replace '/', '\') }
    } catch {}
    try {
        $regPath2 = (Get-ItemProperty -Path "HKLM:\SOFTWARE\WOW6432Node\Valve\Steam" -ErrorAction SilentlyContinue).InstallPath
        if ($regPath2) { $steamRoots += $regPath2 }
    } catch {}
    foreach ($sr in ($steamRoots | Select-Object -Unique)) {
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
    foreach ($c in ($candidates | Select-Object -Unique)) {
        if ((Test-Path (Join-Path $c "index.html")) -and (Test-Path (Join-Path $c "METEORITEFALL.exe"))) {
            return $c
        }
    }
    $inputPath = Read-Host "请把游戏文件夹 Game（或 METEORITEFALL.exe）拖进此窗口后按回车"
    $inputPath = $inputPath.Trim().Trim('"')
    if (Test-Path $inputPath -PathType Leaf) { $inputPath = Split-Path $inputPath -Parent }
    if (Test-Path (Join-Path $inputPath "Game\index.html")) { $inputPath = Join-Path $inputPath "Game" }
    if (Test-Path (Join-Path $inputPath "index.html")) { return $inputPath }
    throw "未找到游戏目录：$inputPath"
}

$resolvedDir = Find-MeteoriteFallGameDir -ExplicitDir $GameDir
Write-Host "[OK] 已定位游戏目录：$resolvedDir" -ForegroundColor Cyan

$indexFile = Join-Path $resolvedDir "index.html"
$backupFile = Join-Path $resolvedDir "index.html.mf_trainer.bak"
$scriptDst = Join-Path $resolvedDir "mf_trainer.js"

if (Test-Path $backupFile) {
    Copy-Item $backupFile $indexFile -Force
    Remove-Item $backupFile -Force
    Write-Host "[OK] 已从备份还原原版 index.html" -ForegroundColor Green
} elseif (Test-Path $indexFile) {
    $content = [System.IO.File]::ReadAllText($indexFile, [System.Text.Encoding]::UTF8)
    $cleaned = ($content -replace '(?m)\r?\n?<script[^>]*src="mf_trainer\.js"[^>]*></script>\s*', '').TrimEnd()
    [System.IO.File]::WriteAllText($indexFile, $cleaned, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "[OK] 已从 index.html 移除修改器引用" -ForegroundColor Green
}

if (Test-Path $scriptDst) {
    Remove-Item $scriptDst -Force
    Write-Host "[OK] 已删除 $scriptDst" -ForegroundColor Green
}

Write-Host "`n卸载完成！《落星》已恢复为纯净原版状态。" -ForegroundColor Yellow
