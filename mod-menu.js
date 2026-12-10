(function () {
  function boot() {
    if (typeof GameMaker_Init !== "function") {
      setTimeout(boot, 40);
      return;
    }
    GameMaker_Init();
    installGameplayHooks();
  }
  window.addEventListener("load", function () {
    window.PokiSDK = null;
    window.PokiSDK_OK = false;
    boot();
  });

  function $(id) { return document.getElementById(id); }
  function on(id, prop, fn) {
    var el = $(id);
    if (el) el[prop] = fn;
  }
  function setVal(id, v) {
    var el = $(id);
    if (el) el.value = v;
  }

  var SAVE_KEYS = ["RetroBowl.0.savedata.ini", "RetroBowlModded.0.savedata.ini"];
  var OPT_KEYS = ["RetroBowl.0.optiondata.dat", "RetroBowlModded.0.optiondata.dat"];
  var panel = $("jax-panel");
  var openBtn = $("jax-open");
  var dimmer = $("jax-dimmer");
  var exportBox = $("jax-export");
  var exportName = $("export-name");
  var MOD_SETTINGS_KEY = "jax_gameplay_mods";
  var gameplayMods = (window.JaxMods = {
    fieldGoalAimbot: false,
    noTackles: false,
    noFumbles: false,
    noInjuries: false,
    infiniteQBThrowRange: false,
    freezeClock: false,
    unlimitedDowns: false,
    infiniteStamina: false,
    noInterceptions: false,
    autoStiffArm: false,
    playerSpeedMult: 1
  });
  var frozenClock = null;
  var tickerMessageIndex = 0;
  var playerObjectIds = null;
  var stiffArmCooldown = 0;
  var uiState = 0;

  if (typeof window._Q_ === "function") {
    window._Q_ = function () {
      tickerMessageIndex = (tickerMessageIndex + 1) % 2;
      return tickerMessageIndex === 0
        ? "this mod so tuff boiiii"
        : "Mod made by Jaxson and available on GitHub :)";
    };
  }

  try {
    var savedGameplayMods = JSON.parse(localStorage.getItem(MOD_SETTINGS_KEY) || "{}");
    Object.keys(gameplayMods).forEach(function (name) {
      if (typeof savedGameplayMods[name] === "boolean" || typeof savedGameplayMods[name] === "number") {
        gameplayMods[name] = savedGameplayMods[name];
      }
    });
    if (typeof gameplayMods.playerSpeedMult === "number") {
      gameplayMods.playerSpeedMult = Math.max(1, Math.min(gameplayMods.playerSpeedMult, 3));
    } else {
      gameplayMods.playerSpeedMult = 1;
    }
  } catch (err) {
    gameplayMods.playerSpeedMult = 1;
  }

  function saveGameplayMods() {
    localStorage.setItem(MOD_SETTINGS_KEY, JSON.stringify(gameplayMods));
  }

  function isTypingBox(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toUpperCase();
    if (tag === "TEXTAREA") return true;
    if (tag !== "INPUT") return false;
    var type = (el.type || "text").toLowerCase();
    return type === "text" || type === "number" || type === "search" || type === "tel" || type === "url" || type === "password" || type === "";
  }

  function eachList(list, fn) {
    if (!list) return;
    if (typeof list.forEach === "function") {
      list.forEach(fn);
      return;
    }
    for (var key in list) {
      if (!Object.prototype.hasOwnProperty.call(list, key)) continue;
      fn(list[key], key);
    }
  }

  function findPlayerObjectIds() {
    if (playerObjectIds && playerObjectIds.length) return playerObjectIds;
    var ids = [];
    if (typeof window._si !== "function") return ids;
    for (var id = 0; id < 140; id++) {
      var list;
      try { list = window._si(id); } catch (err) { continue; }
      if (!list) continue;
      var hit = false;
      eachList(list, function (inst) {
        if (hit || !inst) return;
        if (inst._O01 !== undefined && (inst._j51 !== undefined || inst._W1 !== undefined)) hit = true;
      });
      if (hit) ids.push(id);
    }
    if (ids.length) playerObjectIds = ids;
    return ids;
  }

  function eachFieldPlayer(fn) {
    if (typeof window._si !== "function") return;
    findPlayerObjectIds().forEach(function (id) {
      var list;
      try { list = window._si(id); } catch (err) { return; }
      eachList(list, function (inst) {
        if (inst && inst._O01 !== undefined) fn(inst);
      });
    });
  }

  function getBallHolder() {
    try {
      if (window.global && window.global._d01 !== undefined) {
        var balls = window._si(window.global._d01);
        var holder = null;
        eachList(balls, function (b) {
          if (!holder && b && b._X_ !== undefined && b._X_ !== null && b._X_ !== -4) holder = b._X_;
        });
        return holder;
      }
    } catch (err) {}
    return null;
  }

  function getInstanceById(id) {
    if (id === null || id === undefined || id === -4) return null;
    var found = null;
    eachFieldPlayer(function (inst) {
      if (found) return;
      if (inst.id === id || inst === id) found = inst;
    });
    if (found) return found;
    if (typeof id === "object" && id && id._O01 !== undefined) return id;
    return null;
  }

  function dist2(a, b) {
    var dx = (a.x || 0) - (b.x || 0);
    var dy = (a.y || 0) - (b.y || 0);
    return dx * dx + dy * dy;
  }

  function applyAutoStiffArm() {
    if (!gameplayMods.autoStiffArm) return;
    if (stiffArmCooldown > 0) { stiffArmCooldown -= 1; return; }
    var holderId = getBallHolder();
    if (holderId === null) return;
    var carrier = getInstanceById(holderId);
    if (!carrier || carrier._lT === false || carrier._lT === 0) return;
    carrier._p51 = 2;
    if (carrier._u51 !== undefined) carrier._u51 = 2;
    var near = [];
    eachFieldPlayer(function (player) {
      if (!player || player === carrier) return;
      if (player._lT === true || player._lT === 1) return;
      if (player._v21 || player._k31) return;
      if (dist2(carrier, player) < 900) near.push(player);
    });
    if (!near.length) return;
    near.sort(function (a, b) { return dist2(carrier, a) - dist2(carrier, b); });
    var target = near[0];
    carrier._p51 = 2;
    carrier._l31 = target.id !== undefined ? target.id : target;
    try {
      if (typeof target.y === "number" && typeof carrier.y === "number") target._Ea = carrier.y < target.y ? 2.2 : -2.2;
      if (typeof target.x === "number" && typeof carrier.x === "number") {
        var push = carrier.x < target.x ? 3.5 : -3.5;
        target.x = target.x + push;
        if (target._Da !== undefined) target._Da = push * 0.6;
      }
    } catch (err) {}
    stiffArmCooldown = 8;
  }

  function forceClockFrozen(match) {
    if (!match) return;
    if (!frozenClock) {
      frozenClock = { minutes: match._r11, seconds: match._s11, quarter: match._Wy };
    }
    match._r11 = frozenClock.minutes;
    match._s11 = frozenClock.seconds;
    if (match._Yc1 !== undefined) match._Yc1 = 0;
    if (match._Tb1 !== undefined) match._Tb1 = frozenClock.minutes * 60 + frozenClock.seconds;
    if (match._Vb1 !== undefined) match._Vb1 = frozenClock.minutes * 60 + frozenClock.seconds;
  }

  function installGameplayHooks() {
    var originalDropBall = window._W31;
    if (typeof originalDropBall === "function" && !originalDropBall.__jaxHooked) {
      window._W31 = function () {
        if (gameplayMods.noFumbles) return;
        return originalDropBall.apply(this, arguments);
      };
      window._W31.__jaxHooked = true;
    }
    var originalInjuryCheck = window._mf1;
    if (typeof originalInjuryCheck === "function" && !originalInjuryCheck.__jaxHooked) {
      window._mf1 = function () {
        if (gameplayMods.noInjuries) return 0;
        return originalInjuryCheck.apply(this, arguments);
      };
      window._mf1.__jaxHooked = true;
    }
    var originalSubtractTime = window._Ad1;
    if (typeof originalSubtractTime === "function" && !originalSubtractTime.__jaxHooked) {
      window._Ad1 = function () {
        if (gameplayMods.freezeClock) { forceClockFrozen(arguments[0] || activeMatch()); return; }
        return originalSubtractTime.apply(this, arguments);
      };
      window._Ad1.__jaxHooked = true;
    }
    var originalTimeAccum = window._0c1;
    if (typeof originalTimeAccum === "function" && !originalTimeAccum.__jaxHooked) {
      window._0c1 = function () {
        if (gameplayMods.freezeClock) { forceClockFrozen(arguments[0] || activeMatch()); return; }
        return originalTimeAccum.apply(this, arguments);
      };
      window._0c1.__jaxHooked = true;
    }
    var originalApplyTime = window._Id1;
    if (typeof originalApplyTime === "function" && !originalApplyTime.__jaxHooked) {
      window._Id1 = function () {
        if (gameplayMods.freezeClock) { forceClockFrozen(activeMatch()); return; }
        return originalApplyTime.apply(this, arguments);
      };
      window._Id1.__jaxHooked = true;
    }
    var originalTackle = window._f81;
    if (typeof originalTackle === "function" && !originalTackle.__jaxHooked) {
      window._f81 = function () {
        if (gameplayMods.noTackles) return;
        if (gameplayMods.autoStiffArm && arguments[0]) {
          var self = arguments[0];
          if (self && (self._lT === true || self._lT === 1)) {
            self._p51 = 2;
            if (self._u51 !== undefined) self._u51 = 2;
          }
        }
        return originalTackle.apply(this, arguments);
      };
      window._f81.__jaxHooked = true;
    }
    var originalCatch = window._j31;
    if (typeof originalCatch === "function" && !originalCatch.__jaxHooked) {
      window._j31 = function (_bi, _ci) {
        if (gameplayMods.noInterceptions && _bi && !_bi._lT) return 0;
        return originalCatch.apply(this, arguments);
      };
      window._j31.__jaxHooked = true;
    }
    var originalAim = window._k01;
    if (typeof originalAim === "function" && !originalAim.__jaxHooked) {
      window._k01 = function () {
        if (!gameplayMods.infiniteQBThrowRange || typeof window.min !== "function") {
          return originalAim.apply(this, arguments);
        }
        var nativeMin = window.min;
        window.min = function (first, second) {
          if (second === 100 && first > 100) return first;
          return nativeMin.apply(this, arguments);
        };
        try { return originalAim.apply(this, arguments); }
        finally { window.min = nativeMin; }
      };
      window._k01.__jaxHooked = true;
    }
    var originalKick = window._y11;
    if (typeof originalKick === "function" && !originalKick.__jaxHooked) {
      window._y11 = function () {
        if (gameplayMods.fieldGoalAimbot && arguments[0]) {
          arguments[0]._D11 = 55;
          arguments[0]._101 = 300;
        }
        return originalKick.apply(this, arguments);
      };
      window._y11.__jaxHooked = true;
    }
  }

  function applyMatchControls() {
    if (typeof window._si !== "function") return;
    try {
      installGameplayHooks();
      var matches = window._si(71);
      eachList(matches, function (match) {
        if (!match || match._r11 === undefined || match._s11 === undefined || match._t11 === undefined) return;
        if (gameplayMods.freezeClock) forceClockFrozen(match);
        else frozenClock = null;
        if (gameplayMods.unlimitedDowns && match._t11 >= 4 && match._t11 < 6) match._t11 = 1;
      });
      if (gameplayMods.infiniteStamina) {
        eachFieldPlayer(function (player) {
          if (player._B51 !== undefined) player._B51 = 10;
          if (player._7j && typeof window._Yi === "function") {
            try { window._Yi(player._7j, "stamina", 10); } catch (err) {}
          }
        });
      }
      if (gameplayMods.autoStiffArm) {
        eachFieldPlayer(function (player) {
          if (player && (player._lT === true || player._lT === 1)) {
            if (player._p51 !== undefined && player._p51 < 2) player._p51 = 2;
            if (player._u51 !== undefined) player._u51 = 2;
          }
        });
        applyAutoStiffArm();
      }
      if (gameplayMods.playerSpeedMult > 1) {
        eachFieldPlayer(function (player) {
          if (!player || !player._7j) return;
          if (!(player._lT === true || player._lT === 1)) return;
          if (typeof window._Yi === "function") {
            try {
              if (player._jaxBaseSpeed === undefined && typeof window._Xi === "function") {
                player._jaxBaseSpeed = window._Xi(player._7j, "speed");
                player._jaxBaseMax = window._Xi(player._7j, "max_speed");
              }
              if (player._jaxBaseSpeed !== undefined) {
                window._Yi(player._7j, "speed", player._jaxBaseSpeed * gameplayMods.playerSpeedMult);
              }
              if (player._jaxBaseMax !== undefined) {
                window._Yi(player._7j, "max_speed", player._jaxBaseMax * gameplayMods.playerSpeedMult);
              }
            } catch (e) {}
          }
        });
      } else {
        try {
          eachFieldPlayer(function (player) {
            if (!player || !player._7j) return;
            if (!(player._lT === true || player._lT === 1)) return;
            if (player._jaxBaseSpeed !== undefined && typeof window._Yi === "function") {
              try {
                window._Yi(player._7j, "speed", player._jaxBaseSpeed);
                if (player._jaxBaseMax !== undefined) window._Yi(player._7j, "max_speed", player._jaxBaseMax);
              } catch (e) {}
              delete player._jaxBaseSpeed;
              delete player._jaxBaseMax;
            }
          });
        } catch (e) {}
      }
    } catch (err) {}
  }

  installGameplayHooks();
  window.setInterval(applyMatchControls, 33);

  function activeController() {
    if (typeof window._si !== "function") return null;
    var controllers = window._si(64);
    if (!controllers) return null;
    if (controllers.length) return controllers[0];
    for (var key in controllers) {
      if (Object.prototype.hasOwnProperty.call(controllers, key)) return controllers[key];
    }
    return null;
  }

  function activeMatch() {
    if (typeof window._si !== "function") return null;
    var matches = window._si(71);
    var match = null;
    if (matches && matches.length) match = matches[0];
    else eachList(matches, function (item) { if (!match) match = item; });
    if (!match || match._r11 === undefined || match._s11 === undefined || match._t11 === undefined) return null;
    return match;
  }

  function setGamePaused(paused) {
    if (typeof window._cg4 === "boolean") window._cg4 = paused;
  }

  function openMenu() {
    uiState = 2;
    if (panel) panel.classList.add("open");
    if (dimmer) dimmer.classList.add("visible");
    if (openBtn) openBtn.classList.add("hidden");
    setGamePaused(true);
    syncValues();
  }

  function closeMenu() {
    if (panel) panel.classList.remove("open");
    if (dimmer) dimmer.classList.remove("visible");
    if (openBtn) openBtn.classList.remove("hidden");
    uiState = 0;
    setGamePaused(false);
  }

  function cycleSlashUI() {
    if (uiState === 0) {
      if (openBtn) openBtn.classList.add("hidden");
      if (panel) panel.classList.remove("open");
      if (dimmer) dimmer.classList.remove("visible");
      setGamePaused(false);
      uiState = 1;
    } else if (uiState === 1) {
      if (openBtn) openBtn.classList.add("hidden");
      if (panel) panel.classList.add("open");
      if (dimmer) dimmer.classList.add("visible");
      setGamePaused(true);
      syncValues();
      uiState = 2;
    } else {
      closeMenu();
    }
  }

  function findSaveKey() {
    var i, k, v, n;
    for (i = 0; i < SAVE_KEYS.length; i++) {
      v = localStorage.getItem(SAVE_KEYS[i]);
      if (v && v.length > 50) return SAVE_KEYS[i];
    }
    for (n = 0; n < localStorage.length; n++) {
      k = localStorage.key(n);
      if (k && /savedata/i.test(k)) {
        v = localStorage.getItem(k);
        if (v && v.indexOf("coach_credit") !== -1) return k;
      }
    }
    return SAVE_KEYS[0];
  }

  function getSave() { return localStorage.getItem(findSaveKey()) || ""; }
  function setSave(s) { localStorage.setItem(findSaveKey(), s); }

  function getField(name, fallback) {
    var match = getSave().match(new RegExp("(?:^|\\r?\\n)" + name + '=["\\\']([^"\\\']*)["\\\']'));
    return match ? match[1] : fallback;
  }

  function rosterRecordCount(save) {
    var matches = save.match(/roster_[0-9]+="[^"\r\n]*"/g);
    return matches ? matches.length : 0;
  }

  function replaceField(s, name, value) {
    var re = new RegExp("(^|\\r?\\n)" + name + '="[^"]*"', "g");
    if (re.test(s)) return s.replace(re, "$1" + name + '="' + value + '"');
    re = new RegExp("(^|\\r?\\n)" + name + "='[^']*'", "g");
    if (re.test(s)) return s.replace(re, "$1" + name + '="' + value + '"');
    if (s.indexOf("[savegame]") !== -1) return s.replace("[savegame]", "[savegame]\r\n" + name + '="' + value + '"');
    return s + "\r\n" + name + '="' + value + '"\r\n';
  }

  function setField(name, value) {
    var s = getSave();
    if (!s) { alert("No save yet. Start a career first."); return false; }
    setSave(replaceField(s, name, value));
    return true;
  }

  function notifyRefresh() { alert("Changes will show on refresh."); }
  function val(id) {
    var el = $(id);
    return el ? el.value.replace(/[^0-9.\-eE+]/g, "") : "0";
  }
  function add(id, delta) {
    var el = $(id);
    if (!el) return;
    var n = parseFloat(el.value);
    if (isNaN(n)) n = 0;
    el.value = String(n + delta);
  }

  function parseGmDsMap(hex) {
    if (!hex || hex.length < 16) return null;
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < hex.length; i += 2) {
      bytes[i >> 1] = parseInt(hex.substr(i, 2), 16);
    }
    var view = new DataView(bytes.buffer);
    var magic = view.getUint32(0, true);
    if (magic !== 0x00000193) return null;
    var count = view.getUint32(4, true);
    var pos = 8;
    var entries = [];
    var map = {};

    function readItem() {
      var type = view.getUint32(pos, true);
      pos += 4;
      if (type === 0) {
        var f = view.getFloat64(pos, true);
        pos += 8;
        return { type: 0, val: f };
      } else if (type === 1) {
        var len = view.getUint32(pos, true);
        pos += 4;
        var str = "";
        for (var j = 0; j < len; j++) {
          str += String.fromCharCode(bytes[pos + j]);
        }
        pos += len;
        return { type: 1, val: str };
      }
      return { type: type, val: 0 };
    }

    for (var c = 0; c < count; c++) {
      var k = readItem();
      var v = readItem();
      entries.push({ key: k, val: v });
      map[String(k.val)] = v.val;
    }
    return { entries: entries, map: map };
  }

  function serializeGmDsMap(parsed) {
    var chunks = [];
    function pushU32(n) {
      var b = new Uint8Array(4);
      new DataView(b.buffer).setUint32(0, n, true);
      chunks.push(b);
    }
    function pushF64(n) {
      var b = new Uint8Array(8);
      new DataView(b.buffer).setFloat64(0, Number(n) || 0, true);
      chunks.push(b);
    }
    function pushStr(s) {
      s = String(s);
      pushU32(s.length);
      var b = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
      chunks.push(b);
    }
    pushU32(0x00000193);
    pushU32(parsed.entries.length);
    for (var i = 0; i < parsed.entries.length; i++) {
      var e = parsed.entries[i];
      pushU32(e.key.type);
      if (e.key.type === 0) pushF64(e.key.val);
      else pushStr(e.key.val);
      pushU32(e.val.type);
      if (e.val.type === 0) pushF64(e.val.val);
      else pushStr(e.val.val);
    }
    var out = "";
    for (var c = 0; c < chunks.length; c++) {
      for (var b = 0; b < chunks[c].length; b++) {
        var h = chunks[c][b].toString(16).toUpperCase();
        out += h.length === 1 ? "0" + h : h;
      }
    }
    return out;
  }

  function updateGmMapKey(parsed, keyName, newVal, forceType) {
    for (var i = 0; i < parsed.entries.length; i++) {
      if (String(parsed.entries[i].key.val) === keyName) {
        if (forceType !== undefined) parsed.entries[i].val.type = forceType;
        parsed.entries[i].val.val = parsed.entries[i].val.type === 0 ? (Number(newVal) || 0) : String(newVal);
        parsed.map[keyName] = parsed.entries[i].val.val;
        return;
      }
    }
    var t = forceType !== undefined ? forceType : (typeof newVal === "number" ? 0 : 1);
    var v = t === 0 ? (Number(newVal) || 0) : String(newVal);
    parsed.entries.push({ key: { type: 1, val: keyName }, val: { type: t, val: v } });
    parsed.map[keyName] = v;
  }

  function gmColorToCss(raw) {
    var s = String(raw || "#ffffff").replace(/^[$#]/, "");
    if (s.length === 2) s = s + s + s;
    if (s.length < 6) s = (s + "000000").slice(0, 6);
    return "#" + s.slice(0, 6).toLowerCase();
  }

  function cssToGmColor(hex) {
    var s = String(hex || "#ffffff").replace(/^[$#]/, "").toLowerCase();
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (s.length < 6) s = (s + "000000").slice(0, 6);
    return "$" + s.slice(0, 6);
  }

  var currentTeamIdx = 0;
  var currentKitIdx = 0;
  var kitStore = {};

  var COLOR_FIELDS = ["helmet", "logo", "shirt", "sleeve", "pants", "stripe", "socks1", "socks2"];
  COLOR_FIELDS.forEach(function (field) {
    var picker = $("kc-" + field + "-p");
    var text = $("kc-" + field + "-t");
    if (picker && text) {
      picker.oninput = function () {
        text.value = picker.value.toLowerCase();
        saveCurrentKitToCache();
      };
      text.onchange = function () {
        var clean = gmColorToCss(text.value);
        text.value = clean;
        picker.value = clean;
        saveCurrentKitToCache();
      };
    }
  });

  var ezPicker = $("te-endzone-p");
  var ezText = $("te-endzone-t");
  if (ezPicker && ezText) {
    ezPicker.oninput = function () { ezText.value = ezPicker.value.toLowerCase(); };
    ezText.onchange = function () {
      var clean = gmColorToCss(ezText.value);
      ezText.value = clean;
      ezPicker.value = clean;
    };
  }

  function getKitCacheKey(teamIdx, kitIdx) {
    return "jax_kit_" + teamIdx + "_" + kitIdx;
  }

  function saveCurrentKitToCache() {
    var obj = {};
    COLOR_FIELDS.forEach(function (f) {
      var el = $("kc-" + f + "-t");
      obj[f] = el ? el.value : "#ffffff";
    });
    kitStore[currentTeamIdx + "_" + currentKitIdx] = obj;
    try { localStorage.setItem(getKitCacheKey(currentTeamIdx, currentKitIdx), JSON.stringify(obj)); } catch (e) {}
  }

  function applyKitObjToUI(obj) {
    COLOR_FIELDS.forEach(function (f) {
      var c = gmColorToCss(obj[f] || "#ffffff");
      setVal("kc-" + f + "-p", c);
      setVal("kc-" + f + "-t", c);
    });
  }

  function loadKitFromTeamMap(teamIdx, kitIdx, map) {
    var cacheKey = teamIdx + "_" + kitIdx;
    if (kitStore[cacheKey]) {
      applyKitObjToUI(kitStore[cacheKey]);
      return;
    }
    try {
      var saved = JSON.parse(localStorage.getItem(getKitCacheKey(teamIdx, kitIdx)) || "null");
      if (saved) {
        kitStore[cacheKey] = saved;
        applyKitObjToUI(saved);
        return;
      }
    } catch (e) {}

    var helm = gmColorToCss(map.colhelmet || "$ffffff");
    var shirt = gmColorToCss(map.colshirt || "$003087");
    var pants = gmColorToCss(map.colpants || "$ffffff");
    var tert = gmColorToCss(map.coltertiary || "$c60c30");

    if (kitIdx === 1) {
      applyKitObjToUI({ helmet: helm, logo: shirt, shirt: "#ffffff", sleeve: tert, pants: shirt, stripe: tert, socks1: shirt, socks2: "#ffffff" });
    } else if (kitIdx === 2) {
      applyKitObjToUI({ helmet: helm, logo: tert, shirt: tert, sleeve: shirt, pants: pants, stripe: shirt, socks1: tert, socks2: shirt });
    } else if (kitIdx === 3) {
      applyKitObjToUI({ helmet: shirt, logo: tert, shirt: shirt, sleeve: tert, pants: shirt, stripe: tert, socks1: shirt, socks2: tert });
    } else {
      applyKitObjToUI({ helmet: helm, logo: shirt, shirt: shirt, sleeve: tert, pants: pants, stripe: tert, socks1: shirt, socks2: shirt });
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll(".kit-tab"), function (btn) {
    btn.onclick = function () {
      saveCurrentKitToCache();
      Array.prototype.forEach.call(document.querySelectorAll(".kit-tab"), function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      currentKitIdx = parseInt(btn.getAttribute("data-kit"), 10) || 0;
      var parsed = parseGmDsMap(getField("teamlist_" + currentTeamIdx, ""));
      loadKitFromTeamMap(currentTeamIdx, currentKitIdx, parsed ? parsed.map : {});
    };
  });

  function populateTeamSelect() {
    var sel = $("te-select");
    if (!sel) return;
    var prev = sel.value || "0";
    sel.innerHTML = "";
    for (var i = 0; i < 32; i++) {
      var parsed = parseGmDsMap(getField("teamlist_" + i, ""));
      var tName = parsed && parsed.map.name ? parsed.map.name : ("Team " + i);
      var opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = i + ": " + tName;
      sel.appendChild(opt);
    }
    sel.value = prev;
  }

  function loadTeamIntoEditor(idx) {
    currentTeamIdx = Math.max(0, Math.min(31, parseInt(idx, 10) || 0));
    setVal("te-select", String(currentTeamIdx));
    var parsed = parseGmDsMap(getField("teamlist_" + currentTeamIdx, ""));
    if (!parsed) return;
    var m = parsed.map;
    setVal("te-name", m.name || "");
    setVal("te-tla", m.tla || "");
    setVal("te-roof", m.roof !== undefined ? m.roof : "0");
    setVal("te-rain", m.rainfall !== undefined ? m.rainfall : "40");
    setVal("te-snow", m.snowfall !== undefined ? m.snowfall : "0");
    setVal("te-hstyle", m.helmet !== undefined ? m.helmet : "0");
    setVal("te-conf", m.conference !== undefined ? m.conference : "0");
    setVal("te-div", m.division !== undefined ? m.division : "0");
    setVal("te-off", m.offense !== undefined ? m.offense : "5");
    setVal("te-def", m.defense !== undefined ? m.defense : "5");
    setVal("te-wins", m.wins !== undefined ? m.wins : "0");
    setVal("te-losses", m.losses !== undefined ? m.losses : "0");
    setVal("te-ties", m.ties !== undefined ? m.ties : "0");
    var ez = gmColorToCss(m.colshirt || "$0202d9");
    setVal("te-endzone-p", ez);
    setVal("te-endzone-t", ez);
    loadKitFromTeamMap(currentTeamIdx, currentKitIdx, m);
  }

  on("te-select", "onchange", function () { loadTeamIntoEditor(this.value); });
  on("te-load-mine", "onclick", function () {
    var myId = parseInt(getField("myteam_id", "0"), 10) || 0;
    loadTeamIntoEditor(myId);
  });
  on("te-roof-tgl", "onclick", function () {
    var el = $("te-roof");
    if (el) el.value = String(((parseInt(el.value, 10) || 0) + 1) % 3);
  });
  on("te-hstyle-tgl", "onclick", function () {
    var el = $("te-hstyle");
    if (el) el.value = String(((parseInt(el.value, 10) || 0) + 1) % 2);
  });
  on("te-conf-tgl", "onclick", function () {
    var el = $("te-conf");
    if (el) el.value = el.value === "1" ? "0" : "1";
  });
  on("te-div-plus", "onclick", function () {
    var el = $("te-div");
    if (el) el.value = String(Math.min(3, (parseInt(el.value, 10) || 0) + 1));
  });
  on("te-div-minus", "onclick", function () {
    var el = $("te-div");
    if (el) el.value = String(Math.max(0, (parseInt(el.value, 10) || 0) - 1));
  });
  on("te-copy-kits", "onclick", function () {
    saveCurrentKitToCache();
    var src = kitStore[currentTeamIdx + "_" + currentKitIdx];
    for (var k = 0; k < 4; k++) {
      kitStore[currentTeamIdx + "_" + k] = Object.assign({}, src);
      try { localStorage.setItem(getKitCacheKey(currentTeamIdx, k), JSON.stringify(src)); } catch (e) {}
    }
    alert("Copied current kit to Home, Away, Alt, and Rush!");
  });

  on("te-apply", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet. Start a career first."); return; }
    var parsed = parseGmDsMap(getField("teamlist_" + currentTeamIdx, ""));
    if (!parsed) { alert("Could not read team data."); return; }
    saveCurrentKitToCache();

    var nameEl = $("te-name"), tlaEl = $("te-tla");
    var name = (nameEl ? nameEl.value.trim() : "") || "Team";
    var tla = (tlaEl ? tlaEl.value.trim().toUpperCase().slice(0, 4) : "") || "TM";
    updateGmMapKey(parsed, "name", name, 1);
    updateGmMapKey(parsed, "tla", tla, 1);
    updateGmMapKey(parsed, "colhelmet", cssToGmColor($("kc-helmet-t") ? $("kc-helmet-t").value : "#ffffff"), 1);
    updateGmMapKey(parsed, "colshirt", cssToGmColor($("kc-shirt-t") ? $("kc-shirt-t").value : "#003087"), 1);
    updateGmMapKey(parsed, "colpants", cssToGmColor($("kc-pants-t") ? $("kc-pants-t").value : "#ffffff"), 1);
    updateGmMapKey(parsed, "coltertiary", cssToGmColor($("kc-stripe-t") ? $("kc-stripe-t").value : "#c60c30"), 1);
    updateGmMapKey(parsed, "roof", String(parseInt(val("te-roof"), 10) || 0), 1);
    updateGmMapKey(parsed, "rainfall", String(parseInt(val("te-rain"), 10) || 0), 1);
    updateGmMapKey(parsed, "snowfall", String(parseInt(val("te-snow"), 10) || 0), 1);
    updateGmMapKey(parsed, "helmet", String(parseInt(val("te-hstyle"), 10) || 0), 1);
    updateGmMapKey(parsed, "conference", String(Math.max(0, Math.min(1, parseInt(val("te-conf"), 10) || 0))), 1);
    updateGmMapKey(parsed, "division", String(Math.max(0, Math.min(3, parseInt(val("te-div"), 10) || 0))), 1);
    updateGmMapKey(parsed, "offense", parseFloat(val("te-off")) || 1, 0);
    updateGmMapKey(parsed, "defense", parseFloat(val("te-def")) || 1, 0);
    updateGmMapKey(parsed, "wins", parseInt(val("te-wins"), 10) || 0, 0);
    updateGmMapKey(parsed, "losses", parseInt(val("te-losses"), 10) || 0, 0);
    updateGmMapKey(parsed, "ties", parseInt(val("te-ties"), 10) || 0, 0);

    s = replaceField(s, "teamlist_" + currentTeamIdx, serializeGmDsMap(parsed));
    setSave(s);
    populateTeamSelect();
    notifyRefresh();
  });

  var NAME_PRESETS = {
    classic: ["Buffalo", "Miami", "New England", "New York J", "Denver", "Kansas City", "Los Angeles C", "Las Vegas", "Baltimore", "Cincinnati", "Cleveland", "Pittsburgh", "Houston", "Indianapolis", "Jacksonville", "Tennessee", "Dallas", "New York G", "Philadelphia", "Washington", "Arizona", "Los Angeles R", "San Francisco", "Seattle", "Chicago", "Detroit", "Green Bay", "Minnesota", "Atlanta", "Carolina", "New Orleans", "Tampa Bay"],
    highschool: ["Oak Ridge", "Westview", "Central High", "Riverdale", "Pinecrest", "Northside", "Eastlake", "Southport", "Lincoln Prep", "Valley Forge", "Cedar Grove", "Brookside", "Bayside", "Hillcrest", "Maple Grove", "Springdale", "Fairview", "Crestwood", "Lakeview", "Meadowbrook", "Sunnyside", "Heritage", "Liberty", "Freedom", "Jefferson", "Roosevelt", "Madison", "Hamilton", "Franklin", "Monterey", "Santa Cruz", "Visalia"],
    college: ["Alabama", "Georgia", "Ohio State", "Michigan", "Texas", "Oklahoma", "USC", "Oregon", "LSU", "Florida", "Clemson", "Florida St", "Notre Dame", "Penn State", "Tennessee", "Auburn", "Texas A&M", "Miami FL", "Washington", "Utah", "Wisconsin", "Iowa", "Nebraska", "Colorado", "UCLA", "Stanford", "Boise State", "UCF", "TCU", "Baylor", "Ole Miss", "Kentucky"],
    animals: ["Wolves", "Bears", "Eagles", "Lions", "Tigers", "Panthers", "Sharks", "Falcons", "Hawks", "Ravens", "Cobras", "Vipers", "Stallions", "Mustangs", "Broncos", "Bulls", "Rams", "Jaguars", "Cougars", "Bobcats", "Grizzlies", "Huskies", "Bulldogs", "Wolverines", "Badgers", "Gators", "Hornets", "Scorpions", "Raptors", "Condors", "Owls", "Foxes"],
    weather: ["Thunder", "Lightning", "Storm", "Hurricanes", "Tornadoes", "Cyclones", "Blizzard", "Avalanche", "Tsunami", "Earthquake", "Wildfire", "Inferno", "Heatwave", "Frost", "Ice", "Glacier", "Tempest", "Monsoon", "Typhoon", "Gale", "Breeze", "Sun", "Solar", "Eclipse", "Comets", "Meteors", "Nebula", "Nova", "Quake", "Tremor", "Flood", "Drought"],
    metro: ["NYC", "LAX", "CHI", "DFW", "HOU", "WAS", "MIA", "PHI", "ATL", "BOS", "PHX", "SFO", "RIV", "DET", "SEA", "MSP", "SAN", "TPA", "DEN", "STL", "BAL", "CLT", "ORL", "SAS", "POR", "SAC", "PIT", "LAS", "AUS", "CIN", "KCI", "CLE"],
    retro: ["Bulldozers", "Blitz", "Crush", "Destroyers", "Enforcers", "Fury", "Gladiators", "Hammers", "Ironmen", "Juggernauts", "Knights", "Legends", "Marauders", "Outlaws", "Phantoms", "Rebels", "Sentinels", "Titans", "Valkyries", "Warriors", "Xtreme", "Zeus", "Aces", "Bandits", "Champions", "Dynasty", "Empire", "Force", "Giants", "Heroes", "Invaders", "Kings"]
  };

  function randHex() {
    var h = Math.floor(Math.random() * 0xffffff).toString(16);
    while (h.length < 6) h = "0" + h;
    return "$" + h;
  }

  function makeTla(name) {
    var clean = name.replace(/[^A-Za-z]/g, "").toUpperCase();
    return (clean + "XXX").slice(0, 3);
  }

  function randomizeTeamInSave(s, idx, namesOnly) {
    var parsed = parseGmDsMap(getField("teamlist_" + idx, ""));
    if (!parsed) return s;
    var presetEl = $("te-preset");
    var presetKey = (presetEl ? presetEl.value : "classic") || "classic";
    var pool = NAME_PRESETS[presetKey] || NAME_PRESETS.classic;
    var pickedName = pool[idx % pool.length];
    if (namesOnly) {
      pickedName = pool[Math.floor(Math.random() * pool.length)];
    }
    updateGmMapKey(parsed, "name", pickedName, 1);
    updateGmMapKey(parsed, "tla", makeTla(pickedName), 1);
    if (!namesOnly) {
      var c1 = randHex(), c2 = randHex(), c3 = randHex();
      updateGmMapKey(parsed, "colhelmet", c1, 1);
      updateGmMapKey(parsed, "colshirt", c2, 1);
      updateGmMapKey(parsed, "colpants", c3, 1);
      updateGmMapKey(parsed, "coltertiary", c1, 1);
      updateGmMapKey(parsed, "offense", Math.floor(Math.random() * 10) + 1, 0);
      updateGmMapKey(parsed, "defense", Math.floor(Math.random() * 10) + 1, 0);
    }
    return replaceField(s, "teamlist_" + idx, serializeGmDsMap(parsed));
  }

  on("te-rand-one", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = randomizeTeamInSave(s, currentTeamIdx, false);
    setSave(s);
    populateTeamSelect();
    loadTeamIntoEditor(currentTeamIdx);
    notifyRefresh();
  });

  on("te-rand-all", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    for (var i = 0; i < 32; i++) s = randomizeTeamInSave(s, i, false);
    setSave(s);
    populateTeamSelect();
    loadTeamIntoEditor(currentTeamIdx);
    notifyRefresh();
  });

  on("te-rand-names", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    for (var i = 0; i < 32; i++) s = randomizeTeamInSave(s, i, true);
    setSave(s);
    populateTeamSelect();
    loadTeamIntoEditor(currentTeamIdx);
    notifyRefresh();
  });

  on("te-reload-data", "onclick", function () {
    populateTeamSelect();
    loadTeamIntoEditor(currentTeamIdx);
    alert("Reloaded team data from save.");
  });

  on("cd-apply", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    function gv(id, fb) { var e = $(id); return (e ? e.value.trim() : "") || fb; }
    s = replaceField(s, "name_conf1", gv("cd-conf0", "AFC"));
    s = replaceField(s, "name_conf2", gv("cd-conf1", "NFC"));
    s = replaceField(s, "name_div1", gv("cd-d0", "East"));
    s = replaceField(s, "name_div2", gv("cd-d1", "West"));
    s = replaceField(s, "name_div3", gv("cd-d2", "North"));
    s = replaceField(s, "name_div4", gv("cd-d3", "South"));
    s = replaceField(s, "name_div1b", gv("cd-d4", "East"));
    s = replaceField(s, "name_div2b", gv("cd-d5", "West"));
    s = replaceField(s, "name_div3b", gv("cd-d6", "North"));
    s = replaceField(s, "name_div4b", gv("cd-d7", "South"));
    setSave(s);
    notifyRefresh();
  });

  on("sp-pre-plus", "onclick", function () {
    var el = $("sp-pre");
    if (el) el.value = String(Math.min(4, (parseInt(el.value, 10) || 0) + 1));
  });
  on("sp-pre-minus", "onclick", function () {
    var el = $("sp-pre");
    if (el) el.value = String(Math.max(0, (parseInt(el.value, 10) || 0) - 1));
  });

  on("sp-apply-wk", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    var wk = Math.max(1, parseInt(val("sp-week"), 10) || 1);
    var stg = Math.max(0, parseInt(val("sp-stage"), 10) || 1);
    var po = Math.max(0, parseInt(val("sp-playoffs"), 10) || 0);
    s = replaceField(s, "week", String(wk));
    s = replaceField(s, "stage", String(stg));
    s = replaceField(s, "playoffs", String(po));
    setSave(s);
    notifyRefresh();
  });

  on("sp-wk-plus", "onclick", function () {
    var el = $("sp-week");
    var next = (parseInt(el ? el.value : "1", 10) || 1) + 1;
    if (el) el.value = String(next);
    if (setField("week", String(next))) notifyRefresh();
  });

  on("sp-reset", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = replaceField(s, "week", "1");
    s = replaceField(s, "stage", "1");
    s = replaceField(s, "playoffs", "0");
    for (var i = 0; i < 32; i++) {
      var p = parseGmDsMap(getField("teamlist_" + i, ""));
      if (p) {
        updateGmMapKey(p, "wins", 0, 0);
        updateGmMapKey(p, "losses", 0, 0);
        updateGmMapKey(p, "ties", 0, 0);
        s = replaceField(s, "teamlist_" + i, serializeGmDsMap(p));
      }
    }
    setSave(s);
    syncValues();
    notifyRefresh();
  });

  function balanceConferencesInSave(s) {
    for (var i = 0; i < 32; i++) {
      var p = parseGmDsMap(getField("teamlist_" + i, ""));
      if (p) {
        var conf = i < 16 ? "0" : "1";
        var div = String(Math.floor((i % 16) / 4));
        updateGmMapKey(p, "conference", conf, 1);
        updateGmMapKey(p, "division", div, 1);
        s = replaceField(s, "teamlist_" + i, serializeGmDsMap(p));
      }
    }
    return s;
  }

  on("sp-bal-conf", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = balanceConferencesInSave(s);
    setSave(s);
    loadTeamIntoEditor(currentTeamIdx);
    notifyRefresh();
  });

  on("sp-force-po", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = replaceField(s, "last_week_regular", "18");
    s = replaceField(s, "first_week_playoffs", "19");
    s = replaceField(s, "week", "19");
    s = replaceField(s, "stage", "1");
    s = replaceField(s, "playoffs", "1");
    setSave(s);
    syncValues();
    notifyRefresh();
  });

  on("sp-fix-wc", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = balanceConferencesInSave(s);
    s = replaceField(s, "last_week_regular", "18");
    s = replaceField(s, "first_week_playoffs", "19");
    s = replaceField(s, "week", "19");
    s = replaceField(s, "stage", "1");
    s = replaceField(s, "playoffs", "1");
    setSave(s);
    syncValues();
    notifyRefresh();
  });

  on("sp-recreate-po", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = replaceField(s, "playoffs", "1");
    s = replaceField(s, "week", "19");
    s = replaceField(s, "stage", "1");
    setSave(s);
    syncValues();
    notifyRefresh();
  });

  on("sp-finish-reg", "onclick", function () {
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    var lastReg = getField("last_week_regular", "18");
    s = replaceField(s, "week", lastReg);
    s = replaceField(s, "stage", "1");
    s = replaceField(s, "playoffs", "0");
    setSave(s);
    syncValues();
    notifyRefresh();
  });

  function syncValues() {
    var save = getSave();
    setVal("v-credits", getField("coach_credit", "0"));
    setVal("v-salary", getField("salary_cap", "150"));
    setVal("v-fans", getField("fans", "30"));
    setVal("v-roster", String(Math.min(parseInt(getField("roster", "0"), 10) || 0, rosterRecordCount(save))));
    setVal("v-draft", getField("draft_picks_0", "0"));
    setVal("v-fac", getField("facility_stadium", "1"));

    var speedEl = $("v-speed");
    if (speedEl) {
      speedEl.value = gameplayMods.playerSpeedMult;
      var lbl = $("v-speed-label");
      if (lbl) lbl.textContent = Number(gameplayMods.playerSpeedMult).toFixed(1) + "x";
    }

    setVal("cd-conf0", getField("name_conf1", "AFC"));
    setVal("cd-conf1", getField("name_conf2", "NFC"));
    setVal("cd-d0", getField("name_div1", "East"));
    setVal("cd-d1", getField("name_div2", "West"));
    setVal("cd-d2", getField("name_div3", "North"));
    setVal("cd-d3", getField("name_div4", "South"));
    setVal("cd-d4", getField("name_div1b", "East"));
    setVal("cd-d5", getField("name_div2b", "West"));
    setVal("cd-d6", getField("name_div3b", "North"));
    setVal("cd-d7", getField("name_div4b", "South"));

    setVal("sp-week", getField("week", "1"));
    setVal("sp-stage", getField("stage", "1"));
    setVal("sp-playoffs", getField("playoffs", "0"));

    populateTeamSelect();
    loadTeamIntoEditor(currentTeamIdx);
  }

  function clearGameDialogs(controller) {
    [46, 38, 47, 4].forEach(function (objectId) {
      if (typeof window._cr === "function") window._cr(controller, objectId);
    });
  }

  function maxTeamMorale() {
    if (typeof window._si !== "function" || typeof window._wi !== "function" || typeof window._zi !== "function" || typeof window._Yi !== "function") return;
    try {
      eachList(window._si(64), function (team) {
        if (!team) return;
        [team._Ln, team._Pz].forEach(function (roster) {
          if (roster === undefined || roster === null) return;
          for (var index = 0; index < window._wi(roster); index++) {
            var player = window._zi(roster, index);
            if (player !== undefined && player !== null) window._Yi(player, "attitude", 100);
          }
        });
      });
    } catch (err) {}
  }

  if (openBtn) {
    openBtn.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openMenu();
    };
  }
  on("jax-x", "onclick", function () { closeMenu(); });

  if (panel) {
    panel.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key !== "Tab") return;
      if (!isTypingBox(e.target)) {
        e.preventDefault();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      }
    });
    panel.addEventListener("keyup", function (e) { e.stopPropagation(); });
    panel.addEventListener("keypress", function (e) { e.stopPropagation(); });
    panel.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    panel.addEventListener("click", function (e) { e.stopPropagation(); });

    Array.prototype.forEach.call(panel.querySelectorAll("[data-mod]"), function (input) {
      input.checked = !!gameplayMods[input.getAttribute("data-mod")];
      input.onchange = function () {
        var name = input.getAttribute("data-mod");
        gameplayMods[name] = input.checked;
        if (name === "freezeClock" && !input.checked) frozenClock = null;
        if (name === "freezeClock" && input.checked) {
          var m = activeMatch();
          if (m) frozenClock = { minutes: m._r11, seconds: m._s11, quarter: m._Wy };
        }
        saveGameplayMods();
      };
    });
  }

  var speedSlider = $("v-speed");
  if (speedSlider) {
    speedSlider.max = 3;
    speedSlider.value = gameplayMods.playerSpeedMult;
    var sLbl = $("v-speed-label");
    if (sLbl) sLbl.textContent = Number(gameplayMods.playerSpeedMult).toFixed(1) + "x";
    speedSlider.oninput = function () {
      var v = parseFloat(this.value);
      if (isNaN(v)) v = 1;
      v = Math.max(1, Math.min(v, 3));
      gameplayMods.playerSpeedMult = v;
      if (sLbl) sLbl.textContent = v.toFixed(1) + "x";
      saveGameplayMods();
    };
  }

  on("a-give-td", "onclick", function () {
    var match = activeMatch();
    if (!match) { alert("You must be in a game."); return; }
    alert("Give td is running now. Close the menu when you are ready.");
    var controller = activeController();
    if (!controller || typeof window._hB !== "function") return;
    clearGameDialogs(controller);
    match._6F = 40;
    match._l61 = 10;
    match._UD = match._0z;
    if (match._t11 >= 6) match._t11 = 1;
    setGamePaused(false);
    window._hB(controller, controller, 1);
  });

  on("a-win-game", "onclick", function () {
    var match = activeMatch();
    if (!match) { alert("You must be in a game."); return; }
    alert("Win Game is running now. Close the menu when you are ready.");
    var controller = activeController();
    if (!controller || typeof window._5g1 !== "function") return;
    if (match._Sb1 && match._0z !== undefined) {
      var playerSide = match._0z;
      var opponentSide = playerSide ? 0 : 1;
      match._Sb1[playerSide] = 67;
      match._Sb1[opponentSide] = 0;
    }
    window._5g1(controller, controller);
  });

  on("a-morale-max", "onclick", function () {
    maxTeamMorale();
    alert("Team morale is now maxed.");
  });

  on("c-plus", "onclick", function () { add("v-credits", 1000); });
  on("c-minus", "onclick", function () { add("v-credits", -1000); });
  on("c-100", "onclick", function () { add("v-credits", 100); });
  on("c-500", "onclick", function () { add("v-credits", 500); });
  on("c-1000", "onclick", function () { add("v-credits", 1000); });
  on("s-plus", "onclick", function () { add("v-salary", 100000); });
  on("s-minus", "onclick", function () { add("v-salary", -100000); });
  on("f-plus", "onclick", function () { add("v-fans", 5); });
  on("f-minus", "onclick", function () { add("v-fans", -5); });
  on("r-plus", "onclick", function () { add("v-roster", 1); });
  on("r-minus", "onclick", function () { add("v-roster", -1); });
  on("d-plus", "onclick", function () { add("v-draft", 1); });
  on("d-minus", "onclick", function () { add("v-draft", -1); });
  on("fac-plus", "onclick", function () { add("v-fac", 1); });
  on("fac-minus", "onclick", function () { add("v-fac", -1); });

  on("a-credits", "onclick", function () { if (setField("coach_credit", val("v-credits"))) notifyRefresh(); });
  on("a-salary", "onclick", function () { if (setField("salary_cap", val("v-salary"))) notifyRefresh(); });
  on("a-fans", "onclick", function () { if (setField("fans", val("v-fans"))) notifyRefresh(); });
  on("a-roster", "onclick", function () {
    var save = getSave();
    var requested = parseInt(val("v-roster"), 10);
    var available = rosterRecordCount(save);
    if (isNaN(requested)) requested = 0;
    requested = Math.max(0, Math.min(requested, available));
    setVal("v-roster", String(requested));
    if (setField("roster", String(requested))) notifyRefresh();
  });
  on("a-draft", "onclick", function () {
    var v = val("v-draft");
    var s = getSave();
    if (!s) { alert("No save yet."); return; }
    s = replaceField(s, "draft_picks_0", v);
    s = replaceField(s, "draft_picks_1", v);
    s = replaceField(s, "draft_picks_2", v);
    setSave(s);
    notifyRefresh();
  });

  function setFacilities(v) {
    var s = getSave();
    if (!s) { alert("No save yet."); return false; }
    ["facility_stadium", "facility_upgraded_stadium", "facility_training", "facility_upgraded_training", "facility_rehab", "facility_upgraded_rehab"].forEach(function (k) {
      s = replaceField(s, k, v);
    });
    setSave(s);
    return true;
  }

  on("a-fac", "onclick", function () { if (setFacilities(val("v-fac"))) notifyRefresh(); });
  on("a-fac-max", "onclick", function () {
    setVal("v-fac", "10");
    if (setFacilities("10")) notifyRefresh();
  });
  on("a-fac-reset", "onclick", function () {
    setVal("v-fac", "1");
    if (setFacilities("1")) notifyRefresh();
  });
    function collectExportData() {
    saveGameplayMods();
    var data = { localStorage: {} };
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k) continue;
      data.localStorage[k] = localStorage.getItem(k);
    }
    return data;
  }

  function applyImportData(obj) {
    if (!obj || !obj.localStorage) return false;
    Object.keys(obj.localStorage).forEach(function (k) {
      localStorage.setItem(k, obj.localStorage[k]);
    });
    return true;
  }

  function exportFileName(raw) {
    var name = String(raw || "").trim();
    name = name.replace(/\\/g, "/").split("/").pop();
    name = name.replace(/[<>:"|?*\u0000-\u001f]/g, "");
    name = name.replace(/(\.[A-Za-z0-9]+)+$/, "");
    name = name.replace(/[^\w\s.-]/g, "").replace(/\s+/g, " ").trim();
    if (!name) name = "retrobowl-save";
    return name + ".json";
  }

  function downloadExport(filename) {
    var data = collectExportData();
    if (!data.localStorage || !Object.keys(data.localStorage).length) {
      alert("Nothing to export.");
      return;
    }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  on("a-export", "onclick", function () {
    if (exportName) exportName.value = "retrobowl-save";
    if (exportBox) exportBox.classList.add("show");
  });
  on("export-cancel", "onclick", function () { if (exportBox) exportBox.classList.remove("show"); });
  on("export-ok", "onclick", function () {
    var filename = exportFileName(exportName ? exportName.value : "retrobowl-save");
    if (exportBox) exportBox.classList.remove("show");
    downloadExport(filename);
  });
  on("a-import", "onclick", function () {
    var fi = $("f-import");
    if (fi) fi.click();
  });
  on("f-import", "onchange", function (e) {
    var f = e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var t = r.result;
        var loaded = false;
        try {
          var o = JSON.parse(t);
          if (o && o.localStorage) loaded = applyImportData(o);
        } catch (err) {}
        if (!loaded && t.indexOf("coach_credit=") !== -1) {
          localStorage.setItem(findSaveKey(), t);
          loaded = true;
        }
        if (!loaded) { alert("Could not read that file."); return; }
        location.reload();
      } catch (err) { alert("Import failed."); }
    };
    r.readAsText(f);
    e.target.value = "";
  });
  on("a-reload", "onclick", function () { location.reload(); });

  window.addEventListener("keydown", function (e) {
    if (e.key === "Tab" && panel && panel.classList.contains("open") && !isTypingBox(e.target)) e.preventDefault();
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      cycleSlashUI();
    }
  });

  syncValues();

  var alertBox = $("jax-alert");
  if (alertBox && !localStorage.getItem("jax_starter_prompted")) {
    alertBox.classList.add("show");
  }
  on("alert-no", "onclick", function () {
    localStorage.setItem("jax_starter_prompted", "1");
    if (alertBox) alertBox.classList.remove("show");
  });
  on("alert-yes", "onclick", function () {
    localStorage.setItem("jax_starter_prompted", "1");
    fetch("saves/starter.json")
      .then(function (r) { return r.json(); })
      .then(function (o) {
        if (o.localStorage) {
          Object.keys(o.localStorage).forEach(function (k) {
            localStorage.setItem(k, o.localStorage[k]);
          });
        }
        location.reload();
      })
      .catch(function () {
        alert("Could not load starter save.");
        if (alertBox) alertBox.classList.remove("show");
      });
  });
})();
