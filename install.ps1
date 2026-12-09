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

    # 1. 若位于 steamapps\workshop\content\3324610\<id>\，通过相对路径定位同库 common 目录
    $cur = $PSScriptRoot
    for ($i = 0; $i -lt 6; $i++) {
        if (-not $cur) { break }
        $candidates.Add((Join-Path $cur "common\METEORITEFALL\Game"))
        $candidates.Add((Join-Path $cur "steamapps\common\METEORITEFALL\Game"))
        $cur = Split-Path $cur -Parent
    }

    # 2. 读取 Steam 注册表与 libraryfolders.vdf 扫描所有 Steam 库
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

    # 3. 常见盘符兜底扫描
    foreach ($drive in (Get-PSDrive -PSProvider FileSystem | Select-Object -ExpandProperty Root)) {
        $candidates.Add((Join-Path $drive "Steam\steamapps\common\METEORITEFALL\Game"))
        $candidates.Add((Join-Path $drive "SteamLibrary\steamapps\common\METEORITEFALL\Game"))
        $candidates.Add((Join-Path $drive "Program Files (x86)\Steam\steamapps\common\METEORITEFALL\Game"))
    }

    foreach ($c in ($candidates | Select-Object -Unique)) {
        if ((Test-Path (Join-Path $c "index.html")) -and (Test-Path (Join-Path $c "METEORITEFALL.exe"))) {
            return $c
        }
    }

    # 4. 手动输入或拖拽兜底
    Write-Host "[提示] 未能自动定位《落星》安装目录。" -ForegroundColor Yellow
    $inputPath = Read-Host "请把游戏文件夹 Game（或 METEORITEFALL.exe）拖进此窗口后按回车"
    $inputPath = $inputPath.Trim().Trim('"')
    if (Test-Path $inputPath -PathType Leaf) {
        $inputPath = Split-Path $inputPath -Parent
    }
    if (Test-Path (Join-Path $inputPath "Game\index.html")) {
        $inputPath = Join-Path $inputPath "Game"
    }
    if (Test-Path (Join-Path $inputPath "index.html")) {
        return $inputPath
    }
    throw "无效的游戏目录，未找到 index.html：$inputPath"
}

$resolvedDir = Find-MeteoriteFallGameDir -ExplicitDir $GameDir
Write-Host "[OK] 已定位游戏目录：$resolvedDir" -ForegroundColor Cyan

$scriptSrc = Join-Path $PSScriptRoot "mf_trainer.js"
$indexFile = Join-Path $resolvedDir "index.html"
$backupFile = Join-Path $resolvedDir "index.html.mf_trainer.bak"
$scriptDst = Join-Path $resolvedDir "mf_trainer.js"

if (-not (Test-Path $scriptSrc)) {
    throw "缺少核心文件：$scriptSrc"
}

if (-not (Test-Path $backupFile)) {
    Copy-Item $indexFile $backupFile -Force
    Write-Host "[OK] 已备份原版 index.html -> $backupFile" -ForegroundColor Green
}

Copy-Item $scriptSrc $scriptDst -Force
Write-Host "[OK] 已复制修改器脚本 -> $scriptDst" -ForegroundColor Green

$content = [System.IO.File]::ReadAllText($indexFile, [System.Text.Encoding]::UTF8)
$injectTag = '<script type="text/javascript" src="mf_trainer.js"></script>'

if ($content -notmatch 'src="mf_trainer\.js"') {
    $newContent = $content.TrimEnd() + "`r`n" + $injectTag
    [System.IO.File]::WriteAllText($indexFile, $newContent, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "[OK] 已将修改器注入 index.html" -ForegroundColor Green
} else {
    Write-Host "[INFO] index.html 已存在修改器引用，已更新 mf_trainer.js 为最新版本" -ForegroundColor Cyan
}

Write-Host "`n==========================================" -ForegroundColor Yellow
Write-Host " 安装完成！启动（或重启）《落星》后：" -ForegroundColor Yellow
Write-Host " 按键盘 [F2] 或点击右上角悬浮球打开修改器。" -ForegroundColor Yellow
Write-Host "==========================================" -ForegroundColor Yellow
