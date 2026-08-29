/* ==========================================================================
   Şampiyon Ahır — Ana veri, durum (state), kayıt ve meta arayüz (ana ekran,
   ahır/kadro, antrenman, avcılık/gacha, yarış takvimi, mağaza, ayarlar).
   Yarış motoru ve canvas render döngüsü race.js'te; bu dosya ile aynı
   global kapsamı paylaşır (theme.js'teki drawHorse/mountHorseIcon dahil).

   ÖNEMLİ — İLERLEME SÖZLEŞMESİ:
   SAVE_KEY ve HORSE_DEFS içindeki mevcut id'ler kalıcıdır, ileride SAKIN
   değiştirilmez. Yeni at/yarış eklemek için dizilere yeni satır eklemek
   yeterli. freshState() varsayılanları verir, loadState() eski bir kayıtta
   bulunmayan alanları güvenli varsayılanla doldurur — hiçbir güncelleme
   oyuncunun jeton/at/yarış ilerlemesini silmez.

   TİCARİ NOT (mağaza / IAP): elmas paketleri demo modda — gerçek ödeme
   alınmıyor, arayüzde açıkça belirtiliyor. Gerçek tahsilat için bir ödeme
   sağlayıcısı (Stripe/RevenueCat) + sunucu taraflı doğrulama gerekir.
   ========================================================================== */
"use strict";

/* ============================== AT TANIMLARI ============================== */
const HORSE_DEFS = [
  { id: "chestnut",  name: "Kestane Yıldız",   rarity: "common",    coat: "#a0673d", mane: "#2b1f16", speed: 8,  stamina: 9,  accel: 7 },
  { id: "gray",      name: "Duman Gri",        rarity: "common",    coat: "#9aa0ad", mane: "#4a4d55", speed: 9,  stamina: 7,  accel: 8 },
  { id: "bay",       name: "Bahar Rüzgarı",    rarity: "rare",      coat: "#6b4226", mane: "#241a10", speed: 11, stamina: 10, accel: 9 },
  { id: "black",     name: "Gece Yıldırımı",   rarity: "rare",      coat: "#2b2320", mane: "#0d0a08", speed: 12, stamina: 8,  accel: 11 },
  { id: "palomino",  name: "Altın Tay",        rarity: "rare",      coat: "#e0b95c", mane: "#fff2cc", speed: 10, stamina: 11, accel: 9 },
  { id: "pinto",     name: "Alaca Fırtına",    rarity: "epic",      coat: "#caa472", mane: "#3a2a1c", speed: 14, stamina: 13, accel: 12 },
  { id: "silver",    name: "Gümüş Şimşek",     rarity: "epic",      coat: "#c9c9d6", mane: "#6e7180", speed: 15, stamina: 11, accel: 14 },
  { id: "phoenix",   name: "Anka Alevi",       rarity: "legendary", coat: "#ff6b3d", mane: "#7a1f0a", speed: 18, stamina: 15, accel: 16 },
  { id: "celestial", name: "Göksel Efsane",    rarity: "legendary", coat: "#7b6bff", mane: "#2c2166", speed: 16, stamina: 18, accel: 15 },
  { id: "champion",  name: "Şampiyonlar Şampiyonu", rarity: "legendary", coat: "#ffd24d", mane: "#7a5a00", speed: 19, stamina: 17, accel: 17 },
];
const RARITY_ORDER = ["common", "rare", "epic", "legendary"];
const RARITY_LABEL = { common: "Sıradan", rare: "Nadir", epic: "Efsanevi Öncesi", legendary: "Efsanevi" };
const RARITY_WEIGHT = { common: 44, rare: 32, epic: 18, legendary: 6 };
function horseDef(id) { return HORSE_DEFS.find(h => h.id === id); }

const STAT_LABEL = { speed: "⚡ Hız", stamina: "🫀 Dayanıklılık", accel: "🚀 İvme" };
const MAX_STAT_LV = 10;
function statLevelMultiplier(lv) { return 1 + (lv - 1) * 0.09; }
function xpForStatLevel(lv) { return Math.round(40 + lv * 22); }

function horseStatLv(horseId, stat) { return (state.horseStats[horseId] && state.horseStats[horseId][stat + "Lv"]) || 1; }
function horseStatXp(horseId, stat) { return (state.horseStats[horseId] && state.horseStats[horseId][stat + "Xp"]) || 0; }
function ownsHorse(id) { return state.stable.includes(id); }

