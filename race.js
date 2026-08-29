/* ==========================================================================
   Şampiyon Ahır — Yarış motoru: canvas'ta yandan görünüşlü, kamera takipli
   bir at yarışı simülasyonu. app.js ile aynı global kapsamı paylaşır
   (state, HORSE_DEFS, generateRivals, raceTypeFor, saveState, toast,
   switchScreen, theme.js'teki drawHorse vb. oradan gelir).
   ========================================================================== */
"use strict";

const PPP = 9; // pixel-per-percent — %100 mesafenin dünya genişliği (dar tutuldu ki tüm sürü kadraja sığsın)
const FINISH_PAD = 260;
const RACE_TIMEOUT = 40;

let canvas, ctx, canvasWrap;
let dpr = 1;
let raceActive = false;
let raceRAF = null;
let raceSpeed = 1;
let raceClock = 0;
let currentRaceIdx = 0;
let runners = []; // { id, name, coat, mane, isPlayer, speed, stamina, accel, progress, luck, finishTime, placement, dust:[] }
let cameraX = 0;
let shakeTime = 0, shakeMag = 0;
let confettiParticles = [];

function initCanvasIfNeeded() {
  canvasWrap = document.getElementById("raceCanvasWrap");
  canvas = document.getElementById("raceCanvas");
  ctx = canvas.getContext("2d");
  if (!canvas.dataset.wired) {
    canvas.dataset.wired = "1";
    window.addEventListener("resize", resizeCanvas);
  }
}
function resizeCanvas() {
  if (!canvasWrap || !canvas) return;
  const w = canvasWrap.clientWidth, h = canvasWrap.clientHeight;
  if (!w || !h) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + "px"; canvas.style.height = h + "px";
}

/* ============================== BAŞLAT / BİTİR ============================== */
function startRace(raceIdx) {
  if (!state.activeHorse) { toast("Önce Ahır'dan bir at seç!"); switchScreen("stable"); return; }
  currentRaceIdx = raceIdx;
  raceClock = 0;
  cameraX = 0;
  shakeTime = 0;
  raceSpeed = 1;
  confettiParticles = [];

  const type = raceTypeFor(raceIdx);
  const playerStats = horseEffectiveStats(state.activeHorse);
  const playerDef = horseDef(state.activeHorse);
  const rivals = generateRivals(raceIdx);

  runners = [];
  runners.push(makeRunner({
    id: "player", name: playerDef.name, coat: playerDef.coat, mane: playerDef.mane,
    isPlayer: true, jockeyColor: "#ffd24d",
    speed: playerStats.speed * type.weights.speed,
    stamina: playerStats.stamina * type.weights.stamina,
    accel: playerStats.accel * type.weights.accel,
    rarity: playerDef.rarity,
  }, 0));
  rivals.forEach((r, i) => {
    runners.push(makeRunner({
      id: "rival" + i, name: r.name, coat: r.coat, mane: r.mane, isPlayer: false, jockeyColor: "#8a8a99",
      speed: r.speed * type.weights.speed, stamina: r.stamina * type.weights.stamina, accel: r.accel * type.weights.accel,
      rarity: "common",
    }, i + 1));
  });

  switchScreen("race");
  initCanvasIfNeeded();
  resizeCanvas();
  updateRaceHud();
  raceActive = true;
  if (raceRAF) cancelAnimationFrame(raceRAF);
  let lastTs = performance.now();
  function loop(ts) {
    if (!raceActive) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000) * raceSpeed;
    lastTs = ts;
    updateRace(dt);
    renderRace();
    raceRAF = requestAnimationFrame(loop);
  }
  raceRAF = requestAnimationFrame(loop);
  document.getElementById("raceExitBtn").onclick = () => confirmExitRace();
  document.getElementById("raceSpeedBtn").onclick = () => toggleRaceSpeed();
  updateSpeedBtn();
}

function makeRunner(def, lane) {
  return {
    ...def, lane, progress: 0, worldX: lane * -4, // hafif farklı start konumu (görsel çeşitlilik)
    accelT: 0, luck: 0.94 + Math.random() * 0.12, dust: [], finishTime: null, placement: null,
  };
}

function toggleRaceSpeed() { raceSpeed = raceSpeed === 1 ? 2 : 1; updateSpeedBtn(); }
function updateSpeedBtn() { document.getElementById("raceSpeedBtn").textContent = raceSpeed === 1 ? "1x" : "2x"; }

function confirmExitRace() {
  showModal(`<h3>Yarıştan çık?</h3><p class="panel-desc">Bu yarıştaki ilerlemen kaybolur.</p>
    <button class="btn btn-danger" id="exitConfirmBtn">Çık</button>
    <button class="btn btn-secondary" id="exitCancelBtn">Devam Et</button>`);
  document.getElementById("exitCancelBtn").addEventListener("click", closeModal);
  document.getElementById("exitConfirmBtn").addEventListener("click", () => { closeModal(); endRace(true); });
}

