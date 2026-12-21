/* Scenes of the Sommelier Arena intro film (canvas-video-skill, ../engine/engine.js).
 *
 * Each scene is fn(t, d, cues): t = local time in seconds, d = scene duration,
 * cues = the spoken sentences from timing.js. Animations hook onto at(cues, i),
 * so they follow the voice. Rule: a pure function of t (no Math.random, no Date.now).
 * Every figure comes from the code: 10 players (MAX_PLAYERS), 100 points,
 * 4 options per question, 5 categories, timer 15 to 120 s (default 60).
 */
"use strict";

const WINE = { red: "#8e2430", redHi: "#c93f3f", white: "#e8d48b", rose: "#ee8f8f" };

const STR = {
  en: {
    k1: "SOMMELIER ARENA", h1: "Three glasses. No labels.",
    q1: "Region?", q2: "Grape?", q3: "Year?",
    k2: "THE HOST", h2: "Build the tasting",
    wine: "Wine 1", cats: ["Colour", "Region", "Grape variety", "Vintage", "Wine name"],
    qRegion: "From which region does this wine come?", right: "right answer", decoy: "decoy",
    k3: "JOINING", h3: "One code. No account.", codeLabel: "Session code", url: "sommelier-arena.ducatillon.net/play",
    players: "up to 10 players",
    k4: "ANSWERING", h4: "Same four options, one timer",
    you: "Participant", hostView: "Host", answered: "answered", timer: "timer 15–120 s",
    k5: "REVEAL", h5: "100 points for the right answer",
    board: "Leaderboard", zero: "wrong or no answer: 0",
    k6: "UNDER THE HOOD", h6: "Real time, on Cloudflare",
    browser: "Browser", astro: "Astro + React", hostB: "Host", playersB: "Players",
    ws: "WebSocket", ps: "PartyServer", doLabel: "Durable Object", cf: "Cloudflare Workers",
    state: "game state · timer · scores",
    tag: "A real-time blind wine tasting quiz.", oss: "Open source · MIT", free: "Free to play",
    btnHost: "I'm the Host", btnJoin: "Join as Participant", site: "sommelier-arena.ducatillon.net",
  },
};

const OPTIONS = ["Bordeaux", "Burgundy", "Rhône", "Loire"];
const PLAYERS = ["TANNIC-BARREL", "SILKY-CORK", "BOLD-MAGNUM", "CRISP-VINE"];

/* ------------------------------ local helpers ----------------------------- */

/* A wine glass centred on x, rim at y, scale s, filled to fill (0..1). */
function glass(x, y, s, fill, color, o = {}) {
  const a = o.alpha ?? 1;
  if (a <= 0) return;
  const w = 62 * s, h = 92 * s, stem = 70 * s, base = 46 * s;
  ctx.save();
  ctx.globalAlpha *= a;
  const bowl = () => {
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.bezierCurveTo(x - w * 1.05, y + h * 0.75, x - w * 0.45, y + h, x, y + h);
    ctx.bezierCurveTo(x + w * 0.45, y + h, x + w * 1.05, y + h * 0.75, x + w, y);
  };
  if (fill > 0) {
    ctx.save();
    bowl(); ctx.closePath(); ctx.clip();
    const level = y + h - h * 0.62 * fill;
    const wave = Math.sin((o.t ?? 0) * 2.2 + x) * 2 * s;
    ctx.beginPath();
    ctx.moveTo(x - w * 1.2, level + wave);
    ctx.quadraticCurveTo(x, level - wave, x + w * 1.2, level + wave);
    ctx.lineTo(x + w * 1.2, y + h + 4); ctx.lineTo(x - w * 1.2, y + h + 4); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  }
  bowl();
  ctx.strokeStyle = "rgba(255,240,240,0.85)"; ctx.lineWidth = 2.5 * Math.max(s, 0.6); ctx.lineCap = "round"; ctx.stroke();
  line([[x, y + h], [x, y + h + stem]], "rgba(255,240,240,0.85)", 2.5 * Math.max(s, 0.6));
  line([[x - base, y + h + stem], [x + base, y + h + stem]], "rgba(255,240,240,0.85)", 3 * Math.max(s, 0.6));
  // glint
  line([[x - w * 0.62, y + h * 0.18], [x - w * 0.55, y + h * 0.5]], "rgba(255,255,255,0.35)", 3 * s);
  ctx.restore();
}

