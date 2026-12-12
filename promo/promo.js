/* Map Studio — promo timeline.
   Deterministic: window.seek(t) sets every style from t. No CSS transitions, no rAF. */

const $ = (s) => document.querySelector(s);
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const eo = (p) => 1 - Math.pow(1 - p, 3);
const eio = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const eob = (p) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);

const T = { s1: 0, s2: 4.8, s3: 9.6, s4: 16.8, s5: 21.6, s6: 24.0, s7: 31.2, end: 38.4, flip: 26.4 };
const INTRO = 3.6;

const el = {
  stage: $('#stage'),
  artwrap: $('#artwrap'),
  art: $('#art'),
  dimtop: $('#dimtop'),
  s1fig: $('#s1fig'),
  s1text: $('#s1text'),
  s1bar: $('#s1bar'),
  s1eyebrow: $('#s1eyebrow'),
  s1l1: $('#s1l1'),
  s1l2: $('#s1l2'),
  s1note: $('#s1note'),
  s2text: $('#s2text'),
  s2eyebrow: $('#s2eyebrow'),
  s2h: $('#s2h'),
  s2p: $('#s2p'),
  s2tag: $('#s2tag'),
  appcard: $('#appcard'),
  appshot: $('#appshot'),
  cursor: $('#cursor'),
  ripple: $('#ripple'),
  s4text: $('#s4text'),
  shulker: $('#shulker'),
  badge: $('#badge'),
  receipt: $('#receipt'),
  s5: $('#s5'),
  game: $('#game'),
  s5head: $('#s5head'),
  s5tag: $('#s5tag'),
  s5time: $('#s5time'),
  s6: $('#s6'),
  p1: $('#p1'),
  p2: $('#p2'),
  p1rows: [...document.querySelectorAll('#p1 .row')],
  p2rows: [...document.querySelectorAll('#p2 .row')],
  grid64: $('#grid64'),
  gridlabel: $('#gridlabel'),
  s7: $('#s7'),
  markA: document.querySelector('#s7 .mark .a'),
  markB: document.querySelector('#s7 .mark .b'),
  word: document.querySelector('#s7 .word'),
  tag: document.querySelector('#s7 .tag'),
  cta: document.querySelector('#s7 .cta'),
  foot: document.querySelector('#s7 .foot'),
  feats: document.querySelector('#s7 .feats'),
  s0: $('#s0'),
  s0mark: document.querySelector('#s0 .s0mark'),
  s0a: document.querySelector('#s0 .s0mark .a'),
  s0b: document.querySelector('#s0 .s0mark .b'),
  s0label: document.querySelector('#s0 .s0label'),
  s0word: document.querySelector('#s0 .s0word'),
  s0sub: document.querySelector('#s0 .s0sub'),
  s0by: document.querySelector('#s0 .s0by'),
  webcard: $('#webcard'),
  webshot: document.querySelector('#webcard .shot img'),
};

/* ---------- art canvas ---------- */
const S = 1200;
const artCtx = el.art.getContext('2d');
let demoImg = null;
let quantImg = null;

function drawArt(pix, split) {
  const ctx = artCtx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  if (!demoImg) return;
  const srcW = demoImg.naturalWidth, srcH = demoImg.naturalHeight;
  const side = Math.min(srcW, srcH);
  const sx = (srcW - side) / 2, sy = (srcH - side) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(demoImg, sx, sy, side, side, 0, 0, S, S);

  if (pix > 0.001 && quantImg) {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = pix;
    ctx.drawImage(quantImg, 0, 0, S, S);
    ctx.globalAlpha = 1;
  }

  if (split > 0.001) {
    const lw = 9;
    ctx.globalAlpha = split;
    ctx.fillStyle = 'rgba(255,255,255,.38)';
    ctx.fillRect(S / 2 - lw * 1.25, 0, lw * 2.5, S);
    ctx.fillRect(0, S / 2 - lw * 1.25, S, lw * 2.5);
    ctx.fillStyle = '#b23a23';
    ctx.fillRect(S / 2 - lw / 2, 0, lw, S);
    ctx.fillRect(0, S / 2 - lw / 2, S, lw);
    ctx.globalAlpha = split * 0.85;
    ctx.fillRect(0, 0, S, lw); ctx.fillRect(0, S - lw, S, lw);
    ctx.fillRect(0, 0, lw, S); ctx.fillRect(S - lw, 0, lw, S);
    ctx.globalAlpha = 1;
  }
}

