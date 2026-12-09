/**
 * 落星 (METEORITEFALL) 内置修改器
 * 快捷键 F2 或点击右上角悬浮球打开/隐藏面板
 * 功能：生命值/灵力值/破空值/饱食度/饱水度/SAN值/体力修改与锁定、金币修改、背包/仓库物品数量修改、全图鉴添加物品
 */
(function () {
  if (window.__MF_TRAINER_LOADED__) return;
  window.__MF_TRAINER_LOADED__ = true;

  var STATE = {
    open: false,
    activeTab: 'hp', // 'hp' | 'bag' | 'catalog'
    bagSource: 'package', // 'package' | 'storage'
    catalogType: 'item', // 'item' | 'equip'
    godMode: false, // 锁定生命值
    lockAllStats: false, // 锁定全部7项属性满值
    searchBag: '',
    searchCatalog: '',
    addQty: 10,
    catalogCache: { item: null, equip: null },
    toastTimer: null,
  };

  // ==================== 游戏数据访问层 ====================

  function isGameReady() {
    try {
      return !!(
        typeof Game !== 'undefined' &&
        Game.player &&
        Game.player.data &&
        Array.isArray(Game.player.data.party)
      );
    } catch (e) {
      return false;
    }
  }

  function getActorDisplayName(actor, idx) {
    if (!actor) return '角色 #' + (idx + 1);
    try {
      if (
        typeof GameBattlePerformanceController !== 'undefined' &&
        actor.id === GameBattlePerformanceController.ACTOR_PLAYER &&
        Game.player &&
        Game.player.variable &&
        typeof Game.player.variable.getString === 'function'
      ) {
        var customName = Game.player.variable.getString(2);
        if (customName) return customName + ' (主角)';
      }
    } catch (e) {}
    return actor.name || ('角色 #' + (actor.id || idx + 1));
  }

  function getPartyActors() {
    if (!isGameReady()) return [];
    var party = Game.player.data.party || [];
    var list = [];
    for (var i = 0; i < party.length; i++) {
      var ds = party[i];
      if (ds && ds.actor) {
        list.push({
          index: i,
          ds: ds,
          actor: ds.actor,
          name: getActorDisplayName(ds.actor, i),
        });
      }
    }
    return list;
  }

  function getBattlePlayerActors() {
    var list = [];
    try {
      if (
        typeof GameBattleHelper !== 'undefined' &&
        GameBattleHelper.isInBattle &&
        typeof GameBattle !== 'undefined' &&
        Array.isArray(GameBattle.playerBattlers)
      ) {
        for (var i = 0; i < GameBattle.playerBattlers.length; i++) {
          var b = GameBattle.playerBattlers[i];
          if (b && b.actor) list.push({ index: i, battler: b, actor: b.actor });
        }
      }
    } catch (e) {}
    return list;
  }

  function refreshGameHud(actor) {
    try {
      if (typeof GameBattleAttribute !== 'undefined') {
        if (actor && typeof GameBattleAttribute.actorAttributeChangeToVar === 'function') {
          GameBattleAttribute.actorAttributeChangeToVar(actor);
        }
        if (typeof GameBattleAttribute.refreshAttributeEvent === 'function') {
          GameBattleAttribute.refreshAttributeEvent();
        }
      }
    } catch (e) {}

    // 同步战斗中可能存在的 battler 引用并刷新战斗面板
    try {
      var battlers = getBattlePlayerActors();
      for (var i = 0; i < battlers.length; i++) {
        var b = battlers[i];
        if (actor && b.actor && b.actor !== actor && b.actor.id === actor.id) {
          b.actor.MaxHP = actor.MaxHP;
          b.actor.hp = actor.hp;
          b.actor.MaxSP = actor.MaxSP;
          b.actor.sp = actor.sp;
          if (typeof actor.MaxBreach === 'number') b.actor.MaxBreach = actor.MaxBreach;
          if (typeof actor.breach === 'number') b.actor.breach = actor.breach;
          if (typeof actor.SATIETY === 'number') b.actor.SATIETY = actor.SATIETY;
          if (typeof actor.WATER === 'number') b.actor.WATER = actor.WATER;
          if (typeof actor.SAN === 'number') b.actor.SAN = actor.SAN;
          if (typeof actor.COMFORT === 'number') b.actor.COMFORT = actor.COMFORT;
        }
        if (
          typeof GameBattle !== 'undefined' &&
          GameBattle.battleUI &&
          typeof GameBattle.battleUI.refreshActorPanel === 'function'
        ) {
          GameBattle.battleUI.refreshActorPanel(b.index);
        }
      }
    } catch (e) {}
  }

  function applyActorStats(actor, vals) {
    if (!actor || !vals) return;

    // 1. 生命值 (hp / MaxHP)
    if (typeof vals.MaxHP === 'number' && !isNaN(vals.MaxHP) && vals.MaxHP > 0) {
      actor.MaxHP = Math.floor(vals.MaxHP);
    }
    if (typeof vals.hp === 'number' && !isNaN(vals.hp)) {
      var hp = Math.max(0, Math.floor(vals.hp));
      if (typeof actor.MaxHP === 'number' && hp > actor.MaxHP) actor.MaxHP = hp;
      actor.hp = hp;
    }

    // 2. 灵力值 (sp / MaxSP)
    if (typeof vals.MaxSP === 'number' && !isNaN(vals.MaxSP) && vals.MaxSP >= 0) {
      actor.MaxSP = Math.floor(vals.MaxSP);
    }
    if (typeof vals.sp === 'number' && !isNaN(vals.sp)) {
      var sp = Math.max(0, Math.floor(vals.sp));
      if (typeof actor.MaxSP === 'number' && sp > actor.MaxSP) actor.MaxSP = sp;
      actor.sp = sp;
    }

    // 3. 破空值 (breach / MaxBreach)
    if (typeof vals.MaxBreach === 'number' && !isNaN(vals.MaxBreach) && vals.MaxBreach >= 0) {
      actor.MaxBreach = Math.floor(vals.MaxBreach);
    }
    if (typeof vals.breach === 'number' && !isNaN(vals.breach)) {
      var br = Math.max(0, Math.floor(vals.breach));
      if (typeof actor.MaxBreach === 'number' && br > actor.MaxBreach) actor.MaxBreach = br;
      actor.breach = br;
    }

    // 4. 饱食度 (SATIETY, 0-100)
    if (typeof vals.SATIETY === 'number' && !isNaN(vals.SATIETY)) {
      actor.SATIETY = Math.max(0, Math.min(100, Math.floor(vals.SATIETY)));
    }

    // 5. 饱水度 (WATER, 0-100)
    if (typeof vals.WATER === 'number' && !isNaN(vals.WATER)) {
      actor.WATER = Math.max(0, Math.min(100, Math.floor(vals.WATER)));
    }

    // 6. SAN值 (SAN, 0-100)
    if (typeof vals.SAN === 'number' && !isNaN(vals.SAN)) {
      actor.SAN = Math.max(0, Math.min(100, Math.floor(vals.SAN)));
    }

    // 7. 体力 (COMFORT, 0-100)
    if (typeof vals.COMFORT === 'number' && !isNaN(vals.COMFORT)) {
      actor.COMFORT = Math.max(0, Math.min(100, Math.floor(vals.COMFORT)));
    }

    refreshGameHud(actor);
  }

  function fillActorAllStats(actor) {
    if (!actor) return;
    if (typeof actor.MaxHP === 'number') actor.hp = actor.MaxHP;
    if (typeof actor.MaxSP === 'number') actor.sp = actor.MaxSP;
    if (typeof actor.MaxBreach === 'number') actor.breach = actor.MaxBreach;
    if (typeof actor.SATIETY === 'number') actor.SATIETY = 100;
    if (typeof actor.WATER === 'number') actor.WATER = 100;
    if (typeof actor.SAN === 'number') actor.SAN = 100;
    if (typeof actor.COMFORT === 'number') actor.COMFORT = 100;
    refreshGameHud(actor);
  }

  function healAllParty(fullStatus) {
    var actors = getPartyActors();
    for (var i = 0; i < actors.length; i++) {
      var a = actors[i].actor;
      if (fullStatus) {
        fillActorAllStats(a);
      } else {
        if (typeof a.MaxHP === 'number') a.hp = a.MaxHP;
        refreshGameHud(a);
      }
    }
    var battlers = getBattlePlayerActors();
    for (var j = 0; j < battlers.length; j++) {
      var ba = battlers[j].actor;
      if (!ba) continue;
      if (typeof ba.MaxHP === 'number') ba.hp = ba.MaxHP;
      if (fullStatus) {
        if (typeof ba.MaxSP === 'number') ba.sp = ba.MaxSP;
        if (typeof ba.MaxBreach === 'number') ba.breach = ba.MaxBreach;
        if (typeof ba.SATIETY === 'number') ba.SATIETY = 100;
        if (typeof ba.WATER === 'number') ba.WATER = 100;
        if (typeof ba.SAN === 'number') ba.SAN = 100;
        if (typeof ba.COMFORT === 'number') ba.COMFORT = 100;
      }
    }
  }

  function getItemName(obj, isEquip) {
    if (!obj) return '未知物品';
    try {
      if (
        typeof GameStringDataHelper !== 'undefined' &&
        typeof GameStringDataHelper.getItemNameByDS === 'function'
      ) {
        var name = GameStringDataHelper.getItemNameByDS(
          obj,
          isEquip ? 'equip' : 'item'
        );
        if (name) return name;
      }
    } catch (e) {}
    return obj.name || ('ID:' + obj.id);
  }

  function getBagList(source) {
    if (!isGameReady()) return [];
    var raw =
      source === 'storage'
        ? Game.player.data.storageList
        : Game.player.data.package;
    if (!Array.isArray(raw)) return [];
    var items = [];
    for (var i = 0; i < raw.length; i++) {
      var slot = raw[i];
      if (!slot) continue;
      var isEquip = !!slot.isEquip;
      var obj = isEquip ? slot.equip : slot.item;
      if (!obj) continue;
      items.push({
        index: i,
        id: obj.id,
        isEquip: isEquip,
        name: getItemName(obj, isEquip),
        number: typeof slot.number === 'number' ? slot.number : 1,
        slot: slot,
      });
    }
    return items;
  }

  function notifyBagChanged(itemId, isEquip) {
    try {
      if (typeof GamePackageHelper !== 'undefined') {
        if (
          itemId !== undefined &&
          typeof GamePackageHelper.updatePlayerItemMap === 'function'
        ) {
          GamePackageHelper.updatePlayerItemMap(itemId, !!isEquip);
        }
        if (typeof GamePackageHelper.dispatchItemChangeEventPublic === 'function') {
          GamePackageHelper.dispatchItemChangeEventPublic();
        }
      }
      if (
        typeof EventUtils !== 'undefined' &&
        typeof ProjectPlayer !== 'undefined' &&
        ProjectPlayer.EVENT_CHANGE_ITEM_NUMBER
      ) {
        EventUtils.happen(ProjectPlayer, ProjectPlayer.EVENT_CHANGE_ITEM_NUMBER);
      }
    } catch (e) {}
  }

  function setBagSlotNumber(source, slotIndex, newNum) {
    if (!isGameReady()) return false;
    var raw =
      source === 'storage'
        ? Game.player.data.storageList
        : Game.player.data.package;
    if (!Array.isArray(raw) || slotIndex < 0 || slotIndex >= raw.length) {
      return false;
    }
    var slot = raw[slotIndex];
    if (!slot) return false;
    var isEquip = !!slot.isEquip;
    var obj = isEquip ? slot.equip : slot.item;
    var id = obj ? obj.id : undefined;
    var val = Math.max(0, Math.floor(Number(newNum)));
    if (isNaN(val)) return false;

    if (val === 0) {
      raw.splice(slotIndex, 1);
    } else {
      slot.number = val;
    }
    notifyBagChanged(id, isEquip);
    return true;
  }

  function getCatalog(type) {
    if (STATE.catalogCache[type]) return STATE.catalogCache[type];
    var list = [];
    try {
      if (typeof GameData === 'undefined') return list;
      var moduleId =
        type === 'equip'
          ? (typeof CustomGameAPI !== 'undefined' &&
              CustomGameAPI.PLUGIN_MODULE_TYPE_EQUIP) ||
            9
          : (typeof CustomGameAPI !== 'undefined' &&
              CustomGameAPI.PLUGIN_MODULE_TYPE_ITEM) ||
            1;
      var len =
        typeof GameData.getLength === 'function'
          ? GameData.getLength(moduleId)
          : 2000;
      if (!len || len < 1) len = 2000;
      for (var id = 1; id <= len; id++) {
        var data = GameData.getModuleData(moduleId, id);
        if (!data) continue;
        var name = getItemName(data, type === 'equip');
        if (!name || name === '不用了' || name.trim() === '') continue;
        list.push({
          id: id,
          name: name,
          isEquip: type === 'equip',
          intro: data.intro || '',
        });
      }
      if (list.length > 0) STATE.catalogCache[type] = list;
    } catch (e) {}
    return list;
  }

  function addItemToBag(itemId, isEquip, qty) {
    if (!isGameReady()) return { ok: false, msg: '游戏尚未进入存档' };
    var n = Math.max(1, Math.floor(Number(qty) || 1));
    try {
      if (!isEquip && Array.isArray(Game.player.data.package)) {
        for (var i = 0; i < Game.player.data.package.length; i++) {
          var s = Game.player.data.package[i];
          if (s && !s.isEquip && s.item && s.item.id === itemId) {
            s.number = (s.number || 0) + n;
            notifyBagChanged(itemId, false);
            return { ok: true, msg: '已为背包中现有物品 +' + n };
          }
        }
      }
      if (
        typeof ProjectPlayer !== 'undefined' &&
        typeof ProjectPlayer.changeItemNumber === 'function'
      ) {
        var res = ProjectPlayer.changeItemNumber(
          itemId,
          n,
          !!isEquip,
          true,
          false,
          0
        );
        if (res !== false) {
          return { ok: true, msg: '已添加 ' + n + ' 个到背包' };
        }
        return {
          ok: false,
          msg: '添加失败（可能是背包已满，请先在背包页点“扩容+50”）',
        };
      }
    } catch (e) {
      return { ok: false, msg: '添加异常：' + e.message };
    }
    return { ok: false, msg: '未找到游戏物品 API' };
  }

  function setGold(newGold) {
    if (!isGameReady()) return false;
    var val = Math.max(0, Math.floor(Number(newGold)));
    if (isNaN(val)) return false;
    var cur = Number(Game.player.data.gold || 0);
    var diff = val - cur;
    try {
      if (
        typeof ProjectPlayer !== 'undefined' &&
        typeof ProjectPlayer.increaseGold === 'function'
      ) {
        ProjectPlayer.increaseGold(diff, true);
      } else {
        Game.player.data.gold = val;
      }
      return true;
    } catch (e) {
      Game.player.data.gold = val;
      return true;
    }
  }

  // ==================== 定时锁定循环 ====================

  setInterval(function () {
    if ((!STATE.godMode && !STATE.lockAllStats) || !isGameReady()) return;
    try {
      var changed = false;
      var party = Game.player.data.party || [];
      for (var i = 0; i < party.length; i++) {
        var a = party[i] && party[i].actor;
        if (!a) continue;
        if ((STATE.godMode || STATE.lockAllStats) && typeof a.MaxHP === 'number' && a.MaxHP > 0 && a.hp < a.MaxHP) {
          a.hp = a.MaxHP;
          changed = true;
        }
        if (STATE.lockAllStats) {
          if (typeof a.MaxSP === 'number' && a.sp < a.MaxSP) { a.sp = a.MaxSP; changed = true; }
          if (typeof a.MaxBreach === 'number' && a.breach < a.MaxBreach) { a.breach = a.MaxBreach; changed = true; }
          if (typeof a.SATIETY === 'number' && a.SATIETY < 100) { a.SATIETY = 100; changed = true; }
          if (typeof a.WATER === 'number' && a.WATER < 100) { a.WATER = 100; changed = true; }
          if (typeof a.SAN === 'number' && a.SAN < 100) { a.SAN = 100; changed = true; }
          if (typeof a.COMFORT === 'number' && a.COMFORT < 100) { a.COMFORT = 100; changed = true; }
        }
        if (changed) refreshGameHud(a);
      }

      var battlers = getBattlePlayerActors();
      for (var j = 0; j < battlers.length; j++) {
        var ba = battlers[j].actor;
        if (!ba) continue;
        var bChanged = false;
        if ((STATE.godMode || STATE.lockAllStats) && typeof ba.MaxHP === 'number' && ba.MaxHP > 0 && ba.hp < ba.MaxHP) {
          ba.hp = ba.MaxHP;
          bChanged = true;
        }
        if (STATE.lockAllStats) {
          if (typeof ba.MaxSP === 'number' && ba.sp < ba.MaxSP) { ba.sp = ba.MaxSP; bChanged = true; }
          if (typeof ba.MaxBreach === 'number' && ba.breach < ba.MaxBreach) { ba.breach = ba.MaxBreach; bChanged = true; }
        }
        if (
          bChanged &&
          typeof GameBattle !== 'undefined' &&
          GameBattle.battleUI &&
          typeof GameBattle.battleUI.refreshActorPanel === 'function'
        ) {
          GameBattle.battleUI.refreshActorPanel(battlers[j].index);
        }
      }
    } catch (e) {}
  }, 250);

  // ==================== UI 样式与渲染 ====================

  function injectStyles() {
    var style = document.createElement('style');
    style.id = 'mf-trainer-style';
    style.textContent = [
      '#mf-trainer-root { position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647; font-family: "Microsoft YaHei", "PingFang SC", sans-serif; font-size: 13px; color: #e8eef8; user-select: none; }',
      '#mf-trainer-root * { box-sizing: border-box; }',
      '#mf-fab { position: fixed; top: 14px; right: 16px; background: rgba(18, 24, 38, 0.86); border: 1px solid rgba(99, 179, 237, 0.55); color: #90cdf4; padding: 6px 12px; border-radius: 999px; cursor: pointer; font-weight: 600; font-size: 12px; box-shadow: 0 4px 14px rgba(0,0,0,0.45); backdrop-filter: blur(6px); transition: transform .15s, background .15s; white-space: nowrap; }',
      '#mf-fab:hover { background: rgba(30, 41, 66, 0.96); color: #fff; transform: translateY(-1px); }',
      '#mf-fab.god-on { border-color: #f6ad55; color: #fbd38d; box-shadow: 0 0 12px rgba(246, 173, 85, 0.45); }',
      '#mf-panel { position: fixed; top: 54px; right: 16px; width: 490px; max-width: calc(100vw - 24px); max-height: calc(100vh - 72px); display: none; flex-direction: column; background: rgba(15, 20, 32, 0.96); border: 1px solid rgba(99, 179, 237, 0.45); border-radius: 12px; box-shadow: 0 14px 40px rgba(0, 0, 0, 0.72); backdrop-filter: blur(10px); overflow: hidden; }',
      '#mf-panel.open { display: flex; }',
      '#mf-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: linear-gradient(90deg, rgba(29, 53, 87, 0.92), rgba(20, 30, 48, 0.92)); border-bottom: 1px solid rgba(255,255,255,0.08); cursor: move; }',
      '#mf-title { font-weight: 700; font-size: 14px; color: #90cdf4; display: flex; align-items: center; gap: 8px; }',
      '#mf-header-btns { display: flex; gap: 6px; }',
      '.mf-icon-btn { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); color: #cbd5e0; border-radius: 6px; padding: 3px 8px; cursor: pointer; font-size: 12px; }',
      '.mf-icon-btn:hover { background: rgba(255,255,255,0.18); color: #fff; }',
      '#mf-tabs { display: flex; background: rgba(10, 14, 24, 0.8); border-bottom: 1px solid rgba(255,255,255,0.08); }',
      '.mf-tab { flex: 1; padding: 9px 6px; text-align: center; cursor: pointer; color: #94a3b8; font-weight: 600; border-bottom: 2px solid transparent; transition: all .15s; }',
      '.mf-tab:hover { color: #e2e8f0; background: rgba(255,255,255,0.03); }',
      '.mf-tab.active { color: #63b3ed; border-bottom-color: #63b3ed; background: rgba(99, 179, 237, 0.08); }',
      '#mf-body { padding: 12px; overflow-y: auto; flex: 1; }',
      '#mf-body::-webkit-scrollbar { width: 6px; }',
      '#mf-body::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.35); border-radius: 3px; }',
      '.mf-card { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 10px; margin-bottom: 10px; }',
      '.mf-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.mf-row-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }',
      '.mf-btn { background: #2b6cb0; border: 1px solid rgba(144, 205, 244, 0.35); color: #fff; border-radius: 6px; padding: 5px 10px; cursor: pointer; font-size: 12px; font-weight: 600; transition: background .15s; }',
      '.mf-btn:hover { background: #3182ce; }',
      '.mf-btn-sm { padding: 3px 8px; font-size: 11px; }',
      '.mf-btn-green { background: #2f855a; border-color: rgba(154, 230, 180, 0.35); }',
      '.mf-btn-green:hover { background: #38a169; }',
      '.mf-btn-orange { background: #c05621; border-color: rgba(251, 211, 141, 0.45); }',
      '.mf-btn-orange:hover { background: #dd6b20; }',
      '.mf-btn-purple { background: #6b46c1; border-color: rgba(214, 188, 250, 0.4); }',
      '.mf-btn-purple:hover { background: #805ad5; }',
      '.mf-btn-gray { background: rgba(255,255,255,0.09); border-color: rgba(255,255,255,0.14); color: #e2e8f0; }',
      '.mf-btn-gray:hover { background: rgba(255,255,255,0.18); }',
      '.mf-input { background: rgba(0, 0, 0, 0.45); border: 1px solid rgba(148, 163, 184, 0.35); color: #fff; border-radius: 5px; padding: 3px 6px; font-size: 12px; outline: none; user-select: text; }',
      '.mf-input:focus { border-color: #63b3ed; }',
      '.mf-input-num { width: 68px; text-align: right; }',
      '.mf-input-search { flex: 1; min-width: 140px; }',
      '.mf-stat-row { display: grid; grid-template-columns: 62px 1fr auto; align-items: center; gap: 8px; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.04); }',
      '.mf-stat-row:last-child { border-bottom: none; }',
      '.mf-stat-label { font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap; }',
      '.mf-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0; }',
      '.mf-bar { width: 100%; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; }',
      '.mf-bar-fill { height: 100%; border-radius: 3px; transition: width .18s; }',
      '.mf-stat-inputs { display: flex; align-items: center; gap: 4px; }',
      '.mf-slash { color: #64748b; font-size: 12px; }',
      '.mf-cap { width: 68px; text-align: left; color: #94a3b8; font-size: 12px; padding-left: 4px; }',
      '.mf-tag { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: rgba(99, 179, 237, 0.18); color: #90cdf4; }',
      '.mf-tag-equip { background: rgba(237, 137, 54, 0.22); color: #fbd38d; }',
      '.mf-item-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 8px; border-bottom: 1px solid rgba(255,255,255,0.06); }',
      '.mf-item-row:last-child { border-bottom: none; }',
      '.mf-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }',
      '.mf-muted { color: #94a3b8; font-size: 11px; }',
      '.mf-empty { text-align: center; padding: 26px 12px; color: #94a3b8; line-height: 1.7; }',
      '.mf-subtabs { display: flex; gap: 6px; margin-bottom: 8px; }',
      '.mf-subtab { padding: 4px 10px; border-radius: 6px; background: rgba(255,255,255,0.06); color: #94a3b8; cursor: pointer; font-size: 12px; }',
      '.mf-subtab.active { background: rgba(99, 179, 237, 0.22); color: #90cdf4; font-weight: 600; }',
      '#mf-toast { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); background: rgba(16, 185, 129, 0.94); color: #fff; padding: 7px 16px; border-radius: 8px; font-size: 12px; font-weight: 600; box-shadow: 0 6px 20px rgba(0,0,0,0.45); display: none; pointer-events: none; z-index: 2147483647; }',
      '#mf-toast.err { background: rgba(220, 38, 38, 0.94); }',
    ].join('\n');
    document.head.appendChild(style);
  }

  function showToast(msg, isErr) {
    var el = document.getElementById('mf-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = isErr ? 'err' : '';
    el.style.display = 'block';
    if (STATE.toastTimer) clearTimeout(STATE.toastTimer);
    STATE.toastTimer = setTimeout(function () {
      el.style.display = 'none';
    }, 2200);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateFabStatus() {
    var fab = document.getElementById('mf-fab');
    if (!fab) return;
    if (STATE.lockAllStats) {
      fab.textContent = '落星修改器 [F2] · 全状态锁定中';
      fab.className = 'god-on';
    } else if (STATE.godMode) {
      fab.textContent = '落星修改器 [F2] · 锁血中';
      fab.className = 'god-on';
    } else {
      fab.textContent = '落星修改器 [F2]';
      fab.className = '';
    }
  }

  function renderBody() {
    var body = document.getElementById('mf-body');
    if (!body) return;

    var tabs = document.querySelectorAll('#mf-tabs .mf-tab');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].className =
        'mf-tab' +
        (tabs[t].getAttribute('data-tab') === STATE.activeTab ? ' active' : '');
    }

    if (!isGameReady()) {
      body.innerHTML =
        '<div class="mf-empty">尚未进入游戏存档。<br/>请先点击“开始游戏”或“读取存档”，进入后点击右上角 <b>刷新</b> 即可读取属性与物品。</div>';
      return;
    }

    if (STATE.activeTab === 'hp') {
      renderHpTab(body);
    } else if (STATE.activeTab === 'bag') {
      renderBagTab(body);
    } else if (STATE.activeTab === 'catalog') {
      renderCatalogTab(body);
    }
  }

  function statRowHtml(label, color, cur, max, curCls, maxCls, fixedMax) {
    var safeMax = Math.max(1, max);
    var pct = Math.max(0, Math.min(100, Math.round((cur / safeMax) * 100)));
    var rightHtml = '';
    if (fixedMax) {
      rightHtml =
        '<div class="mf-stat-inputs">' +
        '<input class="mf-input mf-input-num ' + curCls + '" type="number" min="0" max="100" value="' + cur + '" />' +
        '<span class="mf-slash">/</span>' +
        '<span class="mf-cap">100</span>' +
        '</div>';
    } else {
      rightHtml =
        '<div class="mf-stat-inputs">' +
        '<input class="mf-input mf-input-num ' + curCls + '" type="number" min="0" value="' + cur + '" />' +
        '<span class="mf-slash">/</span>' +
        '<input class="mf-input mf-input-num ' + maxCls + '" type="number" min="0" value="' + max + '" />' +
        '</div>';
    }
    return (
      '<div class="mf-stat-row">' +
      '  <div class="mf-stat-label"><span class="mf-dot" style="background:' + color + ';"></span>' + label + '</div>' +
      '  <div class="mf-bar"><div class="mf-bar-fill" style="width:' + pct + '%;background:' + color + ';"></div></div>' +
      rightHtml +
      '</div>'
    );
  }

  function renderHpTab(body) {
    var actors = getPartyActors();
    var gold = Number(Game.player.data.gold || 0);
    var inBattle =
      typeof GameBattleHelper !== 'undefined' && !!GameBattleHelper.isInBattle;

    var html = '';
    // 顶部全局操作
    html += '<div class="mf-card">';
    html += '<div class="mf-row-between" style="margin-bottom:8px;">';
    html +=
      '<span style="font-weight:600;color:#cbd5e0;">快捷开关 ' +
      (inBattle ? '<span class="mf-tag" style="background:rgba(229,62,62,0.25);color:#feb2b2;">战斗中</span>' : '') +
      '</span>';
    html += '<div class="mf-row">';
    html +=
      '<button class="mf-btn mf-btn-sm ' +
      (STATE.godMode ? 'mf-btn-orange' : 'mf-btn-gray') +
      '" id="mf-btn-god">' +
      (STATE.godMode ? '✓ 锁血已开' : '开启锁血') +
      '</button>';
    html +=
      '<button class="mf-btn mf-btn-sm ' +
      (STATE.lockAllStats ? 'mf-btn-purple' : 'mf-btn-gray') +
      '" id="mf-btn-lock-all">' +
      (STATE.lockAllStats ? '✓ 全7项锁定中' : '锁定全7项') +
      '</button>';
    html += '<button class="mf-btn mf-btn-sm mf-btn-green" id="mf-btn-full-all">全员7项回满</button>';
    html += '</div></div>';

    // 金币栏
    html += '<div class="mf-row-between" style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.06);">';
    html += '<span class="mf-muted">当前金币</span>';
    html += '<div class="mf-row">';
    html +=
      '<input class="mf-input mf-input-num" type="number" id="mf-gold-input" value="' +
      gold +
      '" style="width:100px;" />';
    html += '<button class="mf-btn mf-btn-sm mf-btn-gray" id="mf-gold-plus">+10000</button>';
    html += '<button class="mf-btn mf-btn-sm" id="mf-gold-set">修改</button>';
    html += '</div></div>';
    html += '</div>';

    // 角色属性卡片（含全部7项属性）
    if (actors.length === 0) {
      html += '<div class="mf-empty">当前队伍中没有角色。</div>';
    } else {
      for (var i = 0; i < actors.length; i++) {
        var item = actors[i];
        var a = item.actor;
        var hp = Math.floor(Number(a.hp || 0));
        var maxHp = Math.max(1, Math.floor(Number(a.MaxHP || hp || 1)));
        var sp = Math.floor(Number(a.sp || 0));
        var maxSp = Math.max(0, Math.floor(Number(a.MaxSP || sp || 0)));
        var breach = Math.floor(Number(a.breach || 0));
        var maxBreach = Math.max(0, Math.floor(Number(a.MaxBreach || breach || 0)));
        var satiety = Math.floor(Number(typeof a.SATIETY === 'number' ? a.SATIETY : 100));
        var water = Math.floor(Number(typeof a.WATER === 'number' ? a.WATER : 100));
        var san = Math.floor(Number(typeof a.SAN === 'number' ? a.SAN : 100));
        var comfort = Math.floor(Number(typeof a.COMFORT === 'number' ? a.COMFORT : 100));

        html += '<div class="mf-card" data-actor-idx="' + item.index + '">';
        html += '<div class="mf-row-between" style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.08);">';
        html += '<div style="font-weight:700;color:#fff;font-size:13px;">' + escapeHtml(item.name) + '</div>';
        html += '<div class="mf-row">';
        html += '<button class="mf-btn mf-btn-sm mf-btn-green mf-actor-full">7项全满</button>';
        html += '<button class="mf-btn mf-btn-sm mf-actor-apply">应用修改</button>';
        html += '</div></div>';

        html += statRowHtml('生命值', '#d9534f', hp, maxHp, 'mf-v-hp', 'mf-v-maxhp', false);
        html += statRowHtml('灵力值', '#4a90e2', sp, maxSp, 'mf-v-sp', 'mf-v-maxsp', false);
        html += statRowHtml('破空值', '#38d39f', breach, maxBreach, 'mf-v-breach', 'mf-v-maxbreach', false);
        html += statRowHtml('饱食度', '#e6a856', satiety, 100, 'mf-v-satiety', '', true);
        html += statRowHtml('饱水度', '#5ce1e6', water, 100, 'mf-v-water', '', true);
        html += statRowHtml('SAN值', '#9b6dff', san, 100, 'mf-v-san', '', true);
        html += statRowHtml('体力', '#7ed957', comfort, 100, 'mf-v-comfort', '', true);

        html += '</div>';
      }
    }

    body.innerHTML = html;

    // 绑定事件
    var btnGod = document.getElementById('mf-btn-god');
    if (btnGod) {
      btnGod.onclick = function () {
        STATE.godMode = !STATE.godMode;
        if (STATE.godMode) healAllParty(false);
        updateFabStatus();
        renderBody();
        showToast(STATE.godMode ? '已开启全员锁血（无敌）' : '已关闭全员锁血');
      };
    }

    var btnLockAll = document.getElementById('mf-btn-lock-all');
    if (btnLockAll) {
      btnLockAll.onclick = function () {
        STATE.lockAllStats = !STATE.lockAllStats;
        if (STATE.lockAllStats) healAllParty(true);
        updateFabStatus();
        renderBody();
        showToast(
          STATE.lockAllStats
            ? '已开启全7项状态锁定（无限血/灵力/破空/饱食/饱水/SAN/体力）'
            : '已关闭全7项状态锁定'
        );
      };
    }

    var btnFull = document.getElementById('mf-btn-full-all');
    if (btnFull) {
      btnFull.onclick = function () {
        healAllParty(true);
        renderBody();
        showToast('全员7项属性已全部回满');
      };
    }

    var btnGoldPlus = document.getElementById('mf-gold-plus');
    if (btnGoldPlus) {
      btnGoldPlus.onclick = function () {
        setGold(Number(Game.player.data.gold || 0) + 10000);
        renderBody();
        showToast('金币 +10000');
      };
    }

    var btnGoldSet = document.getElementById('mf-gold-set');
    if (btnGoldSet) {
      btnGoldSet.onclick = function () {
        var inp = document.getElementById('mf-gold-input');
        if (inp && setGold(inp.value)) {
          renderBody();
          showToast('金币已修改为 ' + Math.floor(Number(inp.value)));
        }
      };
    }

    var cards = body.querySelectorAll('.mf-card[data-actor-idx]');
    for (var c = 0; c < cards.length; c++) {
      (function (card) {
        var idx = parseInt(card.getAttribute('data-actor-idx'), 10);
        var applyBtn = card.querySelector('.mf-actor-apply');
        var fullBtn = card.querySelector('.mf-actor-full');
        if (applyBtn) {
          applyBtn.onclick = function () {
            var ds = Game.player.data.party[idx];
            if (!ds || !ds.actor) return;
            applyActorStats(ds.actor, {
              hp: Number(card.querySelector('.mf-v-hp').value),
              MaxHP: Number(card.querySelector('.mf-v-maxhp').value),
              sp: Number(card.querySelector('.mf-v-sp').value),
              MaxSP: Number(card.querySelector('.mf-v-maxsp').value),
              breach: Number(card.querySelector('.mf-v-breach').value),
              MaxBreach: Number(card.querySelector('.mf-v-maxbreach').value),
              SATIETY: Number(card.querySelector('.mf-v-satiety').value),
              WATER: Number(card.querySelector('.mf-v-water').value),
              SAN: Number(card.querySelector('.mf-v-san').value),
              COMFORT: Number(card.querySelector('.mf-v-comfort').value),
            });
            renderBody();
            showToast('已更新 ' + getActorDisplayName(ds.actor, idx) + ' 的全部属性');
          };
        }
        if (fullBtn) {
          fullBtn.onclick = function () {
            var ds = Game.player.data.party[idx];
            if (!ds || !ds.actor) return;
            fillActorAllStats(ds.actor);
            renderBody();
            showToast(getActorDisplayName(ds.actor, idx) + ' 7项属性已全部回满');
          };
        }
      })(cards[c]);
    }
  }

  function renderBagTab(body) {
    var allItems = getBagList(STATE.bagSource);
    var kw = (STATE.searchBag || '').trim().toLowerCase();
    var filtered = allItems.filter(function (it) {
      if (!kw) return true;
      return (
        it.name.toLowerCase().indexOf(kw) !== -1 ||
        String(it.id).indexOf(kw) !== -1
      );
    });

    var html = '';
    html += '<div class="mf-subtabs">';
    html +=
      '<div class="mf-subtab' +
      (STATE.bagSource === 'package' ? ' active' : '') +
      '" data-src="package">当前背包 (' +
      getBagList('package').length +
      ')</div>';
    html +=
      '<div class="mf-subtab' +
      (STATE.bagSource === 'storage' ? ' active' : '') +
      '" data-src="storage">仓库 (' +
      getBagList('storage').length +
      ')</div>';
    html += '</div>';

    html += '<div class="mf-row" style="margin-bottom:8px;">';
    html +=
      '<input class="mf-input mf-input-search" id="mf-bag-search" placeholder="搜索物品名称或 ID..." value="' +
      escapeHtml(STATE.searchBag) +
      '" />';
    html +=
      '<button class="mf-btn mf-btn-sm mf-btn-gray" id="mf-bag-expand" title="增加50格背包上限">扩容+50</button>';
    html += '</div>';

    html += '<div class="mf-card" style="padding:2px 0;">';
    if (filtered.length === 0) {
      html += '<div class="mf-empty">没有找到匹配的物品。</div>';
    } else {
      for (var i = 0; i < filtered.length; i++) {
        var it = filtered[i];
        html += '<div class="mf-item-row" data-slot-idx="' + it.index + '">';
        html +=
          '<div class="mf-item-name" title="' +
          escapeHtml(it.name) +
          ' (ID:' +
          it.id +
          ')">' +
          '<span class="mf-tag' +
          (it.isEquip ? ' mf-tag-equip' : '') +
          '" style="margin-right:5px;">' +
          (it.isEquip ? '装备' : '#' + it.id) +
          '</span>' +
          escapeHtml(it.name) +
          '</div>';
        html += '<div class="mf-row" style="flex-wrap:nowrap;">';
        html +=
          '<input class="mf-input mf-input-num mf-slot-num" type="number" min="0" value="' +
          it.number +
          '" style="width:62px;" />';
        html += '<button class="mf-btn mf-btn-sm mf-btn-gray mf-slot-plus10">+10</button>';
        html += '<button class="mf-btn mf-btn-sm mf-btn-gray mf-slot-set99">99</button>';
        html += '<button class="mf-btn mf-btn-sm mf-slot-apply">改</button>';
        html += '</div></div>';
      }
    }
    html += '</div>';
    html +=
      '<div class="mf-muted" style="text-align:center;">提示：数量设为 0 会移除该物品；修改后若背包界面已打开，重新切一下页签即可看到最新数字。</div>';

    body.innerHTML = html;

    var subs = body.querySelectorAll('.mf-subtab');
    for (var s = 0; s < subs.length; s++) {
      subs[s].onclick = function () {
        STATE.bagSource = this.getAttribute('data-src');
        renderBody();
      };
    }

    var searchEl = document.getElementById('mf-bag-search');
    if (searchEl) {
      searchEl.oninput = function () {
        STATE.searchBag = this.value;
        var pos = this.selectionStart;
        renderBody();
        var next = document.getElementById('mf-bag-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (e) {}
        }
      };
    }

    var expandBtn = document.getElementById('mf-bag-expand');
    if (expandBtn) {
      expandBtn.onclick = function () {
        try {
          if (
            typeof GamePackage !== 'undefined' &&
            typeof GamePackage.addPackageCapacity === 'function'
          ) {
            GamePackage.addPackageCapacity(50);
            showToast('背包容量已增加 +50 格');
          } else {
            showToast('未找到背包扩容接口', true);
          }
        } catch (e) {
          showToast('扩容失败：' + e.message, true);
        }
      };
    }

    var rows = body.querySelectorAll('.mf-item-row[data-slot-idx]');
    for (var r = 0; r < rows.length; r++) {
      (function (row) {
        var idx = parseInt(row.getAttribute('data-slot-idx'), 10);
        var numInput = row.querySelector('.mf-slot-num');
        row.querySelector('.mf-slot-apply').onclick = function () {
          if (setBagSlotNumber(STATE.bagSource, idx, numInput.value)) {
            renderBody();
            showToast('物品数量已改为 ' + Math.max(0, Math.floor(Number(numInput.value))));
          }
        };
        row.querySelector('.mf-slot-plus10').onclick = function () {
          var target = Math.max(0, Math.floor(Number(numInput.value) || 0)) + 10;
          if (setBagSlotNumber(STATE.bagSource, idx, target)) {
            renderBody();
            showToast('物品数量已改为 ' + target);
          }
        };
        row.querySelector('.mf-slot-set99').onclick = function () {
          if (setBagSlotNumber(STATE.bagSource, idx, 99)) {
            renderBody();
            showToast('物品数量已设为 99');
          }
        };
      })(rows[r]);
    }
  }

  function renderCatalogTab(body) {
    var all = getCatalog(STATE.catalogType);
    var kw = (STATE.searchCatalog || '').trim().toLowerCase();
    var filtered = all.filter(function (it) {
      if (!kw) return true;
      return (
        it.name.toLowerCase().indexOf(kw) !== -1 ||
        String(it.id).indexOf(kw) !== -1
      );
    });
    var shown = filtered.slice(0, 80);

    var html = '';
    html += '<div class="mf-subtabs">';
    html +=
      '<div class="mf-subtab' +
      (STATE.catalogType === 'item' ? ' active' : '') +
      '" data-ctype="item">全部道具</div>';
    html +=
      '<div class="mf-subtab' +
      (STATE.catalogType === 'equip' ? ' active' : '') +
      '" data-ctype="equip">全部装备</div>';
    html += '</div>';

    html += '<div class="mf-row" style="margin-bottom:8px;">';
    html +=
      '<input class="mf-input mf-input-search" id="mf-cat-search" placeholder="输入关键词搜索全图鉴物品（如 水、药、子弹）..." value="' +
      escapeHtml(STATE.searchCatalog) +
      '" />';
    html += '<span class="mf-muted">数量</span>';
    html +=
      '<input class="mf-input mf-input-num" id="mf-cat-qty" type="number" min="1" value="' +
      STATE.addQty +
      '" style="width:58px;" />';
    html += '</div>';

    html += '<div class="mf-card" style="padding:2px 0;">';
    if (all.length === 0) {
      html += '<div class="mf-empty">未读取到物品图鉴数据，请先进入存档后再刷新。</div>';
    } else if (shown.length === 0) {
      html += '<div class="mf-empty">未找到匹配物品。</div>';
    } else {
      for (var i = 0; i < shown.length; i++) {
        var it = shown[i];
        html +=
          '<div class="mf-item-row" data-cid="' +
          it.id +
          '" data-cequip="' +
          (it.isEquip ? '1' : '0') +
          '">';
        html +=
          '<div class="mf-item-name" title="' +
          escapeHtml(it.name) +
          '">' +
          '<span class="mf-tag' +
          (it.isEquip ? ' mf-tag-equip' : '') +
          '" style="margin-right:5px;">#' +
          it.id +
          '</span>' +
          escapeHtml(it.name) +
          '</div>';
        html += '<button class="mf-btn mf-btn-sm mf-btn-green mf-cat-add">添加到背包</button>';
        html += '</div>';
      }
    }
    html += '</div>';
    if (filtered.length > shown.length) {
      html +=
        '<div class="mf-muted" style="text-align:center;">共匹配 ' +
        filtered.length +
        ' 项，仅显示前 80 项，请输入更精确的关键词筛选。</div>';
    }

    body.innerHTML = html;

    var subs = body.querySelectorAll('.mf-subtab');
    for (var s = 0; s < subs.length; s++) {
      subs[s].onclick = function () {
        STATE.catalogType = this.getAttribute('data-ctype');
        renderBody();
      };
    }

    var searchEl = document.getElementById('mf-cat-search');
    if (searchEl) {
      searchEl.oninput = function () {
        STATE.searchCatalog = this.value;
        var pos = this.selectionStart;
        renderBody();
        var next = document.getElementById('mf-cat-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (e) {}
        }
      };
    }

    var qtyEl = document.getElementById('mf-cat-qty');
    if (qtyEl) {
      qtyEl.onchange = function () {
        STATE.addQty = Math.max(1, Math.floor(Number(this.value) || 1));
      };
    }

    var addBtns = body.querySelectorAll('.mf-cat-add');
    for (var b = 0; b < addBtns.length; b++) {
      addBtns[b].onclick = function () {
        var row = this.parentNode;
        var id = parseInt(row.getAttribute('data-cid'), 10);
        var isEquip = row.getAttribute('data-cequip') === '1';
        var qEl = document.getElementById('mf-cat-qty');
        var qty = qEl ? Math.max(1, Math.floor(Number(qEl.value) || 1)) : STATE.addQty;
        STATE.addQty = qty;
        var res = addItemToBag(id, isEquip, qty);
        showToast(res.msg, !res.ok);
      };
    }
  }

  // ==================== 面板拖拽 & 挂载 ====================

  function makeDraggable(handle, target) {
    var dragging = false;
    var startX = 0;
    var startY = 0;
    var origLeft = 0;
    var origTop = 0;
    handle.addEventListener('mousedown', function (e) {
      if (e.target && e.target.tagName === 'BUTTON') return;
      dragging = true;
      var rect = target.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      target.style.right = 'auto';
      target.style.left = origLeft + 'px';
      target.style.top = origTop + 'px';
      e.preventDefault();
    });
    window.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var nx = Math.max(0, Math.min(window.innerWidth - 80, origLeft + (e.clientX - startX)));
      var ny = Math.max(0, Math.min(window.innerHeight - 40, origTop + (e.clientY - startY)));
      target.style.left = nx + 'px';
      target.style.top = ny + 'px';
    });
    window.addEventListener('mouseup', function () {
      dragging = false;
    });
  }

  function togglePanel(forceState) {
    STATE.open = typeof forceState === 'boolean' ? forceState : !STATE.open;
    var panel = document.getElementById('mf-panel');
    if (panel) {
      panel.className = STATE.open ? 'open' : '';
      if (STATE.open) renderBody();
    }
  }

  function mountUI() {
    if (!document.body) {
      setTimeout(mountUI, 200);
      return;
    }
    injectStyles();

    var root = document.createElement('div');
    root.id = 'mf-trainer-root';
    root.innerHTML =
      '<div id="mf-toast"></div>' +
      '<div id="mf-fab" title="点击或按 F2 打开落星修改器">落星修改器 [F2]</div>' +
      '<div id="mf-panel">' +
      '  <div id="mf-header">' +
      '    <div id="mf-title">★ 落星 · 内置修改器</div>' +
      '    <div id="mf-header-btns">' +
      '      <button class="mf-icon-btn" id="mf-btn-refresh">刷新</button>' +
      '      <button class="mf-icon-btn" id="mf-btn-close">隐藏 [F2]</button>' +
      '    </div>' +
      '  </div>' +
      '  <div id="mf-tabs">' +
      '    <div class="mf-tab active" data-tab="hp">角色 7 项属性</div>' +
      '    <div class="mf-tab" data-tab="bag">背包 / 仓库数量</div>' +
      '    <div class="mf-tab" data-tab="catalog">添加任意物品</div>' +
      '  </div>' +
      '  <div id="mf-body"></div>' +
      '</div>';

    document.body.appendChild(root);

    var blockEvents = ['mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'contextmenu', 'keydown', 'keyup', 'keypress'];
    for (var i = 0; i < blockEvents.length; i++) {
      root.addEventListener(
        blockEvents[i],
        function (e) {
          if (e.type === 'keydown' && e.key === 'F2') return;
          e.stopPropagation();
        },
        false
      );
    }

    var fab = document.getElementById('mf-fab');
    fab.onclick = function () {
      togglePanel();
    };

    document.getElementById('mf-btn-close').onclick = function () {
      togglePanel(false);
    };
    document.getElementById('mf-btn-refresh').onclick = function () {
      STATE.catalogCache.item = null;
      STATE.catalogCache.equip = null;
      renderBody();
      showToast('已刷新游戏数据');
    };

    var tabs = root.querySelectorAll('#mf-tabs .mf-tab');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].onclick = function () {
        STATE.activeTab = this.getAttribute('data-tab');
        renderBody();
      };
    }

    makeDraggable(
      document.getElementById('mf-header'),
      document.getElementById('mf-panel')
    );

    window.addEventListener(
      'keydown',
      function (e) {
        if (e.key === 'F2') {
          e.preventDefault();
          e.stopPropagation();
          togglePanel();
        }
      },
      true
    );

    updateFabStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUI);
  } else {
    mountUI();
  }
})();