/* An answer option card. state: "idle" | "picked" | "right" | "wrong". */
function option(label, x, y, w, h, state, o = {}) {
  const a = o.alpha ?? 1;
  const fills = { idle: C.panel, picked: C.deep, right: "#14361f", wrong: C.panel };
  const strokes = { idle: C.line, picked: C.accent, right: C.good, wrong: C.line };
  panel(x, y, w, h, { r: 12, fill: fills[state], stroke: strokes[state], lw: state === "idle" || state === "wrong" ? 1 : 2.5, alpha: a });
  text(label, x + 22, y + h / 2 + 7, { size: o.size ?? 20, weight: 600, color: state === "wrong" ? C.faint : C.ink, alpha: a });
}

/* A phone outline with content drawn by fn inside (x, y = top-left). */
function phone(x, y, w, h, o, fn) {
  const a = o.alpha ?? 1;
  if (a <= 0) return;
  panel(x, y, w, h, { r: 26, fill: "#1a0c0e", stroke: C.soft, lw: 2, alpha: a, shadow: true });
  panel(x + w / 2 - 22, y + 12, 44, 6, { r: 3, fill: C.line, stroke: false, alpha: a });
  if (fn) { ctx.save(); ctx.globalAlpha *= a; fn(); ctx.restore(); }
}

/* ---------------------------------- scenes -------------------------------- */

function sHook(t, d, cues) {
  kicker(S.k1, seg(t, 0.1, 0.6));
  headline(S.h1, seg(t, 0.3, 1.0), 150, 52);
  const xs = [400, 640, 880], cols = [WINE.red, WINE.white, WINE.rose];
  xs.forEach((x, i) => {
    const k = outCubic(seg(t, 0.5 + i * 0.25, 1.3 + i * 0.25));
    glass(x, 290 + (1 - k) * 30, 1.25, k, cols[i], { alpha: k, t });
  });
  const a1 = at(cues, 1, 2.9);
  [S.q1, S.q2, S.q3].forEach((q, i) => {
    const k = outBack(seg(t, a1 + i * 0.6, a1 + 0.4 + i * 0.6));
    if (k > 0) pill(q, xs[i], 252 - k * 12, { align: "center", size: 20, font: INTER, alpha: clamp(k), color: C.ink, stroke: C.accent });
  });
}

function sHost(t, d, cues) {
  kicker(S.k2, seg(t, 0.1, 0.6));
  headline(S.h2, seg(t, 0.25, 0.9));
  // the session form
  const fx = 80, fy = 190, fw = 500;
  panel(fx, fy, fw, 400, { fill: C.panel, alpha: seg(t, 0.3, 0.8), shadow: true });
  text(S.wine, fx + 28, fy + 46, { size: 24, weight: 700, font: SORA, alpha: seg(t, 0.4, 0.9) });
  glass(fx + fw - 50, fy + 18, 0.42, 0.8, WINE.red, { alpha: seg(t, 0.4, 0.9), t });
  const a1 = at(cues, 1, 2.3);
  S.cats.forEach((c, i) => {
    const k = seg(t, a1 + i * 0.55, a1 + 0.4 + i * 0.55);
    const y = fy + 82 + i * 60;
    panel(fx + 24, y, fw - 48, 46, { r: 10, fill: C.panel2, stroke: i === 1 && t > at(cues, 2, 7.1) ? C.accent : C.line, alpha: k });
    text(`${i + 1}`, fx + 46, y + 30, { size: 16, font: MONO, color: C.accent, alpha: k });
    text(c, fx + 76, y + 30, { size: 19, weight: 600, alpha: k });
    check(fx + fw - 60, y + 23, 16, C.good, seg(t, a1 + 0.3 + i * 0.55, a1 + 0.7 + i * 0.55), k);
  });
  // one question: 1 right answer + 3 decoys
  const a2 = at(cues, 2, 7.1);
  const qx = 660, qy = 190, qk = seg(t, a2 - 0.2, a2 + 0.4);
  panel(qx, qy, 540, 400, { fill: C.panel, alpha: qk, shadow: true });
  para(S.qRegion, qx + 28, qy + 50, 480, { size: 21, weight: 600, alpha: qk });
  OPTIONS.forEach((op, i) => {
    const k = seg(t, a2 + 0.1 + i * 0.25, a2 + 0.5 + i * 0.25);
    const y = qy + 110 + i * 68;
    option(op, qx + 28, y, 484, 54, i === 0 ? "right" : "idle", { alpha: k });
    const tag = i === 0 ? S.right : S.decoy;
    pill(tag, qx + 492, y + 27, { align: "right", size: 13, alpha: k, color: i === 0 ? C.good : C.faint, stroke: i === 0 ? C.good : C.line, fill: C.bg });
  });
}