function horseEffectiveStats(id) {
  const def = horseDef(id);
  return {
    speed: def.speed * statLevelMultiplier(horseStatLv(id, "speed")),
    stamina: def.stamina * statLevelMultiplier(horseStatLv(id, "stamina")),
    accel: def.accel * statLevelMultiplier(horseStatLv(id, "accel")),
  };
}
function horsePower(id) {
  const st = horseEffectiveStats(id);
  return Math.round(st.speed * 2.2 + st.stamina * 1.6 + st.accel * 1.8);
}

/* ============================== YARIŞ / LİG TANIMLARI ============================== */
const RACE_TYPES = [
  { id: "sprint", name: "Sprint · 1000m", weights: { accel: 1.35, speed: 1.1, stamina: 0.55 } },
  { id: "mile",   name: "Mil · 1600m",    weights: { accel: 1.0,  speed: 1.05, stamina: 0.95 } },
  { id: "long",   name: "Uzun Mesafe · 2400m", weights: { accel: 0.6, speed: 1.0, stamina: 1.4 } },
];
const LEAGUE_NAMES = ["Bronz Lig", "Gümüş Lig", "Altın Lig", "Platin Lig", "Şampiyonlar Ligi"];
const RACES_PER_LEAGUE = 4;
const TOTAL_RACES = LEAGUE_NAMES.length * RACES_PER_LEAGUE;
const RIVAL_NAMES = ["Rüzgar Kılıcı", "Toz Bulutu", "Şafak Koşucusu", "Demir Nal", "Kasırga", "Yıldız Tozu", "Gölge Adım", "Alev Topuk", "Fırtına Kanadı", "Zafer Oku"];
const RIVAL_COATS = ["#8a6a4a", "#5c5c66", "#b5793f", "#3a3430", "#c98a5a", "#7a8a6a", "#9a5a5a", "#6a6a9a"];

function leagueIndexForRace(raceIdx) { return Math.floor(raceIdx / RACES_PER_LEAGUE); }
function raceTypeFor(raceIdx) { return RACE_TYPES[raceIdx % RACE_TYPES.length]; }
function raceName(raceIdx) {
  const league = LEAGUE_NAMES[leagueIndexForRace(raceIdx)];
  return `${league} — ${raceTypeFor(raceIdx).name}`;
}

// Zorluk formülle üretiliyor — 20 yarışı elle dengelemek yerine, yeni
// yarış eklemek TOTAL_RACES'i artırmaktan ibaret.
function generateRivals(raceIdx) {
  const power = 1 + raceIdx * 0.16;
  const rivals = [];
  for (let i = 0; i < 5; i++) {
    const name = RIVAL_NAMES[(raceIdx * 5 + i) % RIVAL_NAMES.length];
    const coat = RIVAL_COATS[(raceIdx + i) % RIVAL_COATS.length];
    rivals.push({
      name, coat, mane: "#241a10",
      speed: (8 + Math.random() * 4) * power,
      stamina: (8 + Math.random() * 4) * power,
      accel: (8 + Math.random() * 4) * power,
    });
  }
  return rivals;
}

/* ============================== KAYIT / DURUM ============================== */
const SAVE_KEY = "champStableSave_v1";
const STARTER_HORSES = ["chestnut", "gray"];
const MAX_ENERGY = 10;
const ENERGY_REGEN_MS = 4 * 60 * 1000; // 4 dakikada 1 enerji

function freshState() {
  return {
    coins: 300,
    gems: 260,
    stable: STARTER_HORSES.slice(),
    horseStats: Object.fromEntries(STARTER_HORSES.map(id => [id, { speedLv: 1, speedXp: 0, staminaLv: 1, staminaXp: 0, accelLv: 1, accelXp: 0 }])),
    activeHorse: STARTER_HORSES[0],
    raceIndex: 0,
    raceStars: {},
    pity: { scout: { sinceEpic: 0 }, champion: { sinceEpic: 0, sinceLegendary: 0 } },
    energy: MAX_ENERGY,
    energyLastTick: Date.now(),
    settings: { sound: true, shake: true },
  };
}

let state = freshState();

function loadState() {
  const fresh = freshState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const loaded = JSON.parse(raw);
      state = Object.assign(fresh, loaded);
      state.horseStats = Object.assign({}, fresh.horseStats, loaded.horseStats);
      state.raceStars = Object.assign({}, fresh.raceStars, loaded.raceStars);
      state.settings = Object.assign({}, fresh.settings, loaded.settings);
      state.pity = Object.assign({}, fresh.pity, loaded.pity);
      state.pity.scout = Object.assign({}, fresh.pity.scout, loaded.pity && loaded.pity.scout);
      state.pity.champion = Object.assign({}, fresh.pity.champion, loaded.pity && loaded.pity.champion);
      state.stable = Array.isArray(loaded.stable) && loaded.stable.length ? loaded.stable : fresh.stable;
      state.activeHorse = loaded.activeHorse && ownsHorse(loaded.activeHorse) ? loaded.activeHorse : state.stable[0];
    } else {
      state = fresh;
    }
  } catch (e) {
    state = fresh;
  }
  regenEnergy();
}