function endRace(silent) {
  raceActive = false;
  if (raceRAF) cancelAnimationFrame(raceRAF);
  if (silent) { switchScreen("home"); return; }

  const player = runners.find(r => r.isPlayer);
  const placement = player.placement || runners.length;
  const stars = placement === 1 ? 3 : placement <= 3 ? 2 : 1;
  const prevStars = state.raceStars[currentRaceIdx] || 0;
  state.raceStars[currentRaceIdx] = Math.max(prevStars, stars);
  if (currentRaceIdx === state.raceIndex && state.raceIndex < TOTAL_RACES - 1) state.raceIndex++;

  const rewardTable = [140, 90, 60, 35, 20, 10];
  const coinReward = Math.round((rewardTable[placement - 1] || 10) * (1 + currentRaceIdx * 0.18));
  state.coins += coinReward;
  const xpGain = placement === 1 ? 18 : placement <= 3 ? 10 : 5;
  gainStatXp(state.activeHorse, "speed", xpGain);
  gainStatXp(state.activeHorse, "stamina", Math.round(xpGain * 0.7));
  saveState();

  const placeLabel = placement === 1 ? "🥇 1." : placement === 2 ? "🥈 2." : placement === 3 ? "🥉 3." : `${placement}.`;
  showModal(`
    <div class="result-modal ${placement <= 3 ? "win" : "lose"}">
      <div class="result-icon">${placement === 1 ? "🏆" : "🏁"}</div>
      <h2>${placeLabel} sırada bitirdin!</h2>
      <div class="result-stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</div>
      <div class="result-rewards">
        <div>🪙 +${coinReward} jeton</div>
        <div>📈 +${xpGain} Hız XP, +${Math.round(xpGain * 0.7)} Dayanıklılık XP</div>
      </div>
      <button class="btn btn-primary btn-big" id="resultContinueBtn">Devam Et</button>
    </div>`);
  document.getElementById("resultContinueBtn").addEventListener("click", () => { closeModal(); switchScreen("home"); });
}

/* ============================== SİMÜLASYON ============================== */
function updateRace(dt) {
  raceClock += dt;
  let allFinished = true;
  let finishedCount = runners.filter(r => r.finishTime !== null).length;

  runners.forEach(r => {
    if (r.finishTime !== null) return;
    allFinished = false;
    r.accelT += dt;
    const accelRamp = Math.min(1, r.accelT / Math.max(0.6, 2.6 - r.accel / 11));
    const fatigueRate = 0.4 * (1 - Math.min(1, r.stamina / 24));
    const staminaFactor = 1 - Math.max(0, (r.progress - 58) / 42) * fatigueRate;
    const noise = 1 + (Math.random() - 0.5) * 0.05;
    const pctPerSec = r.speed * 0.62 * accelRamp * staminaFactor * r.luck * noise;
    r.progress = Math.min(100, r.progress + pctPerSec * dt);
    r.worldX = r.progress * PPP;

    if (Math.random() < 0.55) {
      r.dust.push({ x: r.worldX - 0.35 * PPP, age: 0, life: 0.35 + Math.random() * 0.15 });
    }
    r.dust.forEach(d => d.age += dt);
    r.dust = r.dust.filter(d => d.age < d.life);

    if (r.progress >= 100 && r.finishTime === null) {
      r.finishTime = raceClock;
      finishedCount++;
      r.placement = finishedCount;
      if (r.isPlayer) { triggerShake(6); spawnConfetti(); }
    }
  });

  // Kamera lidere değil, sürünün ortasına (baştaki+sondaki ortalaması)
  // kilitlenir — yalnızca lideri takip etmek geride kalanları kadraj
  // dışına itiyordu, oysa yarışın gösterisi tüm sürünün görünmesinde.
  const minP = Math.min(...runners.map(r => r.progress));
  const maxP = Math.max(...runners.map(r => r.progress));
  const packCenterX = ((minP + maxP) / 2) * PPP;
  const w = canvas.width / dpr;
  const trackWidth = 100 * PPP + FINISH_PAD;
  cameraX = Math.max(0, Math.min(trackWidth - w, packCenterX - w * 0.4));

  updateConfetti(dt);
  if (shakeTime > 0) shakeTime -= dt;

  updateRaceHud();

  if (allFinished || raceClock >= RACE_TIMEOUT) {
    if (raceClock >= RACE_TIMEOUT) {
      // süre doldu: bitirmeyenleri kalan mesafeye göre sırala
      let rank = finishedCount;
      runners.filter(r => r.finishTime === null).sort((a, b) => b.progress - a.progress).forEach(r => {
        rank++; r.placement = rank; r.finishTime = raceClock;
      });
    }
    setTimeout(() => endRace(false), 900);
    raceActive = false;
  }
}