function sJoin(t, d, cues) {
  kicker(S.k3, seg(t, 0.1, 0.6));
  headline(S.h3, seg(t, 0.25, 0.9));
  // the code
  const k0 = seg(t, 0.4, 1.0);
  text(S.codeLabel.toUpperCase(), 80, 238, { size: 14, font: MONO, color: C.faint, spacing: "2px", alpha: k0 });
  "4821".split("").forEach((ch, i) => {
    const k = outBack(seg(t, 0.6 + i * 0.3, 1.0 + i * 0.3));
    const x = 80 + i * 112;
    panel(x, 258, 96, 120, { r: 16, fill: C.panel2, stroke: C.accent, lw: 2, alpha: clamp(k) });
    text(ch, x + 48, 342 - (1 - clamp(k)) * 20, { size: 72, weight: 800, font: SORA, align: "center", alpha: clamp(k) });
  });
  text(S.url, 80, 420, { size: 18, font: MONO, color: C.soft, alpha: seg(t, 1.8, 2.4) });
  const a1 = at(cues, 1, 3.8);
  const noAcc = seg(t, a1, a1 + 0.4);
  cross(96, 470, 10, C.bad, noAcc);
  text("No account", 118, 477, { size: 20, weight: 600, color: C.soft, alpha: noAcc });
  // phones arriving, each with its pseudonym
  const a2 = at(cues, 2, 5.1);
  PLAYERS.forEach((p, i) => {
    const k = outCubic(seg(t, 1.2 + i * 0.5, 2.0 + i * 0.5));
    const x = 600 + i * 150, y = 210 + (i % 2) * 40 + (1 - k) * 260;
    phone(x, y, 130, 250, { alpha: k }, () => {
      text("4821", x + 65, y + 70, { size: 28, weight: 800, font: SORA, align: "center", color: C.soft });
      check(x + 65, y + 120, 22, C.good, seg(t, 1.8 + i * 0.5, 2.3 + i * 0.5));
      const kp = seg(t, a2 + i * 0.3, a2 + 0.4 + i * 0.3);
      text(p, x + 65, y + 188, { size: 13, weight: 700, font: MONO, align: "center", color: C.accent, alpha: kp });
    });
  });
  const kc = seg(t, a2 + 1.6, a2 + 2.1);
  pill(S.players, 898, 560, { align: "center", size: 18, font: INTER, alpha: kc, color: C.ink });
}

function sQuestion(t, d, cues) {
  kicker(S.k4, seg(t, 0.1, 0.6));
  headline(S.h4, seg(t, 0.25, 0.9));
  const a1 = at(cues, 1, 3.8), a2 = at(cues, 2, 6.5);
  // participant phone
  const px = 120, py = 180, k0 = seg(t, 0.3, 0.8);
  text(S.you.toUpperCase(), px, py - 10, { size: 13, font: MONO, color: C.faint, spacing: "2px", alpha: k0 });
  phone(px, py, 330, 440, { alpha: k0 }, () => {
    para(S.qRegion, px + 26, py + 64, 280, { size: 18, weight: 600 });
    // which option is picked: Burgundy first, then Bordeaux after sentence 2
    const pick = t < 1.9 ? -1 : t < a1 + 0.8 ? 1 : 0;
    OPTIONS.forEach((op, i) => {
      const k = seg(t, 0.5 + i * 0.15, 0.9 + i * 0.15);
      option(op, px + 22, py + 128 + i * 66, 286, 54, pick === i ? "picked" : "idle", { alpha: k, size: 19 });
    });
    // timer ring, counting down from 60
    const cx = px + 165, cy = py + 404, left = Math.max(0, 60 - Math.floor(t * 2.5));
    ctx.save(); ctx.beginPath(); ctx.arc(cx - 110, cy - 4, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left / 60);
    ctx.strokeStyle = C.accent; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
    text(`0:${String(left).padStart(2, "0")}`, cx - 86, cy + 2, { size: 16, weight: 600, font: MONO, color: C.soft });
  });
  text(S.timer, px + 165, 650, { size: 14, font: MONO, color: C.faint, align: "center", alpha: seg(t, 1.0, 1.5) });
  // host view: who has answered, never what
  const hx = 560, hy = 190, hk = seg(t, a2 - 0.3, a2 + 0.3);
  text(S.hostView.toUpperCase(), hx, hy - 20, { size: 13, font: MONO, color: C.faint, spacing: "2px", alpha: hk });
  panel(hx, hy, 640, 390, { fill: C.panel, alpha: hk, shadow: true });
  const done = PLAYERS.map((_, i) => t > a2 + 0.3 + i * 0.4 && i < 3);
  const n = done.filter(Boolean).length;
  text(`${n} / ${PLAYERS.length} ${S.answered}`, hx + 30, hy + 52, { size: 24, weight: 700, font: SORA, alpha: hk });
  PLAYERS.forEach((p, i) => {
    const y = hy + 90 + i * 70;
    panel(hx + 30, y, 580, 54, { r: 10, fill: C.panel2, stroke: C.line, alpha: hk });
    text(p, hx + 54, y + 34, { size: 18, weight: 600, font: MONO, alpha: hk });
    if (done[i]) check(hx + 570, y + 27, 18, C.good, seg(t, a2 + 0.3 + i * 0.4, a2 + 0.7 + i * 0.4), hk);
    else dot(hx + 570, y + 27, 5, C.faint, hk * (0.4 + 0.4 * Math.sin(t * 5)));
  });
}