function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* yok say */ }
}
setInterval(() => { regenEnergy(); saveState(); }, 5000);
window.addEventListener("pagehide", saveState);
window.addEventListener("beforeunload", saveState);

function regenEnergy() {
  if (state.energy >= MAX_ENERGY) { state.energyLastTick = Date.now(); return; }
  const elapsed = Date.now() - state.energyLastTick;
  const gained = Math.floor(elapsed / ENERGY_REGEN_MS);
  if (gained > 0) {
    state.energy = Math.min(MAX_ENERGY, state.energy + gained);
    state.energyLastTick += gained * ENERGY_REGEN_MS;
  }
}
function energyRegenEtaMs() {
  if (state.energy >= MAX_ENERGY) return 0;
  return ENERGY_REGEN_MS - ((Date.now() - state.energyLastTick) % ENERGY_REGEN_MS);
}

/* ============================== AVCILIK / GACHA ============================== */
function pullRarity(pool, pity, guaranteeEpicAt, guaranteeLegendaryAt) {
  pity.sinceEpic = (pity.sinceEpic || 0) + 1;
  if (pity.sinceLegendary !== undefined) pity.sinceLegendary++;
  if (guaranteeLegendaryAt && pity.sinceLegendary >= guaranteeLegendaryAt) {
    pity.sinceLegendary = 0; pity.sinceEpic = 0;
    return "legendary";
  }
  const forceEpicPlus = pity.sinceEpic >= guaranteeEpicAt;
  const totalW = pool.reduce((s, r) => s + RARITY_WEIGHT[r], 0);
  let roll = Math.random() * totalW;
  let picked = pool[pool.length - 1];
  for (const r of pool) {
    if (roll < RARITY_WEIGHT[r]) { picked = r; break; }
    roll -= RARITY_WEIGHT[r];
  }
  if (forceEpicPlus && picked !== "epic" && picked !== "legendary") {
    picked = pool.includes("epic") ? "epic" : pool[pool.length - 1];
  }
  if (picked === "epic" || picked === "legendary") pity.sinceEpic = 0;
  if (picked === "legendary" && pity.sinceLegendary !== undefined) pity.sinceLegendary = 0;
  return picked;
}

function scoutOne(banner) {
  const pool = banner === "scout" ? ["common", "rare", "epic"] : RARITY_ORDER;
  const pity = state.pity[banner];
  const rarity = pullRarity(pool, pity, 10, banner === "champion" ? 40 : null);
  const candidates = HORSE_DEFS.filter(h => h.rarity === rarity);
  const def = candidates[Math.floor(Math.random() * candidates.length)];
  const isDupe = ownsHorse(def.id);
  if (!isDupe) {
    state.stable.push(def.id);
    state.horseStats[def.id] = { speedLv: 1, speedXp: 0, staminaLv: 1, staminaXp: 0, accelLv: 1, accelXp: 0 };
  } else {
    // tekrar eden at: eğitim için biraz jeton + rastgele bir istatına ufak XP
    state.coins += 40;
    const stat = ["speed", "stamina", "accel"][Math.floor(Math.random() * 3)];
    gainStatXp(def.id, stat, 10);
  }
  return { def, isDupe };
}

function doScout(banner, count) {
  const cost = banner === "scout" ? 60 : 150;
  const currencyKey = banner === "scout" ? "coins" : "gems";
  const totalCost = count === 10 ? Math.round(cost * 9) : cost * count;
  if (state[currencyKey] < totalCost) return null;
  state[currencyKey] -= totalCost;
  const results = [];
  for (let i = 0; i < count; i++) results.push(scoutOne(banner));
  saveState();
  return results;
}

/* ============================== ANTRENMAN (XP) ============================== */
function gainStatXp(horseId, stat, amount) {
  const hs = state.horseStats[horseId];
  if (!hs) return;
  let lv = hs[stat + "Lv"] || 1;
  let xp = (hs[stat + "Xp"] || 0) + amount;
  while (lv < MAX_STAT_LV && xp >= xpForStatLevel(lv)) {
    xp -= xpForStatLevel(lv);
    lv++;
  }
  if (lv >= MAX_STAT_LV) { lv = MAX_STAT_LV; xp = 0; }
  hs[stat + "Lv"] = lv; hs[stat + "Xp"] = xp;
}

