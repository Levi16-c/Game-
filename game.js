(() => {
  "use strict";

  // =========================================================================
  // DOM Elements
  // =========================================================================
  const wrapper = document.getElementById("game-wrapper");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const hpText = document.getElementById("hp-text");
  const hpFill = document.getElementById("hp-fill");
  const xpFill = document.getElementById("xp-fill");
  const levelBadge = document.getElementById("level-badge");
  const waveText = document.getElementById("wave-text");
  const enemiesText = document.getElementById("enemies-text");
  const weaponPill = document.getElementById("weapon-pill");
  const goldText = document.getElementById("gold-text");
  const killsText = document.getElementById("kills-text");

  const bossHud = document.getElementById("boss-hud");
  const bossNameEl = document.getElementById("boss-name");
  const bossHpText = document.getElementById("boss-hp-text");
  const bossHpFill = document.getElementById("boss-hp-fill");
  const toastEl = document.getElementById("toast");

  const touchControls = document.getElementById("touch-controls");
  const joystickZone = document.getElementById("joystick-zone");
  const joystickKnob = document.getElementById("joystick-knob");
  const btnAttack = document.getElementById("btn-attack");
  const attackIconSword = document.getElementById("attack-icon-sword");
  const attackIconBow = document.getElementById("attack-icon-bow");
  const attackTag = document.getElementById("attack-tag");
  const btnDodge = document.getElementById("btn-dodge");
  const dodgeCdText = document.getElementById("dodge-cd-text");
  const btnUltimate = document.getElementById("btn-ultimate");
  const ultCdText = document.getElementById("ult-cd-text");

  const startScreen = document.getElementById("start-screen");
  const upgradeScreen = document.getElementById("upgrade-screen");
  const upgradeOptions = document.getElementById("upgrade-options");
  const shopScreen = document.getElementById("shop-screen");
  const shopGoldVal = document.getElementById("shop-gold-val");
  const shopItemBtns = Array.from(document.querySelectorAll(".shop-item-btn"));
  const shopCloseBtn = document.getElementById("shop-close-btn");
  const pauseScreen = document.getElementById("pause-screen");
  const gameoverScreen = document.getElementById("gameover-screen");

  const weaponCards = Array.from(document.querySelectorAll(".weapon-card"));
  const bestRecordEl = document.getElementById("best-record");
  const bestWaveVal = document.getElementById("best-wave-val");
  const bestKillsVal = document.getElementById("best-kills-val");
  const finalWaveEl = document.getElementById("final-wave");
  const finalKillsEl = document.getElementById("final-kills");

  const startBtn = document.getElementById("start-btn");
  const shopBtn = document.getElementById("shop-btn");
  const muteBtn = document.getElementById("mute-btn");
  const soundOnIcon = muteBtn.querySelector(".icon-sound-on");
  const soundOffIcon = muteBtn.querySelector(".icon-sound-off");
  const pauseBtn = document.getElementById("pause-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const restartBtn = document.getElementById("restart-btn");

  // =========================================================================
  // Constants & Weapon Definitions
  // =========================================================================
  const BEST_KEY = "moonlit_crypt_best_v1";
  const MUTE_KEY = "moonlit_crypt_muted";
  const STATE = {
    START: "start",
    PLAYING: "playing",
    UPGRADE: "upgrade",
    SHOP: "shop",
    PAUSED: "paused",
    GAMEOVER: "gameover",
  };

  const SHOP_PRICES = {
    greatsword: 100,
    bow: 100,
    potion: 50,
    armor: 300,
  };

  // Normal skeleton has 2 HP:
  // - Greatsword deals 2 base damage (1-shots normal skeletons)
  // - Bow deals 1 base damage (2-shots normal skeletons), 5m (~140px) range
  const WEAPONS = {
    greatsword: {
      id: "greatsword",
      name: "GREATSWORD",
      kind: "melee",
      damage: 2,
      cooldown: 0.62,
      range: 112,
      arc: 2.35,
      knockback: 320,
      color: "#ffd27d",
      slashDuration: 0.22,
    },
    bow: {
      id: "bow",
      name: "HUNTER BOW",
      kind: "ranged",
      damage: 1,
      cooldown: 0.42,
      projSpeed: 640,
      maxRange: 140,
      color: "#f4a236",
      ultCooldown: 12.0,
    },
  };

  const WEAPON_IDS = Object.keys(WEAPONS);

  const BOSS_VARIANTS = [
    {
      name: "CRIMSON LICH",
      hpBase: 50,
      speed: 68,
      radius: 31,
      color: "#e6b8c4",
      accent: "#ef4b53",
      behavior: "orb",
    },
    {
      name: "LIGHTNING LORD",
      hpBase: 50,
      speed: 74,
      radius: 33,
      color: "#b8dcff",
      accent: "#7cb8ff",
      behavior: "lightning",
    },
  ];

  // =========================================================================
  // Storage & Web Audio SFX
  // =========================================================================
  function readJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = readJson(MUTE_KEY, false) === true;
    }

    ensure() {
      if (this.muted) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    playSlash(heavy) {
      const c = this.ensure();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = heavy ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(heavy ? 220 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 75 : 140, now + (heavy ? 0.18 : 0.11));
      gain.gain.setValueAtTime(heavy ? 0.16 : 0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.19 : 0.12));
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    playBow() {
      const c = this.ensure();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.1);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    playUltimate() {
      const c = this.ensure();
      if (!c) return;
      const now = c.currentTime;
      [330, 495, 660].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const t = now + i * 0.05;
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + 0.28);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.31);
      });

      // Thunderclap noise burst for lightning storm
      const duration = 0.38;
      const sampleCount = Math.floor(c.sampleRate * duration);
      const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.4);
      }
      const noise = c.createBufferSource();
      noise.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + duration);
      const nGain = c.createGain();
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(c.destination);
      noise.start(now);
      noise.stop(now + duration);
    }

    playDodge() {
      const c = this.ensure();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playHit() {
      const c = this.ensure();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    playPickup() {
      const c = this.ensure();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  const sfx = new SoundFX();

  // =========================================================================
  // Canvas & Camera Sizing
  // =========================================================================
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = 1;
  let worldScale = 1;

  function updateCanvasSize() {
    viewW = Math.max(1, wrapper.clientWidth || window.innerWidth);
    viewH = Math.max(1, wrapper.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    worldScale = Math.max(0.75, Math.min(viewW / 460, viewH / 640, 1.25));
  }

  // =========================================================================
  // Gothic World Scenery (Deterministic Props in Infinite-Feeling Arena)
  // =========================================================================
  const ARENA_HALF = 1800; // 3600x3600 cursed manor courtyard
  const props = [];
  for (let i = 0; i < 65; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const dist = 240 + ((i * 197) % (ARENA_HALF - 320));
    const kind = i % 5 === 0 ? "lantern" : i % 3 === 0 ? "tree" : "tomb";
    props.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      kind,
      scale: 0.85 + (i % 4) * 0.18,
      tilt: ((i % 7) - 3) * 0.04,
    });
  }

  // Ambient drifting gothic bats
  const bgBats = Array.from({ length: 12 }, (_, i) => ({
    x: (i - 6) * 220,
    y: ((i * 137) % 900) - 450,
    vx: 35 + (i % 4) * 14,
    phase: i * 0.9,
  }));

  // =========================================================================
  // Game State
  // =========================================================================
  let state = STATE.START;
  let selectedStartWeapon = "greatsword";
  let bestRecord = readJson(BEST_KEY, { wave: 1, kills: 0 });
  let lastTime = 0;
  let toastTimer = 0;
  let shakeTimer = 0;
  let shakeMag = 0;

  let wave = 1;
  let waveKills = 0;
  let waveSpawned = 0;
  let waveTotal = 20;
  let spawnCooldown = 0;
  let totalKills = 0;
  let normalKills = 0;
  let bossKillCounts = { "CRIMSON LICH": 0, "LIGHTNING LORD": 0 };
  let bossActive = null;

  const player = {
    x: 0,
    y: 0,
    radius: 16,
    hp: 100,
    maxHp: 100,
    armorReduction: 0,
    gold: 0,
    speed: 225,
    facingX: 1,
    facingY: 0,
    weaponId: "greatsword",
    weaponLevels: { greatsword: 1, bow: 1 },
    attackCd: 0,
    dodgeCd: 0,
    dodgeDuration: 0,
    dodgeVx: 0,
    dodgeVy: 0,
    dodgeAfterimages: [],
    invulnTimer: 0,
    ultCd: 0,
    xp: 0,
    xpNext: 12,
    level: 1,
    bonusDamage: 0,
    attackSpeedMult: 1,
  };

  let enemies = [];
  let projectiles = [];
  let enemyProjectiles = [];
  let slashes = [];
  let aoeZones = [];
  let lightningBolts = [];
  let bossLightningRings = [];
  let lightningFlash = 0;
  let pickups = [];
  let particles = [];

  // Input state (Joystick + Keyboard + Action buttons)
  const keys = new Set();
  const joystick = { active: false, pointerId: null, dx: 0, dy: 0 };
  let isAttackHeld = false;

  // =========================================================================
  // UI Sync
  // =========================================================================
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    toastTimer = 2.1;
  }

  function syncMuteUI() {
    muteBtn.setAttribute("aria-pressed", String(sfx.muted));
    soundOnIcon.classList.toggle("hidden", sfx.muted);
    soundOffIcon.classList.toggle("hidden", !sfx.muted);
  }

  function syncWeaponUI() {
    const w = WEAPONS[player.weaponId];
    const lvl = player.weaponLevels[player.weaponId];
    weaponPill.textContent = `${w.name} · LV ${lvl}`;

    const isBow = player.weaponId === "bow";
    // Ultimate button ONLY visible when Bow is equipped
    btnUltimate.classList.toggle("hidden", !isBow);
    attackIconSword.classList.toggle("hidden", isBow);
    attackIconBow.classList.toggle("hidden", !isBow);
    attackTag.textContent = isBow ? "SHOOT" : "STRIKE";
  }

  function syncHUD() {
    hpText.textContent = `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`;
    hpFill.style.width = `${Math.max(0, (player.hp / player.maxHp) * 100)}%`;
    xpFill.style.width = `${Math.min(100, (player.xp / player.xpNext) * 100)}%`;
    levelBadge.textContent = `LVL ${player.level}`;

    const remaining = Math.max(0, waveTotal - waveKills);
    waveText.textContent = `WAVE ${wave}`;
    enemiesText.textContent = bossActive ? "BOSS!" : `${remaining} LEFT`;
    goldText.textContent = String(player.gold);
    killsText.textContent = String(totalKills);

    if (bossActive && bossActive.hp > 0) {
      bossHud.classList.remove("hidden");
      bossNameEl.textContent = bossActive.name;
      bossHpText.textContent = `${Math.ceil(bossActive.hp)} / ${bossActive.maxHp}`;
      bossHpFill.style.width = `${Math.max(0, (bossActive.hp / bossActive.maxHp) * 100)}%`;
    } else {
      bossHud.classList.add("hidden");
    }

    // Dodge cooldown overlay
    if (player.dodgeCd > 0) {
      btnDodge.classList.add("on-cooldown");
      dodgeCdText.classList.remove("hidden");
      dodgeCdText.textContent = player.dodgeCd.toFixed(1);
    } else {
      btnDodge.classList.remove("on-cooldown");
      dodgeCdText.classList.add("hidden");
    }

    // Bow Ultimate cooldown overlay
    if (player.weaponId === "bow") {
      if (player.ultCd > 0) {
        btnUltimate.classList.add("on-cooldown");
        ultCdText.classList.remove("hidden");
        ultCdText.textContent = Math.ceil(player.ultCd);
      } else {
        btnUltimate.classList.remove("on-cooldown");
        ultCdText.classList.add("hidden");
      }
    }
  }

  function syncShopUI() {
    shopGoldVal.textContent = String(player.gold);
    shopItemBtns.forEach((btn) => {
      const id = btn.dataset.shop;
      const price = SHOP_PRICES[id];
      const nameEl = btn.querySelector(".shop-item-name");
      const descEl = btn.querySelector(".shop-item-desc");

      if (id === "greatsword" || id === "bow") {
        const isEquipped = player.weaponId === id;
        const maxLvl = id === "greatsword" ? 4 : 7;
        const isMaxLvl = isEquipped && player.weaponLevels[id] >= maxLvl;
        nameEl.textContent = WEAPONS[id].name;
        descEl.textContent = isMaxLvl
          ? `Already Equipped (MAX LV ${maxLvl})`
          : isEquipped
            ? `Upgrade to LV ${player.weaponLevels[id] + 1}`
            : "Swap & Equip Weapon";
        btn.disabled = player.gold < price || isMaxLvl;
      } else if (id === "potion") {
        btn.disabled = player.gold < price || player.hp >= player.maxHp;
      } else if (id === "armor") {
        const pct = Math.round(player.armorReduction * 100);
        descEl.textContent = `+30 Max HP & +15% Reduction (Current: ${pct}%)`;
        btn.disabled = player.gold < price;
      }
    });
  }

  function syncScreens() {
    const activePlay = state === STATE.PLAYING;
    if (!activePlay) isAttackHeld = false;
    startScreen.classList.toggle("hidden", state !== STATE.START);
    upgradeScreen.classList.toggle("hidden", state !== STATE.UPGRADE);
    shopScreen.classList.toggle("hidden", state !== STATE.SHOP);
    pauseScreen.classList.toggle("hidden", state !== STATE.PAUSED);
    gameoverScreen.classList.toggle("hidden", state !== STATE.GAMEOVER);

    hud.classList.toggle("hidden", state === STATE.START);
    touchControls.classList.toggle("hidden", !activePlay);

    if (state === STATE.SHOP) syncShopUI();

    if (bestRecord.kills > 0) {
      bestRecordEl.classList.remove("hidden");
      bestWaveVal.textContent = String(bestRecord.wave);
      bestKillsVal.textContent = String(bestRecord.kills);
    }
  }

  // =========================================================================
  // Start / Reset / Wave & Boss Spawning
  // =========================================================================
  function startNewRun() {
    sfx.ensure();
    wave = 1;
    waveKills = 0;
    waveSpawned = 0;
    waveTotal = 20;
    spawnCooldown = 0.2;
    totalKills = 0;
    normalKills = 0;
    bossKillCounts = { "CRIMSON LICH": 0, "LIGHTNING LORD": 0 };
    bossActive = null;
    advanceWaveIfReady.bossSpawnedForWave = null;

    player.x = 0;
    player.y = 0;
    player.hp = 100;
    player.maxHp = 100;
    player.armorReduction = 0;
    player.gold = 0;
    player.speed = 225;
    player.facingX = 1;
    player.facingY = 0;
    player.weaponId = selectedStartWeapon;
    player.weaponLevels = { greatsword: 1, bow: 1 };
    player.attackCd = 0;
    player.dodgeCd = 0;
    player.dodgeDuration = 0;
    player.dodgeAfterimages = [];
    player.invulnTimer = 0;
    player.ultCd = 0;
    player.xp = 0;
    player.xpNext = 12;
    player.level = 1;
    player.bonusDamage = 0;
    player.attackSpeedMult = 1;

    enemies = [];
    projectiles = [];
    enemyProjectiles = [];
    slashes = [];
    aoeZones = [];
    lightningBolts = [];
    bossLightningRings = [];
    lightningFlash = 0;
    pickups = [];
    particles = [];

    state = STATE.PLAYING;
    lastTime = performance.now();
    syncWeaponUI();
    syncHUD();
    syncScreens();
    showToast(`WAVE 1 — ${WEAPONS[player.weaponId].name} EQUIPPED`);
  }

  function spawnSkeleton() {
    const angle = Math.random() * Math.PI * 2;
    const dist = 340 + Math.random() * 140;
    const sx = Math.max(-ARENA_HALF + 60, Math.min(ARENA_HALF - 60, player.x + Math.cos(angle) * dist));
    const sy = Math.max(-ARENA_HALF + 60, Math.min(ARENA_HALF - 60, player.y + Math.sin(angle) * dist));

    // Normal skeletons always have 2 HP (Longsword/Katana 2-shot; Greatsword/Bow 1-shot)
    enemies.push({
      isBoss: false,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      radius: 15,
      hp: 2,
      maxHp: 2,
      speed: 86 + Math.min(55, wave * 3.5) + Math.random() * 16,
      damage: 10 + Math.floor(wave / 3) * 2,
      hitFlash: 0,
      atkTimer: 0,
    });
  }

  function spawnBoss(bossWaveNumber) {
    const variantIdx = (Math.floor(bossWaveNumber / 2) - 1) % BOSS_VARIANTS.length;
    const v = BOSS_VARIANTS[variantIdx];
    const priorKills = bossKillCounts[v.name] || 0;
    // After killing the same boss 2 times, it scales up in HP, damage, and gains evolved attacks
    const tier = priorKills >= 2 ? priorKills - 1 : 0;
    const hp = 50 + tier * 25;

    const angle = Math.random() * Math.PI * 2;
    const dist = 360;
    const bx = Math.max(-ARENA_HALF + 80, Math.min(ARENA_HALF - 80, player.x + Math.cos(angle) * dist));
    const by = Math.max(-ARENA_HALF + 80, Math.min(ARENA_HALF - 80, player.y + Math.sin(angle) * dist));

    const displayName = tier >= 1 ? `AWAKENED ${v.name}` : v.name;
    const boss = {
      isBoss: true,
      baseName: v.name,
      name: displayName,
      tier,
      attackCycle: 0,
      behavior: v.behavior,
      color: v.color,
      accent: v.accent,
      x: bx,
      y: syClamp(by),
      vx: 0,
      vy: 0,
      radius: v.radius + Math.min(8, tier * 3),
      hp,
      maxHp: hp,
      speed: v.speed + tier * 8,
      damage: 20 + tier * 6,
      hitFlash: 0,
      atkTimer: 0,
      specialTimer: v.behavior === "lightning" && player.weaponId === "bow" ? 0 : 1.0,
      chargeTimer: 0,
      chargeVx: 0,
      chargeVy: 0,
    };
    bossActive = boss;
    enemies.push(boss);
    showToast(tier >= 1 ? `EVOLVED BOSS: ${displayName}!` : `BOSS APPROACHES: ${displayName}!`);
    shakeTimer = 0.35;
    shakeMag = 8;
  }

  function syClamp(val) {
    return Math.max(-ARENA_HALF + 80, Math.min(ARENA_HALF - 80, val));
  }

  function advanceWaveIfReady() {
    if (waveKills < waveTotal) return;

    // Spawn ONE big skeleton boss after every 2 waves cleared
    if (wave % 2 === 0 && !bossActive) {
      if (!advanceWaveIfReady.bossSpawnedForWave || advanceWaveIfReady.bossSpawnedForWave !== wave) {
        advanceWaveIfReady.bossSpawnedForWave = wave;
        spawnBoss(wave);
        return;
      }
    }

    if (bossActive) return;

    wave += 1;
    waveKills = 0;
    waveSpawned = 0;
    waveTotal = 20; // Always waves of 20 normal skeletons
    spawnCooldown = 0.7;
    showToast(`WAVE ${wave} — 20 SKELETONS`);

    // Drop a random weapon item on the ground every 2 waves for variety
    if (wave % 2 === 0) {
      dropWeaponItem(player.x + (Math.random() - 0.5) * 180, player.y + (Math.random() - 0.5) * 180);
    }
  }

  // =========================================================================
  // Drops & Upgrades
  // =========================================================================
  function dropGoldCoins(x, y, amount) {
    pickups.push({
      kind: "gold",
      value: amount,
      x: Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, x)),
      y: Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, y)),
      life: 32,
      bob: Math.random() * Math.PI * 2,
    });
  }

  function dropPotionItem(x, y, healAmount = 25) {
    pickups.push({
      kind: "potion",
      value: healAmount,
      x: Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, x)),
      y: Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, y)),
      life: 28,
      bob: Math.random() * Math.PI * 2,
    });
  }
  function dropWeaponItem(x, y) {
    const id = WEAPON_IDS[Math.floor(Math.random() * WEAPON_IDS.length)];
    pickups.push({
      kind: "weapon",
      weaponId: id,
      x: Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, x)),
      y: Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, y)),
      life: 24,
      bob: Math.random() * Math.PI * 2,
    });
  }

  function dropSoulGem(x, y, value = 3) {
    pickups.push({
      kind: "xp",
      value,
      x,
      y,
      life: 25,
      bob: Math.random() * Math.PI * 2,
    });
  }

  function openUpgradeModal() {
    state = STATE.UPGRADE;
    const wId = player.weaponId;
    const wName = WEAPONS[wId].name;
    const curLvl = player.weaponLevels[wId];
    const maxLvl = wId === "greatsword" ? 4 : 7;
    const isWeaponMax = curLvl >= maxLvl;

    const choices = [
      {
        title: "Crimson Frenzy",
        desc: "+18% Attack & Bow Fire Speed",
        apply: () => {
          player.attackSpeedMult += 0.18;
        },
      },
      {
        title: "Moonlit Vitality",
        desc: "+25 Max HP and Heal 40 HP",
        apply: () => {
          player.maxHp += 25;
          player.hp = Math.min(player.maxHp, player.hp + 40);
        },
      },
      {
        title: "Phantom Boots",
        desc: "+12% Move Speed & Faster Dodge",
        apply: () => {
          player.speed = Math.round(player.speed * 1.12);
        },
      },
    ];

    if (!isWeaponMax) {
      const nextLvl = curLvl + 1;
      let desc = `Upgrade ${wName} to LV ${nextLvl} (+Damage & Reach)`;
      if (wId === "greatsword" && nextLvl === 4) {
        desc = "Upgrade GREATSWORD to LV 4 (MAX) — Unlocks 360° AOE Cleave!";
      } else if (wId === "bow" && nextLvl === 6) {
        desc = "Upgrade HUNTER BOW to LV 6 — +3m Arrow Range!";
      } else if (wId === "bow" && nextLvl === 7) {
        desc = "Upgrade HUNTER BOW to LV 7 (MAX) — Hold Fire to Continuously Shoot!";
      }
      choices.unshift({
        title: `Sharpen ${wName}`,
        desc,
        apply: () => {
          player.weaponLevels[wId] = Math.min(maxLvl, nextLvl);
          syncWeaponUI();
        },
      });
    }

    // Pick 3 random upgrades
    const shuffled = choices.sort(() => Math.random() - 0.5).slice(0, 3);
    upgradeOptions.innerHTML = "";
    shuffled.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "upgrade-btn";
      btn.innerHTML = `<span class="upg-title">${opt.title}</span><span class="upg-desc">${opt.desc}</span>`;
      btn.addEventListener("click", () => {
        sfx.playPickup();
        opt.apply();
        state = STATE.PLAYING;
        lastTime = performance.now();
        syncHUD();
        syncScreens();
      });
      upgradeOptions.appendChild(btn);
    });

    syncScreens();
  }

  // =========================================================================
  // Combat: Attack, Bow Shoot, Bow AOE Ultimate, Dodge (With Aim Assist)
  // =========================================================================
  function findNearestEnemyAngle() {
    let bestDist = Infinity;
    let bestAngle = Math.atan2(player.facingY, player.facingX);
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist && d < 480 * 480) {
        bestDist = d;
        bestAngle = Math.atan2(dy, dx);
      }
    }
    return bestAngle;
  }

  function performAttack() {
    if (state !== STATE.PLAYING || player.attackCd > 0) return;

    const w = WEAPONS[player.weaponId];
    const lvl = player.weaponLevels[player.weaponId];
    player.attackCd = w.cooldown / player.attackSpeedMult;

    const aimAngle = findNearestEnemyAngle();
    player.facingX = Math.cos(aimAngle);
    player.facingY = Math.sin(aimAngle);

    if (w.kind === "melee") {
      const isLv4Aoe = w.id === "greatsword" && lvl >= 4;
      const range = isLv4Aoe ? 112 : w.range + (lvl - 1) * 12;
      const arc = isLv4Aoe ? Math.PI * 2 : w.arc;
      const dmg = w.damage + Math.floor((lvl - 1) / 2) + player.bonusDamage;
      sfx.playSlash(true);

      slashes.push({
        x: player.x,
        y: player.y,
        angle: aimAngle,
        range,
        arc,
        color: isLv4Aoe ? "#f4a236" : w.color,
        life: w.slashDuration,
        maxLife: w.slashDuration,
      });

      if (isLv4Aoe) {
        aoeZones.push({
          x: player.x,
          y: player.y,
          radius: range,
          life: 0.28,
          maxLife: 0.28,
        });
      }

      // Hit all skeletons inside the slash cone (or full 360° AOE at Greatsword LV 4)
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= range + e.radius) {
          const angleTo = Math.atan2(dy, dx);
          let diff = angleTo - aimAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (isLv4Aoe || Math.abs(diff) <= arc * 0.58 || dist < player.radius + e.radius + 10) {
            damageEnemy(e, i, dmg, dx, dy, w.knockback);
          }
        }
      }
    } else {
      // Bow deals 1 base dmg (2-hits normal skeletons) within 5m (140px), or +3m (224px) at LV 6+
      sfx.playBow();
      const dmg = w.damage + Math.floor((lvl - 1) / 2) + player.bonusDamage;
      const bowRange = w.maxRange + (lvl >= 6 ? 84 : 0);
      const arrowCount = lvl >= 3 ? 3 : 1;
      const spreadStep = 0.14;
      for (let a = 0; a < arrowCount; a++) {
        const offset = (a - (arrowCount - 1) * 0.5) * spreadStep;
        const ang = aimAngle + offset;
        projectiles.push({
          x: player.x + Math.cos(ang) * 16,
          y: player.y + Math.sin(ang) * 16,
          vx: Math.cos(ang) * w.projSpeed,
          vy: Math.sin(ang) * w.projSpeed,
          angle: ang,
          damage: dmg,
          pierce: lvl >= 2 ? 2 : 1,
          hitSet: new Set(),
          distTraveled: 0,
          maxRange: bowRange,
          life: 1.0,
          color: w.color,
        });
      }
    }
  }

  function spawnLightningBolt(targetX, targetY) {
    const segments = [];
    let curX = targetX + (Math.random() - 0.5) * 60;
    let curY = targetY - 340;
    const steps = 7;
    segments.push({ x: curX, y: curY });
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      curX = targetX + (Math.random() - 0.5) * 44 * (1 - t);
      curY = targetY - 340 * (1 - t);
      segments.push({ x: curX, y: curY });
    }
    segments.push({ x: targetX, y: targetY });
    lightningBolts.push({
      segments,
      x: targetX,
      y: targetY,
      life: 0.32,
      maxLife: 0.32,
    });
  }

  function performBowUltimate() {
    if (state !== STATE.PLAYING) return;
    if (player.weaponId !== "bow") return; // Only active when Bow is equipped
    if (player.ultCd > 0) return;

    const w = WEAPONS.bow;
    const lvl = player.weaponLevels.bow;
    player.ultCd = Math.max(9.5, w.ultCooldown - (lvl - 1) * 0.5);
    sfx.playUltimate();
    shakeTimer = 0.32;
    shakeMag = 8;
    lightningFlash = 0.25;

    // AOE Crimson Arrow Rain with aim assist onto nearest enemy cluster
    let targetX = player.x + player.facingX * 110;
    let targetY = player.y + player.facingY * 110;
    if (enemies.length > 0) {
      let best = enemies[0];
      let bestD = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const d = Math.hypot(enemies[i].x - player.x, enemies[i].y - player.y);
        if (d < bestD) {
          bestD = d;
          best = enemies[i];
        }
      }
      if (bestD < 420) {
        targetX = best.x;
        targetY = best.y;
      }
    }

    // Increased AOE radius
    const aoeRadius = 260 + (lvl - 1) * 24;
    const ultDmg = 4 + lvl;

    aoeZones.push({
      x: targetX,
      y: targetY,
      radius: aoeRadius,
      life: 0.75,
      maxLife: 0.75,
      isLightning: true,
    });

    // Spawn lightning storm bolts striking across the AOE zone
    spawnLightningBolt(targetX, targetY);
    for (let b = 0; b < 7; b++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * aoeRadius * 0.88;
      spawnLightningBolt(targetX + Math.cos(ang) * r, targetY + Math.sin(ang) * r);
    }

    // Also launch 12 radial crimson arrows within bow range + deal instant AOE damage
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      projectiles.push({
        x: player.x,
        y: player.y,
        vx: Math.cos(ang) * 560,
        vy: Math.sin(ang) * 560,
        angle: ang,
        damage: 2 + Math.floor(lvl / 2),
        pierce: 2,
        hitSet: new Set(),
        distTraveled: 0,
        maxRange: w.maxRange,
        life: 0.9,
        color: "#ef4b53",
      });
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const dx = e.x - targetX;
      const dy = e.y - targetY;
      if (Math.hypot(dx, dy) <= aoeRadius + e.radius) {
        spawnLightningBolt(e.x, e.y);
        damageEnemy(e, i, ultDmg, dx, dy, 240, true);
      }
    }
    showToast("LIGHTNING ARROW STORM!");
  }

  function performDodge() {
    if (state !== STATE.PLAYING || player.dodgeCd > 0 || player.dodgeDuration > 0) return;

    // Good dodge distance (~215px dash over 0.22s = ~980 px/s) + invulnerability
    const dir = getMoveVector();
    const dx = dir.x !== 0 || dir.y !== 0 ? dir.x : player.facingX;
    const dy = dir.x !== 0 || dir.y !== 0 ? dir.y : player.facingY;
    const len = Math.hypot(dx, dy) || 1;

    player.dodgeVx = (dx / len) * 980;
    player.dodgeVy = (dy / len) * 980;
    player.dodgeDuration = 0.22;
    player.invulnTimer = 0.3;
    player.dodgeCd = 1.15;
    sfx.playDodge();

    for (let i = 0; i < 10; i++) {
      particles.push({
        x: player.x,
        y: player.y,
        vx: -player.dodgeVx * 0.2 + (Math.random() - 0.5) * 90,
        vy: -player.dodgeVy * 0.2 + (Math.random() - 0.5) * 90,
        size: 3 + Math.random() * 3,
        life: 0.28,
        maxLife: 0.28,
        color: "#7cb8ff",
      });
    }
  }

  function damageEnemy(e, indexInArray, dmg, dx, dy, knockback, isUltimate = false) {
    // Boss damage per hit: Greatsword deals 5, Bow deals 2 (Bow Ultimate AOE deals 3)
    const effectiveDmg = e.isBoss
      ? isUltimate
        ? 3
        : player.weaponId === "greatsword"
          ? 5
          : 2
      : dmg;
    e.hp -= effectiveDmg;
    e.hitFlash = 0.12;
    sfx.playHit();

    const dist = Math.hypot(dx, dy) || 1;
    const kb = e.isBoss ? knockback * 0.25 : knockback;
    e.vx += (dx / dist) * kb;
    e.vy += (dy / dist) * kb;

    for (let p = 0; p < 6; p++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      particles.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 2.5,
        life: 0.32,
        maxLife: 0.32,
        color: e.isBoss ? e.accent : "#e8edf7",
      });
    }

    if (e.hp <= 0) {
      enemies.splice(indexInArray, 1);
      totalKills += 1;
      dropSoulGem(e.x, e.y, e.isBoss ? 12 : 2);

      if (e.isBoss) {
        bossActive = null;
        bossKillCounts[e.baseName] = (bossKillCounts[e.baseName] || 0) + 1;
        dropGoldCoins(e.x, e.y - 18, 50);
        dropWeaponItem(e.x + 24, e.y);
        dropPotionItem(e.x - 24, e.y, 40);
        showToast(`${e.name} SLAIN! +50G & POTION`);
      } else if (!e.isMinion) {
        waveKills += 1;
        normalKills += 1;
        dropGoldCoins(e.x, e.y + 10, 5);
        // Drop a Potion every 5 enemies slain
        if (normalKills % 5 === 0) {
          dropPotionItem(e.x, e.y, 25);
        }
        // 10% chance for a skeleton to drop a weapon item on the ground
        if (Math.random() < 0.1) {
          dropWeaponItem(e.x, e.y);
        }
      }

      if (wave > bestRecord.wave || totalKills > bestRecord.kills) {
        bestRecord = {
          wave: Math.max(bestRecord.wave, wave),
          kills: Math.max(bestRecord.kills, totalKills),
        };
        writeJson(BEST_KEY, bestRecord);
      }

      advanceWaveIfReady();
    }
  }

  // =========================================================================
  // Movement & Update Loop
  // =========================================================================
  function getMoveVector() {
    let mx = joystick.active ? joystick.dx : 0;
    let my = joystick.active ? joystick.dy : 0;

    if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;

    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    return { x: mx, y: my };
  }

  function applyPlayerDamage(rawAmount) {
    const reduced = Math.max(1, Math.round(rawAmount * (1 - player.armorReduction)));
    player.hp -= reduced;
    player.invulnTimer = 0.45;
    shakeTimer = 0.22;
    shakeMag = 6;
    sfx.playHit();
    if (player.hp <= 0) {
      player.hp = 0;
      endGame();
      return true;
    }
    return false;
  }

  function update(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastEl.classList.add("hidden");
    }

    // Drift background bats subtly even on start screen
    for (let i = 0; i < bgBats.length; i++) {
      const b = bgBats[i];
      b.x += b.vx * dt;
      if (b.x > ARENA_HALF) b.x = -ARENA_HALF;
    }

    if (state !== STATE.PLAYING) return;

    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
    if (player.attackCd > 0) player.attackCd = Math.max(0, player.attackCd - dt);
    if (player.dodgeCd > 0) player.dodgeCd = Math.max(0, player.dodgeCd - dt);
    if (player.ultCd > 0) player.ultCd = Math.max(0, player.ultCd - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);

    // At Bow LV 7, holding the fire button (or Space/J) continuously shoots
    if (
      player.weaponId === "bow" &&
      player.weaponLevels.bow >= 7 &&
      (isAttackHeld || keys.has("Space") || keys.has("KeyJ"))
    ) {
      performAttack();
    }

    // Player movement / Dodge dash
    if (player.dodgeDuration > 0) {
      player.dodgeDuration -= dt;
      player.x += player.dodgeVx * dt;
      player.y += player.dodgeVy * dt;
      player.dodgeAfterimages.push({ x: player.x, y: player.y, life: 0.18, maxLife: 0.18 });
    } else {
      const mv = getMoveVector();
      if (mv.x !== 0 || mv.y !== 0) {
        player.x += mv.x * player.speed * dt;
        player.y += mv.y * player.speed * dt;
        const mag = Math.hypot(mv.x, mv.y) || 1;
        player.facingX = mv.x / mag;
        player.facingY = mv.y / mag;
      }
    }

    player.x = Math.max(-ARENA_HALF + 24, Math.min(ARENA_HALF - 24, player.x));
    player.y = Math.max(-ARENA_HALF + 24, Math.min(ARENA_HALF - 24, player.y));

    for (let i = player.dodgeAfterimages.length - 1; i >= 0; i--) {
      player.dodgeAfterimages[i].life -= dt;
      if (player.dodgeAfterimages[i].life <= 0) player.dodgeAfterimages.splice(i, 1);
    }

    // Spawn waves of 20 skeletons
    if (waveSpawned < waveTotal && !bossActive) {
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnSkeleton();
        waveSpawned += 1;
        spawnCooldown = Math.max(0.24, 0.72 - wave * 0.03);
      }
    }

    // Update enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.atkTimer > 0) e.atkTimer = Math.max(0, e.atkTimer - dt);

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (e.isBoss) {
        if (e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          e.x += e.chargeVx * dt;
          e.y += e.chargeVy * dt;
        } else {
          const isContinuousLightning = e.behavior === "lightning" && player.weaponId === "bow";
          if (isContinuousLightning) {
            // No delay between lightning attacks when player has Bow equipped
            if (bossLightningRings.length === 0) {
              e.specialTimer = 0;
            }
          } else {
            e.specialTimer -= dt;
          }
          e.x += (dx / dist) * e.speed * dt + e.vx * dt;
          e.y += (dy / dist) * e.speed * dt + e.vy * dt;
          if (e.specialTimer <= 0 && (!isContinuousLightning || bossLightningRings.length === 0)) {
            // 0s delay when player uses Bow; 1s delay when Greatsword equipped (or Crimson Lich)
            e.specialTimer = isContinuousLightning ? 0 : 1.0;
            const dmgScale = e.tier * 6;
            if (e.behavior === "orb") {
              if (e.tier >= 1 && e.attackCycle % 2 === 1) {
                // Evolved Crimson Lich Attack: 10-orb 360° Crimson Nova + summon 2 minions
                for (let k = 0; k < 10; k++) {
                  const ang = (k / 10) * Math.PI * 2;
                  enemyProjectiles.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(ang) * 255,
                    vy: Math.sin(ang) * 255,
                    life: 2.3,
                    color: "#ffd27d",
                    damage: 14 + dmgScale,
                  });
                }
                for (let m = 0; m < 2; m++) {
                  enemies.push({
                    isBoss: false,
                    isMinion: true,
                    x: e.x + (m === 0 ? -36 : 36),
                    y: e.y + 20,
                    vx: 0,
                    vy: 0,
                    radius: 13,
                    hp: 2,
                    maxHp: 2,
                    speed: 120,
                    damage: 10 + e.tier * 3,
                    hitFlash: 0,
                    atkTimer: 0,
                  });
                }
              } else {
                // Standard / Scaled 5-orb spread
                const baseAng = Math.atan2(dy, dx);
                for (let k = -2; k <= 2; k++) {
                  const ang = baseAng + k * 0.24;
                  enemyProjectiles.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(ang) * (230 + e.tier * 25),
                    vy: Math.sin(ang) * (230 + e.tier * 25),
                    life: 2.2,
                    color: "#ef4b53",
                    damage: 14 + dmgScale,
                  });
                }
              }
              e.attackCycle += 1;
            } else if (e.behavior === "lightning") {
              if (e.tier >= 1 && e.attackCycle % 2 === 1) {
                // Evolved Lightning Lord Attack: 3-point Chain Lightning around player
                for (let c = 0; c < 3; c++) {
                  const ang = (c / 3) * Math.PI * 2 + e.attackCycle * 0.4;
                  bossLightningRings.push({
                    x: player.x + Math.cos(ang) * 95,
                    y: player.y + Math.sin(ang) * 95,
                    radius: 22,
                    maxRadius: 150,
                    elapsed: 0,
                    spreadDuration: 0.85,
                    damage: 18 + dmgScale,
                    detonated: false,
                  });
                }
              } else {
                // Standard / Scaled spreading circle (+ extra ring on player when evolved)
                bossLightningRings.push({
                  x: e.x,
                  y: e.y,
                  radius: 26,
                  maxRadius: 215,
                  elapsed: 0,
                  spreadDuration: 0.9,
                  damage: 18 + dmgScale,
                  detonated: false,
                });
                if (e.tier >= 1) {
                  bossLightningRings.push({
                    x: player.x,
                    y: player.y,
                    radius: 22,
                    maxRadius: 165,
                    elapsed: 0,
                    spreadDuration: 0.9,
                    damage: 18 + dmgScale,
                    detonated: false,
                  });
                }
              }
              e.attackCycle += 1;
            }
          }
        }
      } else {
        e.x += (dx / dist) * e.speed * dt + e.vx * dt;
        e.y += (dy / dist) * e.speed * dt + e.vy * dt;
      }

      const damp = Math.pow(0.84, dt * 60);
      e.vx *= damp;
      e.vy *= damp;

      // Contact damage to player
      if (dist < player.radius + e.radius - 3 && player.invulnTimer <= 0 && e.atkTimer <= 0) {
        e.atkTimer = 0.65;
        if (applyPlayerDamage(e.damage)) return;
      }
    }

    // Update player arrows (enforce ~10m bow maxRange)
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.distTraveled = (p.distTraveled || 0) + Math.hypot(stepX, stepY);
      if (p.life <= 0 || (p.maxRange && p.distTraveled >= p.maxRange)) {
        projectiles.splice(i, 1);
        continue;
      }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (p.hitSet.has(e)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + 7) {
          p.hitSet.add(e);
          damageEnemy(e, j, p.damage, p.vx, p.vy, 130);
          p.pierce -= 1;
          if (p.pierce <= 0) {
            projectiles.splice(i, 1);
            break;
          }
        }
      }
    }

    // Update Boss Spreading Lightning Circle Attacks
    for (let i = bossLightningRings.length - 1; i >= 0; i--) {
      const r = bossLightningRings[i];
      r.elapsed += dt;
      const progress = Math.min(1, r.elapsed / r.spreadDuration);
      r.radius = 26 + (r.maxRadius - 26) * progress;

      if (progress >= 1 && !r.detonated) {
        r.detonated = true;
        sfx.playUltimate();
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2;
          spawnLightningBolt(
            r.x + Math.cos(ang) * (r.maxRadius * 0.72),
            r.y + Math.sin(ang) * (r.maxRadius * 0.72)
          );
        }
        if (Math.hypot(player.x - r.x, player.y - r.y) <= r.maxRadius + player.radius && player.invulnTimer <= 0) {
          if (applyPlayerDamage(r.damage)) {
            bossLightningRings.splice(i, 1);
            return;
          }
        }
        bossLightningRings.splice(i, 1);
      }
    }

    // Update boss projectiles
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      if (ep.life <= 0) {
        enemyProjectiles.splice(i, 1);
        continue;
      }
      if (Math.hypot(ep.x - player.x, ep.y - player.y) <= player.radius + 7 && player.invulnTimer <= 0) {
        enemyProjectiles.splice(i, 1);
        if (applyPlayerDamage(ep.damage)) return;
      }
    }

    // Update pickups (XP shards, Potions & dropped weapons)
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.life -= dt;
      pk.bob += dt * 4;
      if (pk.life <= 0) {
        pickups.splice(i, 1);
        continue;
      }
      const dx = player.x - pk.x;
      const dy = player.y - pk.y;
      const d = Math.hypot(dx, dy);

      if ((pk.kind === "xp" || pk.kind === "potion" || pk.kind === "gold") && d < 180) {
        pk.x += (dx / (d || 1)) * 340 * dt;
        pk.y += (dy / (d || 1)) * 340 * dt;
      }

      if (d < player.radius + 18) {
        pickups.splice(i, 1);
        sfx.playPickup();
        if (pk.kind === "xp") {
          player.xp += pk.value;
          if (player.xp >= player.xpNext) {
            player.xp -= player.xpNext;
            player.level += 1;
            player.xpNext = Math.round(player.xpNext * 1.35 + 4);
            openUpgradeModal();
            return;
          }
        } else if (pk.kind === "gold") {
          player.gold += pk.value;
        } else if (pk.kind === "potion") {
          player.hp = Math.min(player.maxHp, player.hp + pk.value);
          showToast(`POTION +${pk.value} HP`);
        } else if (pk.kind === "weapon") {
          const maxLvl = pk.weaponId === "greatsword" ? 4 : 7;
          if (player.weaponId === pk.weaponId) {
            if (player.weaponLevels[pk.weaponId] >= maxLvl) {
              showToast(`${WEAPONS[pk.weaponId].name} AT MAX LV ${maxLvl}!`);
            } else {
              player.weaponLevels[pk.weaponId] += 1;
              showToast(`${WEAPONS[pk.weaponId].name} UPGRADED TO LV ${player.weaponLevels[pk.weaponId]}!`);
            }
          } else {
            player.weaponId = pk.weaponId;
            showToast(`EQUIPPED ${WEAPONS[pk.weaponId].name}!`);
          }
          syncWeaponUI();
        }
      }
    }

    // Update visual slashes, AOE rings, lightning bolts, particles
    if (lightningFlash > 0) lightningFlash = Math.max(0, lightningFlash - dt);
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].life -= dt;
      if (slashes[i].life <= 0) slashes.splice(i, 1);
    }
    for (let i = aoeZones.length - 1; i >= 0; i--) {
      aoeZones[i].life -= dt;
      if (aoeZones[i].life <= 0) aoeZones.splice(i, 1);
    }
    for (let i = lightningBolts.length - 1; i >= 0; i--) {
      lightningBolts[i].life -= dt;
      if (lightningBolts[i].life <= 0) lightningBolts.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    syncHUD();
  }

  function endGame() {
    state = STATE.GAMEOVER;
    finalWaveEl.textContent = String(wave);
    finalKillsEl.textContent = String(totalKills);
    syncHUD();
    syncScreens();
  }

  // =========================================================================
  // Gothic Rendering
  // =========================================================================
  function render(ts) {
    const t = ts * 0.001;
    const sx = shakeTimer > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const sy = shakeTimer > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Midnight gothic sky/mist backdrop
    const bgGrad = ctx.createRadialGradient(viewW * 0.5, viewH * 0.3, 40, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH));
    bgGrad.addColorStop(0, "#172d59");
    bgGrad.addColorStop(0.55, "#0d1a36");
    bgGrad.addColorStop(1, "#050914");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Camera centered on player
    ctx.save();
    ctx.translate(viewW * 0.5 + sx, viewH * 0.5 + sy);
    ctx.scale(worldScale, worldScale);
    ctx.translate(-player.x, -player.y);

    // Cobblestone / crypt grid lines
    const halfVisW = (viewW / worldScale) * 0.65;
    const halfVisH = (viewH / worldScale) * 0.65;
    const startX = Math.floor((player.x - halfVisW) / 90) * 90;
    const endX = Math.ceil((player.x + halfVisW) / 90) * 90;
    const startY = Math.floor((player.y - halfVisH) / 90) * 90;
    const endY = Math.ceil((player.y + halfVisH) / 90) * 90;

    ctx.strokeStyle = "rgba(114, 151, 212, 0.08)";
    ctx.lineWidth = 1;
    for (let x = startX; x <= endX; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
      ctx.stroke();
    }
    for (let y = startY; y <= endY; y += 90) {
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();
    }

    // Arena iron boundary
    ctx.strokeStyle = "rgba(201, 51, 59, 0.45)";
    ctx.lineWidth = 6;
    ctx.strokeRect(-ARENA_HALF, -ARENA_HALF, ARENA_HALF * 2, ARENA_HALF * 2);

    // Gothic props (tombstones, gnarled trees, warm amber lanterns)
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (Math.abs(pr.x - player.x) > halfVisW + 80 || Math.abs(pr.y - player.y) > halfVisH + 80) continue;
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.scale(pr.scale, pr.scale);
      if (pr.kind === "tomb") {
        ctx.rotate(pr.tilt);
        ctx.fillStyle = "#080d1d";
        ctx.strokeStyle = "#2b4578";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-12, -18, 24, 28, [10, 10, 2, 2]);
        ctx.fill();
        ctx.stroke();
      } else if (pr.kind === "tree") {
        ctx.fillStyle = "#05070e";
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#0b1122";
        ctx.lineWidth = 4;
        for (let b = 0; b < 5; b++) {
          const ba = b * 1.25 + pr.tilt;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ba) * 34, Math.sin(ba) * 34);
          ctx.stroke();
        }
      } else {
        // Warm amber gothic lantern glow
        const flicker = 0.85 + 0.15 * Math.sin(t * 7 + pr.x);
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 56 * flicker);
        glow.addColorStop(0, "rgba(255, 210, 125, 0.42)");
        glow.addColorStop(0.4, "rgba(244, 162, 54, 0.14)");
        glow.addColorStop(1, "rgba(244, 162, 54, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 56 * flicker, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffd27d";
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // AOE Ultimate Zones
    for (let i = 0; i < aoeZones.length; i++) {
      const z = aoeZones[i];
      const alpha = z.life / z.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = z.isLightning ? "rgba(124, 184, 255, 0.28)" : "rgba(201, 51, 59, 0.3)";
      ctx.strokeStyle = z.isLightning ? "#9ad1ff" : "#ef4b53";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Lightning Storm Bolts
    for (let i = 0; i < lightningBolts.length; i++) {
      const b = lightningBolts[i];
      const alpha = b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      // Outer electric glow
      ctx.strokeStyle = "#7cb8ff";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      b.segments.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      // White-hot inner core
      ctx.strokeStyle = "#f2fbff";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // Impact ring
      ctx.fillStyle = "rgba(154, 209, 255, 0.45)";
      ctx.beginPath();
      ctx.arc(b.x, b.y, 18 * (1 - alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pickups (Soul XP shards, Potions & Dropped Weapons)
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      const bobY = Math.sin(pk.bob) * 3;
      if (pk.kind === "xp") {
        ctx.fillStyle = "#7cb8ff";
        ctx.beginPath();
        ctx.moveTo(pk.x, pk.y - 6 + bobY);
        ctx.lineTo(pk.x + 5, pk.y + bobY);
        ctx.lineTo(pk.x, pk.y + 6 + bobY);
        ctx.lineTo(pk.x - 5, pk.y + bobY);
        ctx.closePath();
        ctx.fill();
      } else if (pk.kind === "gold") {
        // Glowing gold coin pickup
        ctx.save();
        ctx.translate(pk.x, pk.y + bobY);
        ctx.fillStyle = "rgba(244, 162, 54, 0.25)";
        ctx.beginPath();
        ctx.arc(0, 0, pk.value >= 50 ? 17 : 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f4a236";
        ctx.strokeStyle = "#ffd27d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, pk.value >= 50 ? 9 : 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#120d05";
        ctx.font = "bold 7px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pk.value >= 50 ? "50" : "5", 0, 0.5);
        ctx.restore();
      } else if (pk.kind === "potion") {
        // Glowing ruby health Potion flask + "POTION" label
        ctx.save();
        ctx.translate(pk.x, pk.y + bobY);
        ctx.fillStyle = "rgba(239, 75, 83, 0.25)";
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ef4b53";
        ctx.strokeStyle = "#ffd27d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ffd27d";
        ctx.fillRect(-3, -10, 6, 5);
        ctx.font = "bold 8px system-ui";
        ctx.textAlign = "center";
        ctx.fillText("POTION", 0, -14);
        ctx.restore();
      } else {
        const w = WEAPONS[pk.weaponId];
        ctx.save();
        ctx.translate(pk.x, pk.y + bobY);
        ctx.fillStyle = "rgba(10, 18, 38, 0.9)";
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = w.color;
        ctx.font = "bold 10px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(w.name[0], 0, 1);
        ctx.restore();
      }
    }

    // Enemies (Skeletons & Boss Variants)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      ctx.save();
      ctx.translate(e.x, e.y);

      // Shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(0, e.radius * 0.85, e.radius * 0.8, e.radius * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Body / Skull silhouette
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : e.isBoss ? e.color : "#d8e0ef";
      ctx.strokeStyle = e.isBoss ? e.accent : "#090e1c";
      ctx.lineWidth = e.isBoss ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing crimson skeleton eyes
      ctx.fillStyle = e.isBoss ? e.accent : "#c9333b";
      const eyeOffset = e.radius * 0.32;
      const eyeR = e.isBoss ? 4.5 : 2.6;
      ctx.beginPath();
      ctx.arc(-eyeOffset, -2, eyeR, 0, Math.PI * 2);
      ctx.arc(eyeOffset, -2, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // Small HP pip for 2-HP normal skeletons when damaged
      if (!e.isBoss && e.hp < e.maxHp) {
        ctx.fillStyle = "#c9333b";
        ctx.fillRect(-10, -e.radius - 7, 20 * (e.hp / e.maxHp), 3);
      }
      ctx.restore();
    }

    // Dodge afterimages
    for (let i = 0; i < player.dodgeAfterimages.length; i++) {
      const img = player.dodgeAfterimages[i];
      ctx.save();
      ctx.globalAlpha = (img.life / img.maxLife) * 0.4;
      ctx.fillStyle = "#7cb8ff";
      ctx.beginPath();
      ctx.arc(img.x, img.y, player.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player Hunter
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = player.invulnTimer > 0 && Math.floor(t * 20) % 2 === 0 ? "#ffd27d" : "#1f3d7a";
    ctx.strokeStyle = "#f4a236";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Facing indicator
    ctx.fillStyle = "#ffd27d";
    ctx.beginPath();
    ctx.arc(player.facingX * 10, player.facingY * 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Melee Sword Slash Arcs
    for (let i = 0; i < slashes.length; i++) {
      const s = slashes[i];
      const alpha = s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 10 * alpha + 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.range * 0.85, s.angle - s.arc * 0.5, s.angle + s.arc * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Arrows
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Boss Spreading Lightning Circle Telegraph & Wavefront
    for (let i = 0; i < bossLightningRings.length; i++) {
      const r = bossLightningRings[i];
      const progress = Math.min(1, r.elapsed / r.spreadDuration);
      ctx.save();
      // Outer warning boundary so player sees the full danger circle and has room to dodge
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = "rgba(124, 184, 255, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.maxRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Spreading inner lightning wavefront
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(124, 184, 255, ${(0.12 + progress * 0.2).toFixed(2)})`;
      ctx.strokeStyle = "#d6eeff";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Boss Orbs
    for (let i = 0; i < enemyProjectiles.length; i++) {
      const ep = enemyProjectiles[i];
      ctx.fillStyle = ep.color;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
      ctx.restore();
    }

    // Ambient crimson-winged gothic bats
    for (let i = 0; i < bgBats.length; i++) {
      const b = bgBats[i];
      if (Math.abs(b.x - player.x) > halfVisW + 80 || Math.abs(b.y - player.y) > halfVisH + 80) continue;
      const flap = Math.sin(t * 10 + b.phase) * 7;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = "#b8292f";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14, -6 + flap);
      ctx.lineTo(-6, 4);
      ctx.lineTo(6, 4);
      ctx.lineTo(14, -6 + flap);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Brief sky flash during Bow Lightning Storm
    if (lightningFlash > 0) {
      ctx.fillStyle = `rgba(190, 226, 255, ${(lightningFlash * 0.65).toFixed(2)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(Math.max((ts - lastTime) / 1000, 0), 0.05);
    lastTime = ts;
    update(dt);
    render(ts);
    window.requestAnimationFrame(loop);
  }

  // =========================================================================
  // Input Handlers (Joystick, Right-side Buttons, Keyboard)
  // =========================================================================
  function updateJoystickFromPoint(clientX, clientY) {
    const rect = joystickZone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joystick.dx = dx / maxR;
    joystick.dy = dy / maxR;
    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  joystickZone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    joystick.active = true;
    joystick.pointerId = e.pointerId;
    joystickZone.setPointerCapture(e.pointerId);
    updateJoystickFromPoint(e.clientX, e.clientY);
  });

  joystickZone.addEventListener("pointermove", (e) => {
    if (!joystick.active || e.pointerId !== joystick.pointerId) return;
    e.preventDefault();
    updateJoystickFromPoint(e.clientX, e.clientY);
  });

  function resetJoystick(e) {
    if (e && joystick.pointerId !== null && e.pointerId !== joystick.pointerId) return;
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    joystickKnob.style.transform = "translate(0px, 0px)";
  }

  joystickZone.addEventListener("pointerup", resetJoystick);
  joystickZone.addEventListener("pointercancel", resetJoystick);

  btnAttack.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    isAttackHeld = true;
    performAttack();
  });

  function releaseAttackHold() {
    isAttackHeld = false;
  }

  btnAttack.addEventListener("pointerup", releaseAttackHold);
  btnAttack.addEventListener("pointercancel", releaseAttackHold);
  btnAttack.addEventListener("pointerleave", releaseAttackHold);
  window.addEventListener("pointerup", releaseAttackHold);
  window.addEventListener("blur", releaseAttackHold);

  btnDodge.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    performDodge();
  });

  btnUltimate.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    performBowUltimate();
  });

  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "Space" || e.code === "KeyJ") {
      e.preventDefault();
      if (state === STATE.PLAYING) performAttack();
    } else if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyK") {
      e.preventDefault();
      if (state === STATE.PLAYING) performDodge();
    } else if (e.code === "KeyE" || e.code === "KeyQ") {
      e.preventDefault();
      if (state === STATE.PLAYING) performBowUltimate();
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state === STATE.PLAYING) {
        state = STATE.PAUSED;
        syncScreens();
      } else if (state === STATE.PAUSED) {
        state = STATE.PLAYING;
        lastTime = performance.now();
        syncScreens();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  // Weapon selection on Start screen
  weaponCards.forEach((card) => {
    card.addEventListener("click", () => {
      selectedStartWeapon = card.dataset.weapon;
      weaponCards.forEach((c) => c.classList.toggle("selected", c === card));
    });
  });

  startBtn.addEventListener("click", startNewRun);
  restartBtn.addEventListener("click", () => {
    state = STATE.START;
    syncScreens();
  });
  pauseRestartBtn.addEventListener("click", () => {
    state = STATE.START;
    syncScreens();
  });

  pauseBtn.addEventListener("click", () => {
    if (state === STATE.PLAYING) {
      state = STATE.PAUSED;
      syncScreens();
    } else if (state === STATE.PAUSED) {
      state = STATE.PLAYING;
      lastTime = performance.now();
      syncScreens();
    }
  });

  resumeBtn.addEventListener("click", () => {
    if (state === STATE.PAUSED) {
      state = STATE.PLAYING;
      lastTime = performance.now();
      syncScreens();
    }
  });

  shopBtn.addEventListener("click", () => {
    if (state !== STATE.PLAYING) return;
    state = STATE.SHOP;
    syncScreens();
  });

  shopCloseBtn.addEventListener("click", () => {
    if (state !== STATE.SHOP) return;
    state = STATE.PLAYING;
    lastTime = performance.now();
    syncHUD();
    syncScreens();
  });

  shopItemBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.shop;
      const price = SHOP_PRICES[id];
      if (player.gold < price) return;

      if (id === "greatsword" || id === "bow") {
        const maxLvl = id === "greatsword" ? 4 : 7;
        if (player.weaponId === id && player.weaponLevels[id] >= maxLvl) {
          return;
        }
        player.gold -= price;
        if (player.weaponId === id) {
          player.weaponLevels[id] += 1;
          showToast(`${WEAPONS[id].name} UPGRADED TO LV ${player.weaponLevels[id]}!`);
        } else {
          player.weaponId = id;
          showToast(`EQUIPPED ${WEAPONS[id].name}!`);
        }
        syncWeaponUI();
      } else if (id === "potion") {
        if (player.hp >= player.maxHp) return;
        player.gold -= price;
        player.hp = Math.min(player.maxHp, player.hp + 35);
        showToast("HEALING POTION (+35 HP)");
      } else if (id === "armor") {
        player.gold -= price;
        player.maxHp += 30;
        player.hp = Math.min(player.maxHp, player.hp + 30);
        player.armorReduction = Math.min(0.6, player.armorReduction + 0.15);
        showToast("GOTHIC ARMOR EQUIPPED!");
      }

      sfx.playPickup();
      syncHUD();
      syncShopUI();
    });
  });

  muteBtn.addEventListener("click", () => {
    sfx.muted = !sfx.muted;
    writeJson(MUTE_KEY, sfx.muted);
    syncMuteUI();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === STATE.PLAYING) {
      state = STATE.PAUSED;
      syncScreens();
    } else if (!document.hidden) {
      lastTime = performance.now();
    }
  });

  wrapper.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("resize", updateCanvasSize);
  window.addEventListener("orientationchange", updateCanvasSize);

  // =========================================================================
  // Init
  // =========================================================================
  updateCanvasSize();
  syncMuteUI();
  syncWeaponUI();
  syncScreens();
  window.requestAnimationFrame(loop);
})();