function sReveal(t, d, cues) {
  kicker(S.k5, seg(t, 0.1, 0.6));
  headline(S.h5, seg(t, 0.25, 0.9));
  const r = seg(t, 0.5, 0.9), a1 = at(cues, 1, 1.6), a2 = at(cues, 2, 5.1);
  OPTIONS.forEach((op, i) => {
    const y = 200 + i * 80;
    option(op, 80, y, 460, 62, r < 0.5 ? (i === 0 ? "picked" : "idle") : i === 0 ? "right" : "wrong");
    if (i === 0) check(500, y + 31, 20, C.good, r);
    else cross(500, y + 31, 9, C.bad, seg(t, 0.7 + i * 0.1, 1.0 + i * 0.1), 0.7);
  });
  const kp = outBack(seg(t, a1 + 0.2, a1 + 0.7));
  if (kp > 0) text("+100", 310, 590 - kp * 10, { size: 56, weight: 800, font: SORA, align: "center", color: C.good, alpha: clamp(kp) });
  text(S.zero, 310, 628, { size: 16, font: MONO, align: "center", color: C.faint, alpha: seg(t, a1 + 1.2, a1 + 1.6) });
  // leaderboard reorders
  const bx = 640, by = 190, bk = seg(t, a2 - 0.4, a2 + 0.2);
  panel(bx, by, 560, 400, { fill: C.panel, alpha: bk, shadow: true });
  text(S.board, bx + 30, by + 50, { size: 24, weight: 700, font: SORA, alpha: bk });
  const before = [200, 200, 100, 0], after = [200, 300, 100, 0];   // only SILKY-CORK was right
  const rankBefore = [0, 1, 2, 3], rankAfter = [1, 0, 2, 3];
  const m = inOut(seg(t, a2 + 0.6, a2 + 1.6));
  PLAYERS.forEach((p, i) => {
    const y = by + 86 + lerp(rankBefore[i], rankAfter[i], m) * 72;
    const up = i === 1;
    panel(bx + 30, y, 500, 58, { r: 10, fill: up && m > 0 ? C.deep : C.panel2, stroke: up && m > 0 ? C.accent : C.line, alpha: bk });
    const rank = Math.round(lerp(rankBefore[i], rankAfter[i], m)) + 1;
    text(`${rank}`, bx + 54, y + 37, { size: 18, weight: 700, font: MONO, color: C.accent, alpha: bk });
    text(p, bx + 88, y + 37, { size: 18, weight: 600, font: MONO, alpha: bk });
    const sc = Math.round(lerp(before[i], after[i], m));
    text(`${sc}`, bx + 506, y + 37, { size: 20, weight: 700, font: SORA, align: "right", alpha: bk });
  });
}