/* ============================== EKRAN GEÇİŞİ ============================== */
function switchScreen(name) {
  document.querySelectorAll(".screen").forEach(el => { el.hidden = el.dataset.screen !== name; });
  if (name === "home") renderHome();
  if (name === "stable") renderStableScreen();
  if (name === "training") renderTrainingScreen();
  if (name === "scout") renderScoutScreen();
  if (name === "races") renderRacesScreen();
  if (name === "shop") renderShopScreen();
}

/* ============================== TOAST / MODAL ============================== */
function toast(msg) {
  const area = document.getElementById("toastArea");
  if (!area) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  area.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 300); }, 2200);
}
function showModal(html) {
  const overlay = document.getElementById("modalOverlay");
  document.getElementById("modalBox").innerHTML = html;
  overlay.classList.remove("hidden");
  overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };
}
function closeModal() { document.getElementById("modalOverlay").classList.add("hidden"); }

/* ============================== ANA EKRAN ============================== */
let energyTickTimer = null;
function renderHome() {
  document.getElementById("coinLabel").textContent = Math.floor(state.coins);
  document.getElementById("gemLabel").textContent = Math.floor(state.gems);
  document.getElementById("raceLabel").textContent = state.raceIndex + 1;
  document.getElementById("raceNameLabel").textContent = raceName(state.raceIndex);

  const preview = document.getElementById("activeHorsePreview");
  preview.innerHTML = "";
  if (state.activeHorse) {
    const def = horseDef(state.activeHorse);
    const iconWrap = document.createElement("div");
    iconWrap.className = "active-horse-icon";
    mountHorseIcon(iconWrap, state.activeHorse, 72);
    preview.appendChild(iconWrap);
    const info = document.createElement("div");
    info.className = "active-horse-info";
    info.innerHTML = `<div class="active-horse-name">${def.name}</div><div class="active-horse-power">⚡ Güç ${horsePower(state.activeHorse)}</div>`;
    preview.appendChild(info);
  }

  updateEnergyPanel();
  if (energyTickTimer) clearInterval(energyTickTimer);
  energyTickTimer = setInterval(() => { regenEnergy(); updateEnergyPanel(); }, 1000);
}
function updateEnergyPanel() {
  const el = document.getElementById("energyLabel");
  if (!el) return;
  el.textContent = `${state.energy}/${MAX_ENERGY}`;
  const eta = energyRegenEtaMs();
  document.getElementById("energyEtaLabel").textContent = eta > 0 ? `+1 için ${Math.ceil(eta / 1000)}sn` : "Dolu";
  const fill = document.getElementById("energyBarFill");
  if (fill) fill.style.width = (state.energy / MAX_ENERGY * 100) + "%";
}

/* ============================== AHIR (KADRO) ============================== */
function renderStableScreen() {
  document.getElementById("coinLabelStable").textContent = Math.floor(state.coins);
  const grid = document.getElementById("stableGrid");
  grid.innerHTML = "";
  const sorted = HORSE_DEFS.slice().sort((a, b) => {
    const ao = ownsHorse(a.id) ? 0 : 1, bo = ownsHorse(b.id) ? 0 : 1;
    if (ao !== bo) return ao - bo;
    return RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity);
  });
  sorted.forEach(def => {
    const owned = ownsHorse(def.id);
    const el = document.createElement("div");
    el.className = `horse-tile rarity-${def.rarity}` + (owned ? "" : " locked") + (state.activeHorse === def.id ? " active" : "");
    if (owned) {
      el.innerHTML = `
        <div class="horse-tile-icon"></div>
        <div class="horse-tile-name">${def.name}</div>
        <div class="horse-tile-power">⚡ ${horsePower(def.id)}</div>
        <div class="horse-tile-stats">
          <span>Hız Sv${horseStatLv(def.id, "speed")}</span>
          <span>Day Sv${horseStatLv(def.id, "stamina")}</span>
          <span>İvme Sv${horseStatLv(def.id, "accel")}</span>
        </div>
        <button class="tile-btn" data-select="${def.id}">${state.activeHorse === def.id ? "✓ Aktif" : "Seç"}</button>
      `;
      mountHorseIcon(el.querySelector(".horse-tile-icon"), def.id, 52);
      el.querySelector("[data-select]").addEventListener("click", () => {
        state.activeHorse = def.id; saveState(); renderStableScreen();
      });
    } else {
      el.innerHTML = `
        <div class="horse-tile-icon"></div>
        <div class="horse-tile-name">${def.name}</div>
        <div class="horse-tile-power">${RARITY_LABEL[def.rarity]} · Kilitli</div>
        <div class="horse-tile-locked-note">Avcılıkla kazan</div>
      `;
      const iconEl = el.querySelector(".horse-tile-icon");
      iconEl.appendChild(horseIconCanvas(def, 52));
      iconEl.style.filter = "grayscale(0.75) brightness(0.55)";
    }
    grid.appendChild(el);
  });
}

