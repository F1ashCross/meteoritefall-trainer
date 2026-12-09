# 落星 (METEORITEFALL) 内置多功能修改器

![落星内置修改器封面](./preview.png)

专为 Steam 单机 RPG 游戏 **《落星》（METEORITEFALL，AppID: `3324610`）** 打造的游戏内置悬浮修改器。直接对接游戏原生 GameCreator (NW.js) 引擎运行时数据，告别 Cheat Engine 选错子进程、V8 数值编码和 GC 地址漂移的问题。

- **Steam 创意工坊页面**：https://steamcommunity.com/sharedfiles/filedetails/?id=3846587530

---

## 主要功能

### 1. 角色 7 项核心属性实时修改（支持主角与全队）
- **生命值**（当前 / 最大，`hp` / `MaxHP`）
- **灵力值**（当前 / 最大，`sp` / `MaxSP`）
- **破空值**（当前 / 最大，`breach` / `MaxBreach`）
- **饱食度**（`0~100`，`SATIETY`）
- **饱水度**（`0~100`，`WATER`）
- **SAN值**（`0~100`，`SAN`）
- **体力**（`0~100`，内部字段 `COMFORT`）

修改后即时触发游戏原生 `GameBattleAttribute.refreshAttributeEvent()` 与战斗面板刷新，状态栏数值实时同步。

### 2. 快捷开关与常用修改
- **开启锁血（无敌）**：探索与战斗中自动维持全员满血
- **锁定全 7 项**：自动维持全员 7 项核心属性为满值
- **一键全员 / 单人 7 项回满**
- **金币修改**：支持直接改数值或快捷 `+10000`

### 3. 背包 / 仓库物品修改与全图鉴添加
- **当前背包 & 仓库列表**：显示物品中文名与 ID，支持关键词搜索、直接改数量、快捷 `+10` / 设为 `99`（设为 `0` 移除）
- **背包扩容 `+50`**：一键增加背包格子上限
- **全图鉴添加物品**：搜索游戏内全部道具与装备图鉴，输入数量直接添加到背包

---

## 安装与使用

1. 下载本项目（或从 **Releases** 下载最新压缩包并解压）。
2. *（推荐）* 双击 **`备份存档.bat`**，将当前游戏存档备份到 `save_backups/`。
3. 双击 **`安装修改器.bat`**：
   - 自动通过 Steam 注册表与 `libraryfolders.vdf` 扫描全盘 Steam 库，定位 `METEORITEFALL\Game` 目录（如未找到，可直接把 `Game` 文件夹或 `METEORITEFALL.exe` 拖入窗口）。
   - 自动备份原版 `index.html` 为 `index.html.mf_trainer.bak`，复制 `mf_trainer.js` 并注入脚本标签。
4. 启动（或重启）《落星》，进入存档后按键盘 **`F2`** 或点击游戏画面右上角 **`落星修改器 [F2]`** 悬浮球即可展开/隐藏面板（标题栏支持鼠标拖拽）。

---

## 卸载与还原

- 双击 **`卸载修改器.bat`**，脚本会自动从备份恢复原版 `index.html` 并删除 `mf_trainer.js`，游戏 100% 恢复纯净原版。
- 若游戏更新后覆盖了 `index.html`，重新双击一次 **`安装修改器.bat`** 即可恢复使用。

---

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `mf_trainer.js` | 修改器核心脚本（零外部依赖，原生 DOM + GameCreator 运行时 API） |
| `install.ps1` / `安装修改器.bat` | 自动定位 Steam 游戏目录并安装（含原版 `index.html` 备份） |
| `uninstall.ps1` / `卸载修改器.bat` | 一键卸载并还原原版 `index.html` |
| `backup_save.ps1` / `备份存档.bat` | 一键备份 `savedata` 存档目录 |
| `preview.png` | 封面预览图 |

---

## 注意事项

- 本工具仅适用于《落星（METEORITEFALL）》本地单机游玩。
- 修改数值前请务必先备份存档，避免因极端数值引发游戏脚本异常。
- 本项目基于 MIT 协议开源。