function sStack(t, d, cues) {
  kicker(S.k6, seg(t, 0.1, 0.6));
  headline(S.h6, seg(t, 0.25, 0.9));
  const a1 = at(cues, 1, 3.6);
  // browsers
  const kb = seg(t, 0.5, 1.1);
  [[S.hostB, 220], [S.playersB, 430]].forEach(([label, y], i) => {
    const k = seg(t, 0.5 + i * 0.3, 1.1 + i * 0.3);
    panel(80, y, 340, 150, { fill: C.panel, alpha: k, shadow: true });
    text(S.browser.toUpperCase(), 104, y + 34, { size: 13, font: MONO, color: C.faint, spacing: "2px", alpha: k });
    text(label, 104, y + 76, { size: 26, weight: 700, font: SORA, alpha: k });
    pill(S.astro, 104, y + 114, { size: 15, alpha: k });
  });
  // Cloudflare edge
  const kc = seg(t, a1 - 0.2, a1 + 0.5);
  panel(700, 190, 500, 420, { fill: "rgba(246,130,31,0.06)", stroke: "#f6821f", lw: 1.5, alpha: kc });
  text(S.cf, 724, 226, { size: 15, weight: 600, font: MONO, color: "#f6a35a", alpha: kc });
  const kd = seg(t, a1 + 0.6, a1 + 1.2);
  panel(740, 270, 420, 240, { fill: C.panel2, stroke: C.accent, lw: 2, alpha: kd, shadow: true });
  text(S.ps, 950, 340, { size: 32, weight: 800, font: SORA, align: "center", alpha: kd });
  text(S.doLabel, 950, 384, { size: 20, weight: 600, align: "center", color: C.soft, alpha: kd });
  text(S.state, 950, 460, { size: 16, font: MONO, align: "center", color: C.faint, alpha: seg(t, a1 + 1.6, a1 + 2.2) });
  // WebSockets
  const kw = seg(t, a1 + 1.2, a1 + 1.8);
  if (kw > 0) {
    line([[420, 295], [740, 350]], C.line, 2, kw);
    line([[420, 505], [740, 430]], C.line, 2, kw);
    packets(420, 295, 740, 350, t, { n: 3, period: 1.3, alpha: kw });
    packets(740, 350, 420, 295, t + 0.4, { n: 2, period: 1.3, alpha: kw, color: C.accent2 });
    packets(420, 505, 740, 430, t + 0.2, { n: 3, period: 1.3, alpha: kw });
    packets(740, 430, 420, 505, t + 0.6, { n: 2, period: 1.3, alpha: kw, color: C.accent2 });
    pill(S.ws, 580, 400, { align: "center", size: 14, alpha: kw });
  }
}

function sClose(t, d, cues) {
  glass(640, 120, 1.0, outCubic(seg(t, 0.2, 1.4)), WINE.red, { alpha: seg(t, 0.0, 0.5), t });
  const k1 = seg(t, 0.4, 1.0);
  text("Sommelier Arena", 640, 380 + (1 - outCubic(k1)) * 16, { size: 64, weight: 800, font: SORA, align: "center", alpha: k1, spacing: "-1px" });
  text(S.tag, 640, 424, { size: 22, color: C.soft, align: "center", alpha: seg(t, 0.8, 1.3) });
  const a0 = at(cues, 0, 0.5);
  pill(S.oss, 560, 474, { align: "center", size: 15, alpha: seg(t, a0 + 1.4, a0 + 1.9) });
  pill(S.free, 730, 474, { align: "center", size: 15, alpha: seg(t, a0 + 2.0, a0 + 2.5) });
  const a1 = at(cues, 1, 3.6), kb = seg(t, a1, a1 + 0.5);
  panel(400, 516, 230, 56, { r: 12, fill: WINE.redHi, stroke: false, alpha: kb });
  text(S.btnHost, 515, 551, { size: 19, weight: 600, align: "center", color: "#fff", alpha: kb });
  panel(650, 516, 230, 56, { r: 12, fill: "transparent", stroke: C.accent, lw: 1.5, alpha: kb });
  text(S.btnJoin, 765, 551, { size: 19, weight: 600, align: "center", color: C.accent, alpha: kb });
  text(S.site, 640, 625, { size: 18, font: MONO, color: C.soft, align: "center", alpha: seg(t, a1 + 0.6, a1 + 1.1) });
}

VIDEO.create({
  title: { en: "Sommelier Arena in one minute" },
  kicker: { en: "Sommelier Arena" },
  langs: ["en"],
  theme: {
    bg: "#12080a", bg2: "#22100f", panel: "#2a1517", panel2: "#351c1f", line: "#55303a",
    ink: "#fbefef", soft: "#e3c4c4", faint: "#a3807f",
    accent: "#ee8f8f", accent2: "#f4cfcf", good: "#4ade80", warn: "#fbbf24", bad: "#f87171",
    deep: "#3d1519", term: "#0d0607", termInk: "#fbefef",
  },
  strings: STR,
  poster: "reveal",
  scenes: { hook: sHook, host: sHost, join: sJoin, question: sQuestion, reveal: sReveal, stack: sStack, close: sClose },
});
