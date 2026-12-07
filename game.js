(() => {
  "use strict";

  // =========================================================================
  // DOM References
  // =========================================================================
  const wrapper = document.getElementById("game-wrapper");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudScores = document.getElementById("hud-scores");
  const scoreEl = document.getElementById("score-value");
  const bestEl = document.getElementById("best-value");
  const startBestPill = document.getElementById("start-best");
  const startBestValueEl = document.getElementById("start-best-value");

  const startScreen = document.getElementById("start-screen");
  const pauseScreen = document.getElementById("pause-screen");
  const gameoverScreen = document.getElementById("gameover-screen");

  const finalScoreEl = document.getElementById("final-score");
  const finalBestEl = document.getElementById("final-best");
  const newBestBadge = document.getElementById("new-best-badge");

  const playBtn = document.getElementById("play-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const muteBtn = document.getElementById("mute-btn");
  const soundOnIcon = muteBtn.querySelector(".icon-sound-on");
  const soundOffIcon = muteBtn.querySelector(".icon-sound-off");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const restartBtn = document.getElementById("restart-btn");

  // =========================================================================
  // Constants & Storage Keys
  // =========================================================================
  const HIGH_SCORE_KEY = "neon_dash_high_score";
  const MUTE_KEY = "neon_dash_muted";

  const GAME_STATE = {
    START: "start",
    PLAYING: "playing",
    PAUSED: "paused",
    GAMEOVER: "gameover",
  };

  // Physics constants in virtual world units (frame-rate independent)
  const PLAYER_SIZE = 38;
  const GRAVITY = 2100;
  const FIRST_JUMP_VEL = -690;
  const DOUBLE_JUMP_VEL = -620;
  const BASE_SPEED = 320;
  const MAX_SPEED = 740;
  const SPEED_ACCEL = 8.5; // units/sec gained per second of survival
  const SCORE_RATE = 15; // points per second
  const MAX_DT = 0.05; // clamp delta time to avoid tunneling on lag spikes

  // =========================================================================
  // Safe localStorage Helpers
  // =========================================================================
  function readStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value !== null ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }

  // =========================================================================
  // Web Audio API Synthesizer (No external audio files)
  // =========================================================================
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = readStorage(MUTE_KEY, "false") === "true";
    }

    ensureContext() {
      if (this.muted) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      writeStorage(MUTE_KEY, this.muted);
    }

    playJump(isDoubleJump) {
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = isDoubleJump ? "sine" : "triangle";
      const startFreq = isDoubleJump ? 420 : 280;
      const endFreq = isDoubleJump ? 860 : 560;

      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.13);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(audio.destination);

      osc.start(now);
      osc.stop(now + 0.16);
    }

    playCrash() {
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;

      // Low descending sawtooth thud
      const osc = audio.createOscillator();
      const oscGain = audio.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.32);
      oscGain.gain.setValueAtTime(0.22, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(oscGain);
      oscGain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.35);

      // Filtered white noise burst
      const duration = 0.28;
      const sampleCount = Math.floor(audio.sampleRate * duration);
      const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + duration);

      const noiseGain = audio.createGain();
      noiseGain.gain.setValueAtTime(0.24, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(audio.destination);
      noise.start(now);
      noise.stop(now + duration);
    }

    playClick() {
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.05);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playMilestone() {
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        const t = now + idx * 0.07;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(t);
        osc.stop(t + 0.13);
      });
    }
  }

  const sound = new SoundEngine();

  // =========================================================================
  // Viewport, World Scaling & High-DPI Setup
  // =========================================================================
  let viewWidth = window.innerWidth;
  let viewHeight = window.innerHeight;
  let dpr = 1;
  let worldScale = 1;
  let worldWidth = 800;
  let worldHeight = 600;
  let groundY = 460;

  function updateCanvasSize() {
    viewWidth = Math.max(1, wrapper.clientWidth || window.innerWidth);
    viewHeight = Math.max(1, wrapper.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 3);

    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);

    // Choose uniform scale so horizontal lookahead >= 480 units on narrow mobile screens
    worldScale = Math.max(0.65, Math.min(viewWidth / 480, viewHeight / 480, 1.5));
    worldWidth = viewWidth / worldScale;
    worldHeight = viewHeight / worldScale;

    const prevGroundY = groundY;
    groundY = Math.round(worldHeight * 0.76);

    // Keep player anchored to ground if resizing while grounded or on start screen
    if (player && (player.onGround || state === GAME_STATE.START)) {
      player.y = groundY - player.size;
      player.x = computePlayerX();
    } else if (player && prevGroundY !== groundY) {
      player.y += groundY - prevGroundY;
      player.x = computePlayerX();
    }
  }

  function computePlayerX() {
    return Math.round(Math.max(54, Math.min(180, worldWidth * 0.18)));
  }

  // =========================================================================
  // Game State & Entities
  // =========================================================================
  let state = GAME_STATE.START;
  let score = 0;
  let highScore = Math.max(0, parseInt(readStorage(HIGH_SCORE_KEY, "0"), 10) || 0);
  let lastMilestone = 0;
  let elapsed = 0;
  let speed = BASE_SPEED;
  let beatHighScoreInRun = false;

  let shakeTimer = 0;
  let shakeIntensity = 0;
  let gridOffset = 0;
  let spawnTimer = 0;
  let lastTimestamp = 0;

  const player = {
    x: 90,
    y: 300,
    size: PLAYER_SIZE,
    vy: 0,
    onGround: true,
    jumpsLeft: 2,
    rotation: 0,
    targetRotation: 0,
    scaleX: 1,
    scaleY: 1,
    trailTimer: 0,
    afterimages: [],
  };

  let obstacles = [];
  let particles = [];
  let shockwaves = [];

  // Parallax background layers
  const stars = Array.from({ length: 60 }, () => ({
    nx: Math.random(),
    ny: Math.random() * 0.74,
    r: 0.9 + Math.random() * 1.9,
    twinkleOffset: Math.random() * Math.PI * 2,
    speedFactor: 0.05 + Math.random() * 0.08,
  }));

  const speedStreaks = Array.from({ length: 8 }, () => ({
    x: Math.random() * 1200,
    ny: 0.14 + Math.random() * 0.62,
    len: 36 + Math.random() * 72,
    alpha: 0.08 + Math.random() * 0.14,
  }));

  const mountains = Array.from({ length: 10 }, (_, i) => ({
    x: i * 180,
    w: 170 + (i % 3) * 55,
    h: 95 + ((i * 37) % 110),
  }));

  const skyline = Array.from({ length: 16 }, (_, i) => ({
    x: i * 95,
    w: 44 + ((i * 19) % 42),
    h: 60 + ((i * 53) % 130),
    accent: i % 3 === 0 ? "#ff2a85" : "#00f5ff",
    windows: (i % 4) + 1,
  }));

  // =========================================================================
  // UI Sync Helpers
  // =========================================================================
  function syncMuteUI() {
    muteBtn.setAttribute("aria-pressed", String(sound.muted));
    muteBtn.setAttribute("aria-label", sound.muted ? "Unmute sound" : "Mute sound");
    soundOnIcon.classList.toggle("hidden", sound.muted);
    soundOffIcon.classList.toggle("hidden", !sound.muted);
  }

  function syncScoreUI() {
    const intScore = Math.floor(score);
    scoreEl.textContent = String(intScore);
    bestEl.textContent = String(highScore);
    if (highScore > 0) {
      startBestPill.classList.remove("hidden");
      startBestValueEl.textContent = String(highScore);
    }
  }

  function setScreenVisibility() {
    startScreen.classList.toggle("hidden", state !== GAME_STATE.START);
    pauseScreen.classList.toggle("hidden", state !== GAME_STATE.PAUSED);
    gameoverScreen.classList.toggle("hidden", state !== GAME_STATE.GAMEOVER);
    hudScores.classList.toggle("hidden", state === GAME_STATE.START);
    pauseBtn.classList.toggle(
      "hidden",
      state !== GAME_STATE.PLAYING && state !== GAME_STATE.PAUSED
    );
  }

  // =========================================================================
  // Particles & Effects
  // =========================================================================
  function spawnBurst(x, y, count, colors, speedRange, gravityScale = 0.65) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = speedRange[0] + Math.random() * (speedRange[1] - speedRange[0]);
      const life = 0.35 + Math.random() * 0.45;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 40,
        size: 2.5 + Math.random() * 4.5,
        life,
        maxLife: life,
        color: colors[i % colors.length],
        gravityScale,
      });
    }
  }

  function spawnJumpParticles(isDoubleJump) {
    const cx = player.x + player.size * 0.5;
    const by = player.y + player.size;
    const colors = isDoubleJump
      ? ["#ff2a85", "#00f5ff", "#ffffff"]
      : ["#00f5ff", "#7afcff", "#ffffff"];

    for (let i = 0; i < (isDoubleJump ? 16 : 11); i++) {
      const spread = (Math.random() - 0.5) * 240;
      const vy = 40 + Math.random() * 140;
      const life = 0.28 + Math.random() * 0.25;
      particles.push({
        x: cx + (Math.random() - 0.5) * player.size * 0.7,
        y: by,
        vx: spread - speed * 0.15,
        vy,
        size: 2.5 + Math.random() * 3.5,
        life,
        maxLife: life,
        color: colors[i % colors.length],
        gravityScale: 0.25,
      });
    }

    if (isDoubleJump) {
      shockwaves.push({
        x: cx,
        y: by - 4,
        radius: 8,
        maxRadius: 52,
        life: 0.28,
        maxLife: 0.28,
        color: "#ff2a85",
      });
    }
  }

  function spawnLandingSparks() {
    const cx = player.x + player.size * 0.5;
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      const life = 0.18 + Math.random() * 0.12;
      particles.push({
        x: cx + dir * (6 + Math.random() * 10),
        y: groundY - 2,
        vx: dir * (40 + Math.random() * 70) - speed * 0.2,
        vy: -25 - Math.random() * 45,
        size: 2 + Math.random() * 2,
        life,
        maxLife: life,
        color: "#00f5ff",
        gravityScale: 0.3,
      });
    }
  }

  function triggerCrashEffects() {
    shakeTimer = 0.34;
    shakeIntensity = 13;
    spawnBurst(
      player.x + player.size * 0.5,
      player.y + player.size * 0.5,
      38,
      ["#00f5ff", "#ff2a85", "#ffd166", "#ffffff"],
      [110, 420],
      0.8
    );
    shockwaves.push({
      x: player.x + player.size * 0.5,
      y: player.y + player.size * 0.5,
      radius: 10,
      maxRadius: 98,
      life: 0.36,
      maxLife: 0.36,
      color: "#ff2a85",
    });
  }

  // =========================================================================
  // Obstacle Generation
  // =========================================================================
  function spawnObstacle() {
    const roll = Math.random();
    let type = "spike";
    let w = 34;
    let h = 44;
    let y = groundY - h;
    let color = "#ff2a85";

    if (elapsed > 14 && roll > 0.82) {
      // Tall neon tower (encourages double jump)
      type = "block";
      w = 36;
      h = 94;
      y = groundY - h;
      color = "#ff5e00";
    } else if (elapsed > 10 && roll > 0.64) {
      // Floating drone hazard (run under or double-jump over)
      type = "hover";
      w = 50;
      h = 28;
      y = groundY - 78;
      color = "#c77dff";
    } else if (elapsed > 4 && roll > 0.42) {
      // Twin spikes
      type = "doubleSpike";
      w = 64;
      h = 40;
      y = groundY - h;
      color = "#ff2a85";
    } else if (roll > 0.2) {
      // Medium block
      type = "block";
      w = 36;
      h = 56;
      y = groundY - h;
      color = "#ff2a85";
    }

    obstacles.push({
      type,
      x: worldWidth + 40,
      y,
      w,
      h,
      color,
    });

    // Next spawn delay scales with speed so gaps always remain fair
    const minDelay = 0.72;
    const maxDelay = Math.max(0.95, 1.48 - elapsed * 0.008);
    spawnTimer = minDelay + Math.random() * (maxDelay - minDelay);
  }

  // =========================================================================
  // Core Lifecycle: Start, Jump, Pause, Resume, Crash, Restart
  // =========================================================================
  function resetRun() {
    score = 0;
    lastMilestone = 0;
    elapsed = 0;
    speed = BASE_SPEED;
    beatHighScoreInRun = false;

    shakeTimer = 0;
    shakeIntensity = 0;
    spawnTimer = 0.65;

    player.x = computePlayerX();
    player.y = groundY - player.size;
    player.vy = 0;
    player.onGround = true;
    player.jumpsLeft = 2;
    player.rotation = 0;
    player.targetRotation = 0;
    player.scaleX = 1;
    player.scaleY = 1;
    player.trailTimer = 0;
    player.afterimages = [];

    obstacles = [];
    particles = [];
    shockwaves = [];

    syncScoreUI();
  }

  function startGame() {
    sound.ensureContext();
    sound.playClick();
    resetRun();
    state = GAME_STATE.PLAYING;
    lastTimestamp = performance.now();
    setScreenVisibility();
  }

  function pauseGame(silent = false) {
    if (state !== GAME_STATE.PLAYING) return;
    if (!silent) sound.playClick();
    state = GAME_STATE.PAUSED;
    setScreenVisibility();
  }

  function resumeGame() {
    if (state !== GAME_STATE.PAUSED) return;
    sound.ensureContext();
    sound.playClick();
    state = GAME_STATE.PLAYING;
    lastTimestamp = performance.now();
    setScreenVisibility();
  }

  function endGame() {
    state = GAME_STATE.GAMEOVER;
    sound.playCrash();
    triggerCrashEffects();

    const intScore = Math.floor(score);
    if (intScore > highScore) {
      highScore = intScore;
      beatHighScoreInRun = true;
    }
    writeStorage(HIGH_SCORE_KEY, highScore);

    finalScoreEl.textContent = String(intScore);
    finalBestEl.textContent = String(highScore);
    newBestBadge.classList.toggle("hidden", !beatHighScoreInRun || intScore === 0);

    syncScoreUI();
    setScreenVisibility();
  }

  function jump() {
    if (state !== GAME_STATE.PLAYING) return;
    if (player.jumpsLeft <= 0) return;

    const isDoubleJump = !player.onGround;
    player.vy = isDoubleJump ? DOUBLE_JUMP_VEL : FIRST_JUMP_VEL;
    player.onGround = false;
    player.jumpsLeft -= 1;
    player.targetRotation += isDoubleJump ? Math.PI : Math.PI * 0.5;
    player.scaleX = 0.86;
    player.scaleY = 1.16;

    sound.playJump(isDoubleJump);
    spawnJumpParticles(isDoubleJump);
  }

  // =========================================================================
  // Collision Detection (Forgiving Hitboxes)
  // =========================================================================
  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function checkCollisions() {
    const pad = 5;
    const px = player.x + pad;
    const py = player.y + pad;
    const pw = player.size - pad * 2;
    const ph = player.size - pad * 2;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.type === "spike" || obs.type === "doubleSpike") {
        const ox = obs.x + 6;
        const oy = obs.y + 8;
        const ow = obs.w - 12;
        const oh = obs.h - 8;
        if (rectsOverlap(px, py, pw, ph, ox, oy, ow, oh)) {
          return true;
        }
      } else {
        const ox = obs.x + 3;
        const oy = obs.y + 3;
        const ow = obs.w - 6;
        const oh = obs.h - 6;
        if (rectsOverlap(px, py, pw, ph, ox, oy, ow, oh)) {
          return true;
        }
      }
    }
    return false;
  }

  // =========================================================================
  // Update Loop (Delta-Time Driven)
  // =========================================================================
  function updateParallax(dt, activeSpeed) {
    gridOffset = (gridOffset + activeSpeed * dt) % 64;

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.nx -= (activeSpeed * s.speedFactor * dt) / Math.max(worldWidth, 480);
      if (s.nx < 0) s.nx += 1;
    }

    for (let i = 0; i < speedStreaks.length; i++) {
      const st = speedStreaks[i];
      st.x -= activeSpeed * 0.72 * dt;
      if (st.x + st.len < 0) {
        st.x = worldWidth + Math.random() * 240;
        st.ny = 0.14 + Math.random() * 0.62;
      }
    }

    const mountainSpan = mountains.length * 180;
    for (let i = 0; i < mountains.length; i++) {
      mountains[i].x -= activeSpeed * 0.2 * dt;
      if (mountains[i].x + mountains[i].w < -20) {
        mountains[i].x += mountainSpan;
      }
    }

    const skylineSpan = skyline.length * 95;
    for (let i = 0; i < skyline.length; i++) {
      skyline[i].x -= activeSpeed * 0.42 * dt;
      if (skyline[i].x + skyline[i].w < -20) {
        skyline[i].x += skylineSpan;
      }
    }
  }

  function updateEffects(dt) {
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
    }

    const drag = Math.pow(0.92, dt * 60);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += GRAVITY * p.gravityScale * dt;
      p.vx *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.y > groundY - p.size) {
        p.y = groundY - p.size;
        p.vy *= -0.35;
      }
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      sw.radius = 8 + (sw.maxRadius - 8) * progress;
    }

    // Fade and scroll player motion afterimages
    for (let i = player.afterimages.length - 1; i >= 0; i--) {
      const img = player.afterimages[i];
      img.life -= dt;
      img.x -= speed * dt;
      if (img.life <= 0) {
        player.afterimages.splice(i, 1);
      }
    }
  }

  function update(dt) {
    if (state === GAME_STATE.START) {
      updateParallax(dt, 90);
      updateEffects(dt);
      return;
    }

    if (state === GAME_STATE.GAMEOVER) {
      updateEffects(dt);
      return;
    }

    if (state === GAME_STATE.PAUSED) {
      return;
    }

    elapsed += dt;
    speed = Math.min(MAX_SPEED, BASE_SPEED + elapsed * SPEED_ACCEL);
    score += dt * SCORE_RATE;

    const intScore = Math.floor(score);
    if (intScore > highScore) {
      highScore = intScore;
      beatHighScoreInRun = true;
      writeStorage(HIGH_SCORE_KEY, highScore);
    }

    const milestone = Math.floor(intScore / 100);
    if (milestone > lastMilestone && intScore > 0) {
      lastMilestone = milestone;
      sound.playMilestone();
    }

    syncScoreUI();
    updateParallax(dt, speed);

    // Smoothly relax squash & stretch back to (1, 1)
    const relax = Math.min(1, dt * 15);
    player.scaleX += (1 - player.scaleX) * relax;
    player.scaleY += (1 - player.scaleY) * relax;

    // Exact midpoint integration so jump arc is identical at 60Hz & 120Hz
    if (!player.onGround) {
      player.y += player.vy * dt + 0.5 * GRAVITY * dt * dt;
      player.vy += GRAVITY * dt;
      player.rotation += (player.targetRotation - player.rotation) * Math.min(1, dt * 14);

      if (player.y >= groundY - player.size) {
        player.y = groundY - player.size;
        player.vy = 0;
        player.onGround = true;
        player.jumpsLeft = 2;
        player.scaleX = 1.16;
        player.scaleY = 0.84;
        player.targetRotation = player.rotation;
        spawnLandingSparks();
      }
    } else {
      // Continuously roll the ball along the neon track
      const rollRate = speed / (player.size * 0.5);
      player.rotation += rollRate * dt;
      player.targetRotation = player.rotation;
    }

    // Running trail sparks & subtle afterimage trail
    player.trailTimer -= dt;
    if (player.trailTimer <= 0) {
      player.trailTimer = player.onGround ? 0.045 : 0.032;
      player.afterimages.push({
        x: player.x,
        y: player.y,
        rotation: player.rotation,
        life: 0.14,
        maxLife: 0.14,
        color: player.jumpsLeft === 0 ? "#ff2a85" : "#00f5ff",
      });

      if (player.onGround) {
        particles.push({
          x: player.x + 2,
          y: groundY - 3 - Math.random() * 6,
          vx: -speed * 0.35 - Math.random() * 40,
          vy: -15 - Math.random() * 35,
          size: 2 + Math.random() * 2,
          life: 0.22,
          maxLife: 0.22,
          color: "#00f5ff",
          gravityScale: 0.05,
        });
      }
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      obstacles[i].x -= speed * dt;
      if (obstacles[i].x + obstacles[i].w < -60) {
        obstacles.splice(i, 1);
      }
    }

    updateEffects(dt);

    if (checkCollisions()) {
      endGame();
    }
  }

  // =========================================================================
  // Rendering
  // =========================================================================
  function drawRoundedRect(x, y, width, height, radius) {
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      return;
    }
    const r = Math.min(radius, width * 0.5, height * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawSynthwaveSun() {
    const sunX = worldWidth * 0.72;
    const sunY = groundY * 0.56;
    const sunR = Math.max(46, Math.min(worldWidth, worldHeight) * 0.13);

    // Subtle atmospheric outer halo
    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.6, sunX, sunY, sunR * 2.1);
    halo.addColorStop(0, "rgba(255, 42, 133, 0.24)");
    halo.addColorStop(0.5, "rgba(157, 78, 221, 0.1)");
    halo.addColorStop(1, "rgba(157, 78, 221, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Crisp retro synthwave sun disc with horizontal scanline stripes
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();

    const discGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    discGrad.addColorStop(0, "rgba(255, 209, 102, 0.85)");
    discGrad.addColorStop(0.45, "rgba(255, 42, 133, 0.72)");
    discGrad.addColorStop(1, "rgba(157, 78, 221, 0.55)");
    ctx.fillStyle = discGrad;
    ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

    // Scanline cutouts in lower half of the sun
    ctx.fillStyle = "#0e102e";
    for (let i = 0; i < 5; i++) {
      const bandY = sunY + sunR * (0.08 + i * 0.17);
      const bandH = 2 + i * 1.6;
      ctx.fillRect(sunX - sunR, bandY, sunR * 2, bandH);
    }
    ctx.restore();
  }

  function drawBackground(timeSec) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, "#050712");
    skyGrad.addColorStop(0.6, "#0b102b");
    skyGrad.addColorStop(1, "#181038");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, worldWidth, groundY);

    // Stars
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.5 + s.twinkleOffset));
      ctx.fillStyle = `rgba(195, 240, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(s.nx * worldWidth, s.ny * groundY, s.r, s.r);
    }

    drawSynthwaveSun();

    // Faint horizontal speed streaks during active runs
    if (state === GAME_STATE.PLAYING) {
      const speedRatio = (speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
      const streakBoost = 0.4 + speedRatio * 0.6;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < speedStreaks.length; i++) {
        const st = speedStreaks[i];
        const y = st.ny * groundY;
        ctx.strokeStyle = `rgba(0, 245, 255, ${(st.alpha * streakBoost).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(st.x, y);
        ctx.lineTo(st.x + st.len, y);
        ctx.stroke();
      }
    }

    // Parallax Layer 1: Mountains
    ctx.fillStyle = "#101233";
    ctx.strokeStyle = "rgba(157, 78, 221, 0.38)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < mountains.length; i++) {
      const m = mountains[i];
      if (m.x > worldWidth || m.x + m.w < 0) continue;
      ctx.beginPath();
      ctx.moveTo(m.x, groundY);
      ctx.lineTo(m.x + m.w * 0.5, groundY - m.h);
      ctx.lineTo(m.x + m.w, groundY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Parallax Layer 2: Cyber Skyline with subtle lit windows
    for (let i = 0; i < skyline.length; i++) {
      const b = skyline[i];
      if (b.x > worldWidth || b.x + b.w < 0) continue;
      const top = groundY - b.h;
      ctx.fillStyle = "#090d22";
      ctx.fillRect(b.x, top, b.w, b.h);
      ctx.strokeStyle = "rgba(0, 245, 255, 0.18)";
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x, top, b.w, b.h);

      // Subtle roof accent
      ctx.fillStyle = b.accent;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(b.x + 2, top, b.w - 4, 2);

      // Subtle vertical window strips
      ctx.globalAlpha = 0.14;
      const cols = b.windows;
      const colStep = (b.w - 14) / Math.max(1, cols);
      for (let c = 0; c < cols; c++) {
        ctx.fillRect(b.x + 7 + c * colStep, top + 12, 3, b.h - 24);
      }
      ctx.globalAlpha = 1;
    }

    // Horizon bloom above track
    const horizonGlow = ctx.createLinearGradient(0, groundY - 36, 0, groundY);
    horizonGlow.addColorStop(0, "rgba(0, 245, 255, 0)");
    horizonGlow.addColorStop(1, "rgba(0, 245, 255, 0.12)");
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, groundY - 36, worldWidth, 36);
  }

  function drawGround() {
    const floorGrad = ctx.createLinearGradient(0, groundY, 0, worldHeight);
    floorGrad.addColorStop(0, "#10173d");
    floorGrad.addColorStop(1, "#05060f");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, groundY, worldWidth, worldHeight - groundY);

    ctx.strokeStyle = "rgba(0, 245, 255, 0.18)";
    ctx.lineWidth = 1;
    const floorHeight = worldHeight - groundY;
    for (let row = 1; row <= 4; row++) {
      const y = groundY + (row * row * floorHeight) / 20;
      if (y > worldHeight) break;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(worldWidth, y);
      ctx.stroke();
    }

    const step = 64;
    for (let x = -gridOffset; x < worldWidth + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x - 45, worldHeight);
      ctx.stroke();
    }

    // Glowing horizon rail
    ctx.save();
    ctx.strokeStyle = "#00f5ff";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#00f5ff";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(worldWidth, groundY);
    ctx.stroke();
    ctx.restore();
  }

  function drawSpike(x, y, w, h, color) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 42, 133, 0.25)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 15;

    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w * 0.5, y);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffd6e8";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + 7);
    ctx.lineTo(x + w * 0.5, y + h - 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawObstacles(timeSec) {
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.type === "spike") {
        drawSpike(obs.x, obs.y, obs.w, obs.h, obs.color);
      } else if (obs.type === "doubleSpike") {
        const halfW = obs.w * 0.5;
        drawSpike(obs.x, obs.y, halfW, obs.h, obs.color);
        drawSpike(obs.x + halfW, obs.y, halfW, obs.h, obs.color);
      } else if (obs.type === "hover") {
        const bob = Math.sin(timeSec * 6 + obs.x * 0.04) * 2.5;
        const y = obs.y + bob;
        ctx.save();
        ctx.fillStyle = "rgba(24, 10, 44, 0.92)";
        ctx.strokeStyle = obs.color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = obs.color;
        ctx.shadowBlur = 16;
        drawRoundedRect(obs.x, y, obs.w, obs.h, 6);
        ctx.fill();
        ctx.stroke();

        // Drone core energy bar
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#f3d5ff";
        ctx.fillRect(obs.x + 8, y + obs.h * 0.5 - 2, obs.w - 16, 4);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = "rgba(18, 10, 34, 0.92)";
        ctx.strokeStyle = obs.color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = obs.color;
        ctx.shadowBlur = 15;
        drawRoundedRect(obs.x, obs.y, obs.w, obs.h, 4);
        ctx.fill();
        ctx.stroke();

        // Inner neon core & hazard line detail
        ctx.shadowBlur = 0;
        ctx.fillStyle = obs.color;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(obs.x + 5, obs.y + 5, obs.w - 10, obs.h - 10);

        ctx.globalAlpha = 0.6;
        ctx.fillRect(obs.x + 7, obs.y + 8, obs.w - 14, 3);
        ctx.restore();
      }
    }
  }

  function drawPlayer() {
    if (state === GAME_STATE.GAMEOVER) return;

    const radius = player.size * 0.5;

    // Circular motion afterimages
    for (let i = 0; i < player.afterimages.length; i++) {
      const img = player.afterimages[i];
      const alpha = (img.life / img.maxLife) * 0.24;
      const cx = img.x + radius;
      const cy = img.y + radius;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = img.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const cx = player.x + radius;
    const cy = player.y + radius;
    // Keep outer border signature cyan for instant player-vs-hazard contrast;
    // inner core reflects remaining jump charges (2: cyan, 1: gold, 0: magenta)
    const bodyColor = "#00f5ff";
    const coreColor =
      player.jumpsLeft === 2 ? "#9bfaff" : player.jumpsLeft === 1 ? "#ffd166" : "#ff6ba8";

    ctx.save();
    // Anchor squash/stretch around bottom center when grounded, center when airborne
    if (player.onGround) {
      ctx.translate(cx, player.y + player.size);
      ctx.scale(player.scaleX, player.scaleY);
      ctx.translate(0, -radius);
    } else {
      ctx.translate(cx, cy);
      ctx.scale(player.scaleX, player.scaleY);
    }
    ctx.rotate(player.rotation);

    ctx.shadowColor = bodyColor;
    ctx.shadowBlur = 22;

    // Outer glowing neon ball
    ctx.fillStyle = "#062c3d";
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle rolling energy arcs inside the orb
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(0, 245, 255, 0.45)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 5, -0.45, 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius - 5, Math.PI - 0.45, Math.PI + 0.85);
    ctx.stroke();

    // Inner glowing orb core reflects remaining jump charge
    ctx.shadowColor = coreColor;
    ctx.shadowBlur = 10;
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.44, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEffects() {
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      ctx.restore();
    }
  }

  function render(timestamp) {
    let shakeX = 0;
    let shakeY = 0;
    if (shakeTimer > 0) {
      const mag = shakeIntensity * (shakeTimer / 0.34);
      shakeX = (Math.random() * 2 - 1) * mag;
      shakeY = (Math.random() * 2 - 1) * mag;
    }

    ctx.setTransform(
      dpr * worldScale,
      0,
      0,
      dpr * worldScale,
      shakeX * dpr,
      shakeY * dpr
    );

    const timeSec = timestamp * 0.001;
    drawBackground(timeSec);
    drawGround();
    drawObstacles(timeSec);
    drawPlayer();
    drawEffects();
  }

  // =========================================================================
  // Main Animation Loop
  // =========================================================================
  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), MAX_DT);

    update(dt);
    render(timestamp);
    window.requestAnimationFrame(loop);
  }

  // =========================================================================
  // Input & Event Listeners
  // =========================================================================
  function handleCanvasPress(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (state !== GAME_STATE.PLAYING) return;
    e.preventDefault();
    sound.ensureContext();
    jump();
  }

  if (window.PointerEvent) {
    canvas.addEventListener("pointerdown", handleCanvasPress, { passive: false });
  } else {
    canvas.addEventListener("touchstart", handleCanvasPress, { passive: false });
    canvas.addEventListener("mousedown", handleCanvasPress);
  }

  wrapper.addEventListener(
    "touchmove",
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.key === " " || e.code === "ArrowUp") {
      e.preventDefault();
      if (e.repeat) return;

      if (state === GAME_STATE.PLAYING) {
        sound.ensureContext();
        jump();
      } else if (state === GAME_STATE.START || state === GAME_STATE.GAMEOVER) {
        startGame();
      }
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state === GAME_STATE.PLAYING) {
        pauseGame();
      } else if (state === GAME_STATE.PAUSED) {
        resumeGame();
      }
    }
  });

  playBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  pauseRestartBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", resumeGame);

  pauseBtn.addEventListener("click", () => {
    if (state === GAME_STATE.PLAYING) {
      pauseGame();
    } else if (state === GAME_STATE.PAUSED) {
      resumeGame();
    }
  });

  muteBtn.addEventListener("click", () => {
    sound.setMuted(!sound.muted);
    syncMuteUI();
    if (!sound.muted) {
      sound.ensureContext();
      sound.playClick();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pauseGame(true);
    } else {
      lastTimestamp = performance.now();
    }
  });

  window.addEventListener("blur", () => {
    pauseGame(true);
  });

  window.addEventListener("resize", updateCanvasSize);
  window.addEventListener("orientationchange", updateCanvasSize);

  // =========================================================================
  // Initialization
  // =========================================================================
  updateCanvasSize();
  resetRun();
  syncMuteUI();
  syncScoreUI();
  setScreenVisibility();
  window.requestAnimationFrame(loop);
})();