function updateRaceHud() {
  const player = runners.find(r => r.isPlayer);
  document.getElementById("raceNameLabelInBattle").textContent = raceName(currentRaceIdx);
  document.getElementById("raceProgressLabel").textContent = `${Math.round(player.progress)}%`;
  const sortedByProgress = runners.slice().sort((a, b) => b.progress - a.progress);
  const livePos = sortedByProgress.indexOf(player) + 1;
  document.getElementById("racePositionLabel").textContent = `${livePos}/${runners.length}`;
}

function spawnConfetti() {
  for (let i = 0; i < 40; i++) {
    confettiParticles.push({
      x: Math.random(), y: -0.1, vx: (Math.random() - 0.5) * 0.3, vy: 0.4 + Math.random() * 0.5,
      color: ["#ffd24d", "#ff6b3d", "#6fbf73", "#4dc9ff"][i % 4], size: 3 + Math.random() * 3, rot: Math.random() * Math.PI,
    });
  }
}
function updateConfetti(dt) {
  confettiParticles.forEach(p => { p.y += p.vy * dt; p.x += p.vx * dt; p.rot += dt * 3; });
  confettiParticles = confettiParticles.filter(p => p.y < 1.15);
}
function triggerShake(mag) { if (state.settings.shake) shakeTime = 0.3, shakeMag = mag; }

/* ============================== RENDER ============================== */
function renderRace() {
  if (!ctx) return;
  const w = canvas.width / dpr, h = canvas.height / dpr;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  let ox = 0;
  if (shakeTime > 0) { ox = (Math.random() - 0.5) * shakeMag; ctx.translate(ox, 0); }

  drawSky(w, h);
  drawTrack(w, h);

  const laneH = h / runners.length;
  runners.forEach((r, i) => {
    const laneY = laneH * (i + 0.5);
    drawDust(r, laneY);
    const screenX = r.worldX - cameraX;
    const phase = raceClock * 9 * (0.6 + r.speed / 30);
    drawHorse(ctx, screenX, laneY + 8, laneH * 0.34, {
      coatColor: r.coat, maneColor: r.mane, phase: r.finishTime !== null ? 0.6 : phase,
      jockeyColor: r.jockeyColor, rarity: r.rarity,
    });
    // isim + sıra rozeti
    ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = r.isPlayer ? "#ffd24d" : "rgba(255,255,255,0.85)";
    ctx.fillText(r.name, screenX, laneY - laneH * 0.32);
  });

  drawFinishLine(w, h);
  drawConfetti(w, h);

  ctx.restore();
}

function drawSky(w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#ffb870"); g.addColorStop(0.45, "#ff8a5c"); g.addColorStop(1, "#7a4a3a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // uzak tribün siluetleri (parallax — kameranın yavaş bir kısmı)
  ctx.fillStyle = "rgba(60,30,25,0.35)";
  for (let i = 0; i < 8; i++) {
    const bx = (i * 140 - (cameraX * 0.15) % 140) ;
    ctx.beginPath(); ctx.ellipse(bx, h * 0.28, 60, 22, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTrack(w, h) {
  const laneH = h / runners.length;
  for (let i = 0; i < runners.length; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#b5793f" : "#a56a34";
    ctx.fillRect(0, i * laneH, w, laneH);
  }
  // şerit çizgileri (kamera ile kayar)
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2; ctx.setLineDash([14, 16]);
  ctx.lineDashOffset = -cameraX;
  for (let i = 1; i < runners.length; i++) {
    ctx.beginPath(); ctx.moveTo(0, i * laneH); ctx.lineTo(w, i * laneH); ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawDust(r, laneY) {
  r.dust.forEach(d => {
    const t = d.age / d.life;
    const sx = d.x - cameraX;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.35;
    ctx.fillStyle = "#e8d7b0";
    ctx.beginPath(); ctx.arc(sx, laneY + 14 + t * 6, 4 + t * 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
}

function drawFinishLine(w, h) {
  const fx = 100 * PPP - cameraX;
  if (fx < -20 || fx > w + 20) return;
  const tile = 10;
  for (let y = 0; y < h; y += tile) {
    ctx.fillStyle = (Math.floor(y / tile) % 2 === 0) ? "#1a1410" : "#f5ede0";
    ctx.fillRect(fx, y, 6, tile);
  }
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
  ctx.save(); ctx.translate(fx + 3, 14); ctx.rotate(-Math.PI / 2);
  ctx.fillText("BİTİŞ", 0, -8);
  ctx.restore();
}

function drawConfetti(w, h) {
  confettiParticles.forEach(p => {
    ctx.save();
    ctx.translate(p.x * w, p.y * h);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  });
}