/* ============================== ANTRENMAN ============================== */
let trainingState = null; // { horseId, stat, running, t, speed, targetStart, targetWidth }
function renderTrainingScreen() {
  document.getElementById("energyLabelTraining").textContent = `${state.energy}/${MAX_ENERGY}`;

  const horseSel = document.getElementById("trainingHorseSelect");
  horseSel.innerHTML = "";
  state.stable.forEach(id => {
    const def = horseDef(id);
    const el = document.createElement("div");
    el.className = "mini-horse-select" + (trainingState && trainingState.horseId === id ? " active" : "");
    mountHorseIcon(el, id, 40);
    el.addEventListener("click", () => { trainingState = { horseId: id, stat: null }; renderTrainingScreen(); });
    horseSel.appendChild(el);
  });

  const statRow = document.getElementById("trainingStatRow");
  const startBtn = document.getElementById("trainingStartBtn");
  const gameArea = document.getElementById("trainingGameArea");
  if (!trainingState || !trainingState.horseId) {
    statRow.innerHTML = `<p class="panel-desc">Önce yukarıdan bir at seç.</p>`;
    startBtn.hidden = true; gameArea.hidden = true;
    return;
  }
  statRow.innerHTML = "";
  ["speed", "stamina", "accel"].forEach(stat => {
    const lv = horseStatLv(trainingState.horseId, stat);
    const xp = horseStatXp(trainingState.horseId, stat);
    const need = xpForStatLevel(lv);
    const btn = document.createElement("button");
    btn.className = "stat-select-btn" + (trainingState.stat === stat ? " active" : "");
    btn.innerHTML = `<div>${STAT_LABEL[stat]}</div><div class="stat-select-lv">Sv.${lv}${lv >= MAX_STAT_LV ? " MAKS" : ` · ${xp}/${need}`}</div>`;
    btn.addEventListener("click", () => { trainingState.stat = stat; renderTrainingScreen(); });
    statRow.appendChild(btn);
  });

  gameArea.hidden = true;
  startBtn.hidden = !trainingState.stat;
  startBtn.disabled = state.energy < 1 || horseStatLv(trainingState.horseId, trainingState.stat || "speed") >= MAX_STAT_LV;
  startBtn.textContent = state.energy < 1 ? "⚡ Yetersiz enerji" : "🏇 Antrenmana Başla (⚡1)";
}

