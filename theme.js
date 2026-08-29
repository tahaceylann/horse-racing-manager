/* ==========================================================================
   Şampiyon Ahır — Görsel tema: tek bir "at" çizim fonksiyonundan üretilen,
   tutarlı bir düz-vektör (flat design) sanat yönü. Kadro kartlarında,
   avcılık sonuçlarında ve canlı yarış sahnesinde HEP aynı çizim kullanılır
   — farklı yerlerde farklı ikon/emoji karışıklığı olmasın diye.
   app.js ve race.js ile aynı global kapsamı paylaşır.
   ========================================================================== */
"use strict";

const RARITY_AURA_HEX = { epic: "#c77bff", legendary: "#ffd24d" };

/**
 * Düz vektör bir at silueti çizer (yandan görünüş, sağa bakar).
 * cx,cy merkez; scale yaklaşık gövde yarı-genişliği.
 * opts: { coatColor, maneColor, phase (koşu evresi, 0=durur), facing(1/-1),
 *         jockeyColor, rarity, flashAlpha }
 */
function drawHorse(ctx, cx, cy, scale, opts) {
  const coat = opts.coatColor || "#a0673d";
  const mane = opts.maneColor || "#2b2320";
  const phase = opts.phase || 0;
  const facing = opts.facing || 1;
  const rarity = opts.rarity || "common";

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale * facing, scale);

  const aura = RARITY_AURA_HEX[rarity];
  if (aura) {
    ctx.save();
    ctx.globalAlpha = 0.22 + Math.sin(phase * 0.6) * 0.08;
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.ellipse(0, 0.05, 0.95, 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const legGait = (offset) => Math.sin(phase + offset) * 0.55;
  drawLeg(ctx, -0.3, 0.08, legGait(Math.PI * 0.5), coat);
  drawLeg(ctx, -0.18, 0.08, legGait(Math.PI * 1.5), coat);
  drawLeg(ctx, 0.26, 0.08, legGait(0), coat);
  drawLeg(ctx, 0.38, 0.08, legGait(Math.PI), coat);

  // gövde
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.ellipse(0, -0.06, 0.5, 0.27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.15; ctx.fillStyle = "#000000";
  ctx.beginPath(); ctx.ellipse(0, 0.06, 0.46, 0.14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // boyun
  ctx.save();
  ctx.translate(0.4, -0.2); ctx.rotate(-0.4);
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.ellipse(0, 0, 0.22, 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // yele (boyun üstü)
  ctx.save();
  ctx.fillStyle = mane;
  ctx.beginPath();
  ctx.moveTo(0.16, -0.34); ctx.quadraticCurveTo(0.32, -0.42, 0.5, -0.34);
  ctx.quadraticCurveTo(0.36, -0.3, 0.2, -0.24);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // baş
  ctx.save();
  ctx.translate(0.6, -0.34);
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.ellipse(0, 0, 0.16, 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0.14, 0.03, 0.08, 0.06, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = mane;
  ctx.beginPath(); ctx.moveTo(-0.06, -0.08); ctx.lineTo(-0.02, -0.22); ctx.lineTo(0.05, -0.08); ctx.closePath(); ctx.fill();
  ctx.restore();

  // kuyruk
  ctx.save();
  ctx.translate(-0.48, -0.1); ctx.rotate(0.35 + Math.sin(phase * 0.7) * 0.18);
  ctx.fillStyle = mane;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.quadraticCurveTo(-0.26, 0.06, -0.32, 0.38);
  ctx.quadraticCurveTo(-0.14, 0.16, 0, 0.06);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // jokey (opsiyonel — sırtta küçük bir binici siluet)
  if (opts.jockeyColor) {
    ctx.save();
    ctx.translate(0.02, -0.44);
    ctx.fillStyle = opts.jockeyColor;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.09, 0.13, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.05, -0.17, 0.065, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f0d2ad";
    ctx.beginPath(); ctx.arc(0.05, -0.17, 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  if (opts.flashAlpha && opts.flashAlpha > 0) {
    ctx.globalAlpha = opts.flashAlpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(0, -0.05, 0.55, 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function drawLeg(ctx, x, y, gait, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(gait);
  ctx.fillStyle = color;
  ctx.fillRect(-0.035, 0, 0.07, 0.42);
  ctx.restore();
}

/* ============================== DOM KART İKONLARI ============================== */
function horseIconCanvas(def, size) {
  size = size || 44;
  const c = document.createElement("canvas");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = size * dpr; c.height = size * dpr;
  c.style.width = size + "px"; c.style.height = size + "px";
  c.className = "horse-icon";
  const cx = c.getContext("2d");
  cx.scale(dpr, dpr);
  drawHorse(cx, size / 2, size / 2 + size * 0.08, size * 0.4, {
    coatColor: def.coat, maneColor: def.mane, phase: 0.6, rarity: def.rarity,
  });
  return c;
}
function mountHorseIcon(container, horseId, size) {
  const def = horseDef(horseId);
  if (def) container.appendChild(horseIconCanvas(def, size));
}