/* ---------- helpers ---------- */
function rise(node, t, start, dur, dist = 26) {
  const p = eo(seg(t, start, start + dur));
  node.style.opacity = p;
  node.style.transform = `translateY(${(dist * (1 - p)).toFixed(2)}px)`;
  return p;
}
function vis(node, on) {
  node.style.visibility = on ? 'visible' : 'hidden';
}

/* ---------- scene 1 + 2 ---------- */
function scene12(t) {
  const artOn = t < T.s3;
  vis(el.artwrap, artOn);
  vis(el.s1text, t < T.s2);
  vis(el.dimtop, t < T.s2);
  vis(el.s1fig, t < T.s2);
  vis(el.s2text, t >= T.s2 && t < T.s3);

  let x, y, sc, op;
  if (t < T.s2) {
    const p = eo(seg(t, 0, 1.1));
    x = 1120 + 70 * (1 - p);
    y = 228;
    sc = 640 / S;
    op = 1;
  } else {
    const p = eio(seg(t, 4.86, 6.1));
    x = lerp(1120, 150, p);
    y = lerp(228, 132, p);
    sc = lerp(640 / S, 820 / S, p);
    op = 1 - eo(seg(t, 9.2, 9.58));
  }
  el.artwrap.style.opacity = op;
  el.artwrap.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${sc.toFixed(5)})`;

  const pix = t < T.s2 ? 0 : eio(seg(t, 5.25, 6.55));
  const split = t < T.s2 ? 0 : eo(seg(t, 7.45, 8.05));
  drawArt(pix, split);

  if (t < T.s2) {
    const out = 1 - seg(t, 4.55, 4.82);
    rise(el.s1eyebrow, t, 0.3, 0.55, 14);
    rise(el.s1l1, t, 0.42, 0.62, 34);
    rise(el.s1l2, t, 0.55, 0.62, 34);
    rise(el.s1note, t, 1.35, 0.65, 20);
    el.s1text.querySelectorAll('.eyebrow,.l1,.l2,.note').forEach((n) => {
      n.style.opacity = Number(n.style.opacity) * out;
      n.style.transform += ` translateY(${(1 - out) * -26}px)`;
    });
    const bp = eo(seg(t, 0.75, 1.25));
    el.s1bar.style.transform = `scaleY(${bp})`;
    el.s1bar.style.opacity = out;

    const dp = eo(seg(t, 2.15, 2.75));
    el.dimtop.style.left = x + 'px';
    el.dimtop.style.top = y - 46 + 'px';
    el.dimtop.style.width = 640 * dp + 'px';
    el.dimtop.style.opacity = dp * (1 - seg(t, 4.6, 4.8));
    el.dimtop.querySelector('span').style.opacity = dp;

    el.s1fig.style.left = x + 'px';
    el.s1fig.style.opacity = eo(seg(t, 2.55, 3.15)) * (1 - seg(t, 4.6, 4.8));
  }

  if (t >= T.s2) {
    const out = 1 - eo(seg(t, 9.1, 9.45));
    rise(el.s2eyebrow, t, T.s2 + 0.95, 0.55, 14);
    rise(el.s2h, t, T.s2 + 1.02, 0.7, 40);
    rise(el.s2p, t, T.s2 + 1.3, 0.65, 24);
    rise(el.s2tag, t, T.s2 + 2.0, 0.65, 18);
    el.s2text.querySelectorAll('.eyebrow,h2,p,.tag').forEach((n) => {
      n.style.opacity = Number(n.style.opacity) * out;
    });
  }
}

/* ---------- scene 3 ---------- */
const APP_SCALE = 1;
const PT_FOUR = { x: 214 * APP_SCALE, y: 142.9 * APP_SCALE };
const PT_GO = { x: 109.5 * APP_SCALE, y: 439.5 * APP_SCALE };

function setShot(name) {
  if (!el.appshot.src.endsWith(name)) el.appshot.src = 'assets/' + name;
}

function scene3(t) {
  const on = t >= T.s3 && t < T.s4;
  vis(el.appcard, on);
  vis(el.cursor, on);
  vis(el.ripple, on);
  if (!on) return;

  const pin = eo(seg(t, 9.6, 10.6));
  const push = eio(seg(t, 12.75, 16.55));
  const s = lerp(0.955, 1, pin) * lerp(1, 1.085, push);
  const cy = 150 * (1 - pin);
  const cx = 0;
  el.appcard.style.opacity = pin;
  el.appcard.style.transform = `translate(${cx}px,${cy.toFixed(2)}px) scale(${s.toFixed(4)})`;

  if (t < 11.35) setShot('ui-a-2x2.png');
  else if (t < 12.55) setShot('ui-b-4x4.png');
  else if (t < 15.55) setShot('ui-c-writing.png');
  else setShot('ui-d-done.png');

  const cvis = seg(t, 10.35, 11.0) * (1 - seg(t, 12.95, 13.25));
  el.cursor.style.opacity = cvis;
  let cxp, cyp, press = 1;
  const m1 = eio(seg(t, 10.45, 11.2));
  const m2 = eio(seg(t, 11.75, 12.4));
  if (t < 11.45) {
    cxp = lerp(980, PT_FOUR.x, m1);
    cyp = lerp(690, PT_FOUR.y, m1);
    press = 1 - 0.16 * Math.sin(Math.PI * seg(t, 11.25, 11.45));
  } else {
    cxp = lerp(PT_FOUR.x, PT_GO.x, m2);
    cyp = lerp(PT_FOUR.y, PT_GO.y, m2);
    press = 1 - 0.16 * Math.sin(Math.PI * seg(t, 12.4, 12.6));
  }
  el.cursor.style.transform = `translate(${cxp.toFixed(2)}px,${cyp.toFixed(2)}px) scale(${press})`;

  const clicks = [11.3, 12.5];
  let best = null;
  for (const c of clicks) {
    const p = seg(t, c, c + 0.42);
    if (p > 0 && p < 1) best = { c, p };
  }
  if (best) {
    const q = best.c === 11.3 ? PT_FOUR : PT_GO;
    el.ripple.style.left = q.x + 'px';
    el.ripple.style.top = q.y + 'px';
    el.ripple.style.opacity = Math.pow(1 - best.p, 1.6);
    el.ripple.style.transform = `scale(${0.25 + best.p * 1.5})`;
  } else {
    el.ripple.style.opacity = 0;
  }
}

/* ---------- scene 4: outcome ---------- */
const mapItems = [];
function buildMapItems() {
  const pos = [
    { x: -96, y: 30, r: -10 }, { x: 470, y: -40, r: 8 },
    { x: -64, y: 392, r: 6 }, { x: 512, y: 180, r: -7 },
  ];
  pos.forEach((p, i) => {
    const d = document.createElement('div');
    d.className = 'mapitem';
    const tile = ['00', '01', '10', '11'][i];
    d.innerHTML = `<img src="assets/tile_${tile}.png">`;
    d.style.left = '0px';
    d.style.top = '0px';
    el.shulker.appendChild(d);
    mapItems.push({ node: d, p });
  });
}

function scene4(t) {
  const on = t >= T.s4 && t < T.s5;
  vis(el.s4text, on);
  vis(el.shulker, on);
  vis(el.badge, on);
  vis(el.receipt, on);
  if (!on) return;

  const pin4 = 1;
  el.s4text.style.opacity = 1;
  el.s4text.style.transform = `translateY(${(22 * (1 - eo(seg(t, 16.8, 17.3)))).toFixed(2)}px)`;
  el.s4text.querySelectorAll('.eyebrow,h2,p').forEach((n, i) => {
    const p = eo(seg(t, 16.8 + i * 0.06, 17.25 + i * 0.06));
    n.style.opacity = 1;
    n.style.transform = `translateY(${(20 * (1 - p)).toFixed(2)}px)`;
  });

  const sp = eob(seg(t, 16.8, 17.8));
  el.shulker.style.opacity = 1;
  el.shulker.style.transform = `translateY(${(46 * (1 - sp)).toFixed(2)}px) scale(${(0.9 + 0.1 * sp).toFixed(3)})`;

  const bp = eo(seg(t, 18.75, 19.3));
  el.badge.style.opacity = bp;
  el.badge.style.transform = `translateY(${14 * (1 - bp)}px)`;

  const rp = eo(seg(t, 18.6, 19.25));
  el.receipt.style.opacity = rp;
  el.receipt.style.transform = `translateX(${18 * (1 - rp)}px)`;

  mapItems.forEach((m, i) => {
    const q = eob(seg(t, 17.15 + i * 0.12, 18.05 + i * 0.12));
    m.node.style.opacity = seg(t, 17.15 + i * 0.12, 17.5 + i * 0.12);
    const x = lerp(214, m.p.x, q);
    const y = lerp(206, m.p.y, q) - 40 * (1 - q);
    m.node.style.transform =
      `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ` +
      `rotate(${(m.p.r * q).toFixed(1)}deg) scale(${(0.3 + 0.7 * q).toFixed(3)})`;
  });
}

/* ---------- scene 5: in game (real capture) ---------- */
const gameFrames = [];
const GAME_N = 72;

function drawGame(fi, zoom) {
  const c = el.game;
  const ctx = c.getContext('2d');
  const img = gameFrames[fi];
  if (!img || !img.complete || !img.naturalWidth) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    return;
  }
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const cw = iw / zoom, ch = ih / zoom;
  const cx = (iw - cw) * 0.5;
  const cy = (ih - ch) * 0.42;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, cx, cy, cw, ch, 0, 0, c.width, c.height);
}

function scene5(t) {
  const on = t >= T.s5 && t < T.s6;
  vis(el.s5, on);
  if (!on) return;
  el.s5.style.opacity = 1;

  const lt = t - T.s5;
  const fi = Math.min(GAME_N - 1, Math.max(0, Math.floor(lt * 30)));
  drawGame(fi, 1);

  const tg = eo(seg(t, T.s5 + 0.18, T.s5 + 0.7));
  el.s5tag.style.opacity = tg;
  el.s5time.style.opacity = tg;

  const hp = eo(seg(t, T.s5 + 0.22, T.s5 + 0.95));
  el.s5head.style.opacity = hp;
  el.s5head.style.transform = `translateY(${(24 * (1 - hp)).toFixed(2)}px)`;
}

/* ---------- scene 6: features ---------- */
function buildGrid64() {
  for (let i = 0; i < 64; i++) {
    const c = document.createElement('i');
    const row = Math.floor(i / 8), col = i % 8;
    c.dataset.i = i;
    c.style.backgroundImage = 'url(assets/tile_full.png)';
    c.style.backgroundPosition = `${(col * 100) / 7}% ${(row * 100) / 7}%`;
    el.grid64.appendChild(c);
  }
}

function scene6(t) {
  const on = t >= T.s6 && t < T.s7;
  vis(el.s6, on);
  if (!on) return;
  el.s6.style.opacity = 1;

  // page 1 out / page 2 in
  const exit = eio(seg(t, T.flip - 0.14, T.flip + 0.2));
  el.p1.style.opacity = 1 - exit;
  el.p1.style.transform = `translateY(${(-46 * exit).toFixed(2)}px)`;

  const enter = eio(seg(t, T.flip + 0.02, T.flip + 0.56));
  el.p2.style.opacity = enter;
  el.p2.style.transform = `translateY(${(46 * (1 - enter)).toFixed(2)}px)`;

  el.p1rows.forEach((r, i) => {
    const p = eo(seg(t, T.s6 + 0.16 + i * 0.13, T.s6 + 0.7 + i * 0.13));
    r.style.opacity = p;
    r.style.transform = `translateX(${(22 * (1 - p)).toFixed(2)}px)`;
  });
  el.p2rows.forEach((r, i) => {
    const p = eo(seg(t, T.flip + 0.24 + i * 0.13, T.flip + 0.78 + i * 0.13));
    r.style.opacity = p;
    r.style.transform = `translateX(${(22 * (1 - p)).toFixed(2)}px)`;
  });

  // grid: dark blocks build first, then flip to the map mosaic
  const cells = el.grid64.children;
  for (let i = 0; i < 64; i++) {
    const row = i >> 3, col = i & 7;
    const b = eio(seg(t, T.s6 + 0.05 + (row + col) * 0.035, T.s6 + 0.45 + (row + col) * 0.035));
    const rev = eio(seg(t, T.flip + 0.05 + (row + col) * 0.035, T.flip + 0.55 + (row + col) * 0.035));
    cells[i].style.opacity = (0.12 + 0.88 * b).toFixed(3);
    cells[i].style.transform = `scale(${(0.86 + 0.14 * b).toFixed(3)})`;
    cells[i].style.setProperty('--cover', (1 - rev).toFixed(3));
  }

  if (t < T.flip + 0.2) {
    el.gridlabel.textContent = '8 × 8 = 64 张地图 · AUTO-SLICED';
    el.gridlabel.style.opacity = eo(seg(t, T.s6 + 0.55, T.s6 + 1.15));
  } else {
    el.gridlabel.textContent = '24 BIT · 每像素 16 777 216 色';
    el.gridlabel.style.opacity = eo(seg(t, T.flip + 0.9, T.flip + 1.5));
  }
}

/* ---------- scene 7: CTA ---------- */
function scene7(t) {
  const on = t >= T.s7;
  vis(el.s7, on);
  if (!on) return;
  el.s7.style.opacity = 1;

  const mp = eob(seg(t, T.s7 + 0.05, T.s7 + 0.8));
  el.markA.style.transform = `translate(${(-46 * (1 - mp)).toFixed(2)}px,${(-46 * (1 - mp)).toFixed(2)}px)`;
  el.markB.style.transform = `translate(${(46 * (1 - mp)).toFixed(2)}px,${(46 * (1 - mp)).toFixed(2)}px)`;

  const wp = eio(seg(t, T.s7 + 0.15, T.s7 + 1.05));
  el.word.style.clipPath = `inset(0 ${((1 - wp) * 100).toFixed(2)}% 0 0)`;
  el.word.style.opacity = wp > 0 ? 1 : 0;

  rise(el.tag, t, T.s7 + 0.95, 0.65, 22);
  rise(el.feats, t, T.s7 + 1.35, 0.6, 14);

  const wc = eob(seg(t, T.s7 + 1.6, T.s7 + 2.35));
  el.webcard.style.opacity = seg(t, T.s7 + 1.6, T.s7 + 2.1);
  el.webcard.style.transform = `translateY(${(64 * (1 - wc)).toFixed(2)}px)`;

  const scr = eio(seg(t, T.s7 + 3.1, T.s7 + 5.9));
  el.webshot.style.transform = `translateY(${(-300 * scr).toFixed(1)}px)`;

  const cp = eo(seg(t, T.s7 + 2.25, T.s7 + 2.95));
  el.cta.style.opacity = cp;
  el.cta.style.transform = `translateY(${26 * (1 - cp)}px)`;

  rise(el.foot, t, T.s7 + 3.0, 0.7, 12);

  const kb = 1 + 0.012 * eio(seg(t, T.s7, T.end));
  el.s7.style.transform = `scale(${kb.toFixed(4)})`;

  el.stage.style.opacity = 1 - seg(t, 37.85, T.end);
}

/* ---------- scene 0: intro card ---------- */
function scene0(t) {
  const on = t < INTRO;
  vis(el.s0, on);
  if (!on) return;
  el.s0.style.opacity = 1;

  const ip = eo(seg(t, 0.12, 0.75));
  const br = t > 0.8 ? 1 + 0.014 * Math.sin((t - 0.8) * 2.0) : 1;
  el.s0mark.style.opacity = ip;
  el.s0mark.style.transform = `translateY(${(16 * (1 - ip)).toFixed(2)}px) scale(${((0.93 + 0.07 * ip) * br).toFixed(4)})`;

  const sp = eio(seg(t, 2.94, 3.56));
  el.s0a.style.transform = `translate(${(-820 * sp).toFixed(1)}px,${(-450 * sp).toFixed(1)}px) scale(${(1 + 1.2 * sp).toFixed(3)})`;
  el.s0b.style.transform = `translate(${(820 * sp).toFixed(1)}px,${(450 * sp).toFixed(1)}px) scale(${(1 + 1.2 * sp).toFixed(3)})`;
  const oa = 1 - seg(t, 3.4, 3.58);
  el.s0a.style.opacity = oa;
  el.s0b.style.opacity = oa;

  const out = 1 - eo(seg(t, 2.88, 3.22));
  rise(el.s0label, t, 0.86, 0.55, 10);
  rise(el.s0word, t, 0.96, 0.72, 28);
  rise(el.s0sub, t, 1.46, 0.66, 20);
  rise(el.s0by, t, 1.92, 0.6, 14);
  [el.s0label, el.s0word, el.s0sub, el.s0by].forEach((n) => {
    n.style.opacity = Number(n.style.opacity) * out;
  });
  el.s0word.style.letterSpacing = `${(0.30 - 0.10 * eo(seg(t, 0.96, 1.9))).toFixed(3)}em`;
}

/* ---------- main ---------- */
function seek(t) {
  t = Math.max(0, t);
  const t2 = t - INTRO;
  el.stage.style.opacity = 1;
  scene0(t);
  scene12(t2);
  scene3(t2);
  scene4(t2);
  scene5(t2);
  scene6(t2);
  scene7(t2);
}
window.seek = seek;

function preload(urls) {
  return Promise.all(urls.map((u) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = u;
  })));
}

window.ready = (async () => {
  buildMapItems();
  buildGrid64();
  [demoImg, quantImg] = await preload(['assets/demo-src.jpg', 'assets/demo-quant.png']);
  await preload([
    'assets/ui-a-2x2.png', 'assets/ui-b-4x4.png', 'assets/ui-c-writing.png', 'assets/ui-d-done.png',
    'assets/tile_00.png', 'assets/tile_01.png', 'assets/tile_10.png', 'assets/tile_11.png',
    'assets/tile_full.png', 'assets/grain.png',
  ]);
  const urls = [];
  for (let i = 1; i <= GAME_N; i++) urls.push('assets/game/f_' + String(i).padStart(3, '0') + '.jpg');
  const shots = await preload(urls);
  gameFrames.push(...shots);
  await document.fonts.ready;
  seek(0);
  return true;
})();