function startTrainingMinigame() {
  if (!trainingState || !trainingState.stat) return;
  if (state.energy < 1) { toast("⚡ Yetersiz enerji"); return; }
  if (horseStatLv(trainingState.horseId, trainingState.stat) >= MAX_STAT_LV) return;
  state.energy -= 1;
  saveState();

  const targetWidth = 16 + Math.random() * 8;
  trainingState.targetStart = Math.random() * (100 - targetWidth);
  trainingState.targetWidth = targetWidth;
  trainingState.t0 = performance.now();
  trainingState.speed = 1.6 + Math.random() * 0.6;
  trainingState.running = true;

  const gameArea = document.getElementById("trainingGameArea");
  gameArea.hidden = false;
  document.getElementById("trainingStartBtn").hidden = true;
  const target = document.getElementById("trainingTarget");
  target.style.left = trainingState.targetStart + "%";
  target.style.width = trainingState.targetWidth + "%";

  function loop(ts) {
    if (!trainingState || !trainingState.running) return;
    const t = (ts - trainingState.t0) / 1000;
    const pos = 50 + 50 * Math.sin(t * trainingState.speed);
    document.getElementById("trainingMarker").style.left = pos + "%";
    trainingState.currentPos = pos;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

function stopTrainingMinigame() {
  if (!trainingState || !trainingState.running) return;
  trainingState.running = false;
  const pos = trainingState.currentPos || 0;
  const center = trainingState.targetStart + trainingState.targetWidth / 2;
  const dist = Math.abs(pos - center);
  let grade, xp;
  if (dist < trainingState.targetWidth * 0.18) { grade = "MÜKEMMEL!"; xp = 26; }
  else if (dist < trainingState.targetWidth * 0.5) { grade = "İyi!"; xp = 15; }
  else if (dist < trainingState.targetWidth * 1.3) { grade = "Fena değil"; xp = 8; }
  else { grade = "Iskaladın"; xp = 3; }

  gainStatXp(trainingState.horseId, trainingState.stat, xp);
  saveState();
  document.getElementById("trainingResultLabel").textContent = `${grade} +${xp} XP`;
  document.getElementById("trainingResultLabel").hidden = false;
  toast(`${grade} +${xp} XP`);
  setTimeout(() => {
    document.getElementById("trainingResultLabel").hidden = true;
    renderTrainingScreen();
  }, 900);
}

/* ============================== AVCILIK (SCOUT/GACHA) ============================== */
function renderScoutScreen() {
  document.getElementById("coinLabelScout").textContent = Math.floor(state.coins);
  document.getElementById("gemLabelScout").textContent = Math.floor(state.gems);
  document.getElementById("scoutPityLabel").textContent = `${state.pity.scout.sinceEpic}/10 (garantili nadir üstü)`;
  document.getElementById("championPityLabel").textContent = `${state.pity.champion.sinceEpic}/10 nadir üstü · ${state.pity.champion.sinceLegendary}/40 efsanevi`;
}
function scoutAndShow(banner, count) {
  const results = doScout(banner, count);
  if (!results) { toast(banner === "scout" ? "🪙 Yetersiz jeton" : "💎 Yetersiz elmas"); return; }
  renderScoutScreen();
  showScoutResultModal(results);
}
function showScoutResultModal(results) {
  const cards = results.map((r, i) => `
    <div class="scout-result-card rarity-${r.def.rarity}">
      <div class="scout-result-icon" data-idx="${i}"></div>
      <div class="scout-result-name">${r.def.name}</div>
      <div class="scout-result-rarity">${RARITY_LABEL[r.def.rarity]}</div>
      ${r.isDupe ? `<div class="scout-result-dupe">🪙 Tekrar → jeton+XP</div>` : `<div class="scout-result-new">✨ YENİ!</div>`}
    </div>
  `).join("");
  showModal(`
    <h3>🐎 Avcılık Sonuçları</h3>
    <div class="scout-result-grid">${cards}</div>
    <button class="btn btn-primary" id="scoutResultCloseBtn">Tamam</button>
  `);
  document.querySelectorAll(".scout-result-icon").forEach(el => {
    const r = results[Number(el.dataset.idx)];
    el.appendChild(horseIconCanvas(r.def, 40));
  });
  document.getElementById("scoutResultCloseBtn").addEventListener("click", closeModal);
}

/* ============================== YARIŞ TAKVİMİ ============================== */
function renderRacesScreen() {
  const list = document.getElementById("raceList");
  list.innerHTML = "";
  for (let i = 0; i < TOTAL_RACES; i++) {
    const unlocked = i <= state.raceIndex;
    const stars = state.raceStars[i] || 0;
    const isLeagueFinal = (i + 1) % RACES_PER_LEAGUE === 0;
    const el = document.createElement("div");
    el.className = "race-row" + (unlocked ? "" : " locked") + (isLeagueFinal ? " final" : "");
    el.innerHTML = `
      <div class="race-row-num">${isLeagueFinal ? "🏆" : i + 1}</div>
      <div class="race-row-main">
        <div class="race-row-name">${raceName(i)}</div>
        <div class="race-row-stars">${unlocked ? "★".repeat(stars) + "☆".repeat(3 - stars) : "🔒"}</div>
      </div>
      <div class="race-row-go">${unlocked ? "▶️" : ""}</div>
    `;
    if (unlocked) el.addEventListener("click", () => startRace(i));
    list.appendChild(el);
  }
}

/* ============================== MAĞAZA (IAP) ============================== */
const GEM_PACKS = [
  { id: "gem_small", gems: 80, price: "₺19,99", tag: "" },
  { id: "gem_med", gems: 500, price: "₺89,99", tag: "En Popüler" },
  { id: "gem_large", gems: 1200, price: "₺179,99", tag: "En İyi Değer" },
  { id: "gem_huge", gems: 2600, price: "₺349,99", tag: "" },
  { id: "gem_mega", gems: 6000, price: "₺699,99", tag: "" },
];
const STARTER_BUNDLE = { id: "starter_bundle", gems: 500, coins: 1500, price: "₺49,99" };

function renderShopScreen() {
  document.getElementById("gemLabelShop").textContent = Math.floor(state.gems);
  const grid = document.getElementById("gemPackGrid");
  grid.innerHTML = "";
  GEM_PACKS.forEach(pack => {
    const el = document.createElement("div");
    el.className = "pack-card";
    el.innerHTML = `
      ${pack.tag ? `<div class="pack-tag">${pack.tag}</div>` : ""}
      <div class="pack-icon">💎</div>
      <div class="pack-amount">${pack.gems.toLocaleString("tr-TR")}</div>
      <button class="pack-buy-btn" data-pack="${pack.id}">${pack.price}</button>
    `;
    el.querySelector(".pack-buy-btn").addEventListener("click", () => buyGemPack(pack.id));
    grid.appendChild(el);
  });
  const bundleEl = document.getElementById("starterBundleCard");
  if (!state.starterBundleBought) {
    bundleEl.hidden = false;
    bundleEl.querySelector(".pack-buy-btn").onclick = () => buyStarterBundle();
  } else {
    bundleEl.hidden = true;
  }
  document.getElementById("energyBoostCostLabel").textContent = energyRefillCost();
  document.getElementById("energyBoostBtn").disabled = state.gems < energyRefillCost();
}
function energyRefillCost() { return 60; }
function buyEnergyRefill() {
  const cost = energyRefillCost();
  if (state.gems < cost) { toast("💎 Yetersiz elmas"); return; }
  if (state.energy >= MAX_ENERGY) { toast("Enerjin zaten dolu!"); return; }
  state.gems -= cost;
  state.energy = MAX_ENERGY;
  saveState();
  renderShopScreen();
  toast("⚡ Enerji dolduruldu!");
}
function buyGemPack(packId) {
  const pack = GEM_PACKS.find(p => p.id === packId);
  showModal(`
    <h3>💎 ${pack.gems.toLocaleString("tr-TR")} Elmas</h3>
    <p class="panel-desc">Bu bir <b>demo mağaza</b> — gerçek bir ödeme alınmıyor, ${pack.price} tutarındaki bu paketi onaylarsan elmaslar doğrudan hesabına eklenir. Gerçek ödeme için bir ödeme sağlayıcısı entegrasyonu gerekir.</p>
    <button class="btn btn-primary" id="packConfirmBtn">${pack.price} — Onayla (Demo)</button>
    <button class="btn btn-secondary" id="packCancelBtn">Vazgeç</button>
  `);
  document.getElementById("packCancelBtn").addEventListener("click", closeModal);
  document.getElementById("packConfirmBtn").addEventListener("click", () => {
    state.gems += pack.gems;
    saveState(); closeModal(); renderShopScreen();
    toast(`💎 +${pack.gems} elmas eklendi (demo satın alma)`);
  });
}
function buyStarterBundle() {
  showModal(`
    <h3>🎁 Başlangıç Paketi</h3>
    <p class="panel-desc">💎 ${STARTER_BUNDLE.gems} elmas + 🪙 ${STARTER_BUNDLE.coins} jeton — tek seferlik özel fiyat. Demo mağaza: gerçek ödeme alınmaz.</p>
    <button class="btn btn-primary" id="bundleConfirmBtn">${STARTER_BUNDLE.price} — Onayla (Demo)</button>
    <button class="btn btn-secondary" id="bundleCancelBtn">Vazgeç</button>
  `);
  document.getElementById("bundleCancelBtn").addEventListener("click", closeModal);
  document.getElementById("bundleConfirmBtn").addEventListener("click", () => {
    state.gems += STARTER_BUNDLE.gems;
    state.coins += STARTER_BUNDLE.coins;
    state.starterBundleBought = true;
    saveState(); closeModal(); renderShopScreen();
    toast("🎁 Başlangıç paketi alındı!");
  });
}

/* ============================== BAŞLATMA ============================== */
function initApp() {
  loadState();
  switchScreen("home");

  document.getElementById("raceBtn").addEventListener("click", () => startRace(state.raceIndex));
  document.getElementById("openStableBtn").addEventListener("click", () => switchScreen("stable"));
  document.getElementById("openTrainingBtn").addEventListener("click", () => switchScreen("training"));
  document.getElementById("openScoutBtn").addEventListener("click", () => switchScreen("scout"));
  document.getElementById("openRacesBtn").addEventListener("click", () => switchScreen("races"));
  document.getElementById("openShopBtn").addEventListener("click", () => switchScreen("shop"));
  document.getElementById("openSettingsBtn").addEventListener("click", () => switchScreen("settings"));
  document.querySelectorAll(".back-btn").forEach(btn => btn.addEventListener("click", () => switchScreen(btn.dataset.back)));

  document.getElementById("trainingStartBtn").addEventListener("click", startTrainingMinigame);
  document.getElementById("trainingStopBtn").addEventListener("click", stopTrainingMinigame);

  document.getElementById("scoutStd1Btn").addEventListener("click", () => scoutAndShow("scout", 1));
  document.getElementById("scoutStd10Btn").addEventListener("click", () => scoutAndShow("scout", 10));
  document.getElementById("scoutPrem1Btn").addEventListener("click", () => scoutAndShow("champion", 1));
  document.getElementById("scoutPrem10Btn").addEventListener("click", () => scoutAndShow("champion", 10));

  document.getElementById("energyBoostBtn").addEventListener("click", buyEnergyRefill);

  document.getElementById("soundToggle").checked = state.settings.sound;
  document.getElementById("shakeToggle").checked = state.settings.shake;
  document.getElementById("soundToggle").addEventListener("change", e => { state.settings.sound = e.target.checked; saveState(); });
  document.getElementById("shakeToggle").addEventListener("change", e => { state.settings.shake = e.target.checked; saveState(); });

  document.getElementById("exportBtn").addEventListener("click", () => {
    const data = JSON.stringify(state);
    navigator.clipboard && navigator.clipboard.writeText(data).then(() => toast("Kayıt panoya kopyalandı!"), () => showModal(`<h3>Kaydın</h3><textarea readonly style="width:100%;height:160px;">${data}</textarea>`));
  });
  document.getElementById("importBtn").addEventListener("click", () => {
    showModal(`<h3>Kaydı İçe Aktar</h3><textarea id="importArea" style="width:100%;height:160px;" placeholder="Kayıt JSON'unu buraya yapıştır"></textarea><button class="btn btn-primary" id="importConfirmBtn">İçe Aktar</button>`);
    document.getElementById("importConfirmBtn").addEventListener("click", () => {
      try {
        localStorage.setItem(SAVE_KEY, document.getElementById("importArea").value);
        loadState(); closeModal(); switchScreen("home");
        toast("Kayıt içe aktarıldı!");
      } catch (e) { toast("Geçersiz kayıt verisi."); }
    });
  });
  document.getElementById("resetBtn").addEventListener("click", () => {
    showModal(`<h3>Emin misin?</h3><p class="panel-desc">Tüm ilerleme kalıcı olarak silinecek.</p>
      <button class="btn btn-danger" id="resetConfirm1">Evet, Sıfırla</button>
      <button class="btn btn-secondary" id="resetCancel">Vazgeç</button>`);
    document.getElementById("resetCancel").addEventListener("click", closeModal);
    document.getElementById("resetConfirm1").addEventListener("click", () => {
      showModal(`<h3>Son kez soruyoruz</h3><p class="panel-desc">Gerçekten TÜM ilerlemeni silmek istiyor musun?</p>
        <button class="btn btn-danger" id="resetConfirm2">Evet, eminim</button>
        <button class="btn btn-secondary" id="resetCancel2">Vazgeç</button>`);
      document.getElementById("resetCancel2").addEventListener("click", closeModal);
      document.getElementById("resetConfirm2").addEventListener("click", () => {
        localStorage.removeItem(SAVE_KEY);
        state = freshState();
        closeModal(); switchScreen("home");
        toast("Oyun sıfırlandı.");
      });
    });
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}

window.addEventListener("DOMContentLoaded", () => {
  const splashIconEl = document.getElementById("splashHorseIcon");
  if (splashIconEl) {
    const c = document.createElement("canvas");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = 100 * dpr; c.height = 100 * dpr; c.style.width = "100px"; c.style.height = "100px";
    const cx = c.getContext("2d"); cx.scale(dpr, dpr);
    drawHorse(cx, 50, 58, 42, { coatColor: "#ffd24d", maneColor: "#7a5a00", phase: 0.6, rarity: "legendary", jockeyColor: "#ff6b3d" });
    splashIconEl.appendChild(c);
  }

  const splash = document.getElementById("splash");
  const appEl = document.getElementById("app");
  const barFill = document.getElementById("splashBarFill");
  let p = 0;
  const iv = setInterval(() => {
    p += 8 + Math.random() * 14;
    barFill.style.width = Math.min(100, p) + "%";
    if (p >= 100) {
      clearInterval(iv);
      setTimeout(() => {
        splash.classList.add("fade-out");
        appEl.classList.remove("hidden");
        setTimeout(() => splash.remove(), 400);
      }, 150);
    }
  }, 90);
  initApp();
});
