const $ = (s) => document.querySelector(s);

const state = {
  cols: 2,
  rows: 2,
  orient: "wall",
  image: null,
  imageDataUrl: null,
  world: "",
};

const BASE_ID = -4294966900;
const PREFIX = "§b地图 ";
const PRESETS = [1, 2, 3, 4, 5, 6];
const DISPLAY_SCALE = 4;   // 显示画布比实际像素放大 4 倍，仅影响观感，不影响切图

const bgArt = new Image();
bgArt.onload = () => { if (!state.image) draw(); };
bgArt.src = "assets/bg-kaki.png";

/* ---------- theme ---------- */
function initTheme() {
  document.documentElement.dataset.theme =
    localStorage.getItem("ms-theme") || "paper";
}

/* ---------- size ---------- */
function buildGridPicker() {
  const box = $("#gridpick");
  PRESETS.forEach((n) => {
    const b = document.createElement("div");
    b.className = "gp" + (n === state.cols && n === state.rows ? " on" : "");
    b.textContent = n + "×" + n;
    b.dataset.n = n;
    b.onclick = () => setSize(n, n);
    box.appendChild(b);
  });
}

function setSize(cols, rows) {
  state.cols = Math.min(8, Math.max(1, cols | 0));
  state.rows = Math.min(8, Math.max(1, rows | 0));
  $("#cols").value = state.cols;
  $("#rows").value = state.rows;
  document.querySelectorAll(".gp").forEach((x) =>
    x.classList.toggle("on", Number(x.dataset.n) === state.cols && state.cols === state.rows));

  const count = state.cols * state.rows;
  $("#countChip").textContent = count + " 张";
  $("#previewHint").textContent = count + " 张 · " + (state.cols * 128) + "×" + (state.rows * 128);
  $("#i-px").textContent = (state.cols * 128) + " × " + (state.rows * 128);
  $("#i-count").textContent = count;
  resizeCanvas();
}

function resizeCanvas() {
  const c = $("#canvas");
  c.width = state.cols * 128 * DISPLAY_SCALE;
  c.height = state.rows * 128 * DISPLAY_SCALE;
  fitCanvas();
  draw();
}

function fitCanvas() {
  const c = $("#canvas");
  const box = $("#stage").getBoundingClientRect();
  const pad = 40;
  const s = Math.max(0.2, Math.min((box.width - pad) / c.width, (box.height - pad) / c.height));
  c.style.width = Math.round(c.width * s) + "px";
  c.style.height = Math.round(c.height * s) + "px";
}

/* ---------- image ---------- */
function bindDrop() {
  const stage = $("#stage");
  stage.onclick = () => $("#file").click();
  stage.ondragover = (e) => { e.preventDefault(); stage.classList.add("over"); };
  stage.ondragleave = () => stage.classList.remove("over");
  stage.ondrop = (e) => {
    e.preventDefault();
    stage.classList.remove("over");
    if (e.dataTransfer.files.length) readFile(e.dataTransfer.files[0]);
  };
  $("#file").onchange = () => {
    if ($("#file").files.length) readFile($("#file").files[0]);
  };
}

function readFile(f) {
  if (!f.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = () => {
    state.imageDataUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      state.image = img;
      $("#stage").classList.add("has-image");
      $("#i-src").textContent = f.name;
      $("#go").disabled = !state.world;
      $("#export").disabled = false;
      draw();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
}

/* ---------- canvas ---------- */
function cssVar(n) {
  return getComputedStyle(document.documentElement).getPropertyValue(n).trim();
}

function rgba(hex, a) {
  const h = (hex || "#000000").replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(v, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function draw() {
  const c = $("#canvas");
  const ctx = c.getContext("2d");
  const W = c.width, H = c.height;
  const paper = cssVar("--paper") || "#f2efe7";
  const ink = cssVar("--ink") || "#1a1814";

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);

  // 没有素材：只画居中的小线稿，不画网格
  if (!state.image) {
    if (bgArt.complete && bgArt.naturalWidth) {
      const side = Math.min(W, H) / 3;
      const s = Math.min(side / bgArt.naturalWidth, side / bgArt.naturalHeight);
      const dw = bgArt.naturalWidth * s, dh = bgArt.naturalHeight * s;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = 0.85;
      ctx.drawImage(bgArt, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.globalAlpha = 1;
    }
    return;
  }

  const img = state.image;
  const s = Math.max(W / img.width, H / img.height);
  const dw = img.width * s, dh = img.height * s;
  const off = document.createElement("canvas");
  off.width = W; off.height = H;
  const o = off.getContext("2d");
  o.imageSmoothingEnabled = true;
  o.imageSmoothingQuality = "high";
  o.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0);

  // 有素材才画分块线与边框
  const cw = W / state.cols, ch = H / state.rows;
  ctx.strokeStyle = rgba(ink, 0.72);
  ctx.lineWidth = Math.max(1, W / 640);
  for (let i = 1; i < state.cols; i++) {
    ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, H); ctx.stroke();
  }
  for (let j = 1; j < state.rows; j++) {
    ctx.beginPath(); ctx.moveTo(0, j * ch); ctx.lineTo(W, j * ch); ctx.stroke();
  }
  ctx.strokeStyle = rgba(ink, 0.45);
  ctx.strokeRect(1, 1, W - 2, H - 2);
}
/* ---------- tiles ---------- */
function makeTiles() {
  const W = state.cols * 128, H = state.rows * 128;
  const off = document.createElement("canvas");
  off.width = W; off.height = H;
  const ctx = off.getContext("2d");
  const img = state.image;
  const s = Math.max(W / img.width, H / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  const tiles = [];
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const d = ctx.getImageData(c * 128, r * 128, 128, 128).data;
      tiles.push({ row: r, col: c, rgba: new Uint8Array(d) });
    }
  }
  return tiles;
}

function b64(u8) {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return btoa(s);
}

/* ---------- python bridge ---------- */
function api() {
  return window.pywebview && window.pywebview.api;
}

function logLine(text) {
  const el = $("#log");
  el.textContent = (el.textContent === "准备就绪。" ? "" : el.textContent) + text + "\n";
  el.scrollTop = el.scrollHeight;
}

async function pickWorld() {
  const a = api();
  if (!a) { alert("桥接未就绪，请稍等"); return; }
  const p = await a.pick_world();
  if (p) {
    state.world = p;
    $("#worldPath").textContent = p;
    $("#go").disabled = !state.image;
    logLine("存档: " + p);
  }
}

async function apply() {
  if (!state.world || !state.image) return;
  const a = api();
  if (!a) { alert("桥接未就绪"); return; }
  const btn = $("#go");
  btn.disabled = true;
  $("#stateChip").textContent = "写入中";
  logLine("开始写入…");

  const bytes = buildStructure(state.cols, state.rows, state.orient, BASE_ID, PREFIX);
  const tiles = makeTiles();
  const maps = tiles.map((t, i) => ({
    mapId: BASE_ID + i,
    nameIndex: 300 + i,
    name: PREFIX + (t.row + 1) + "-" + (t.col + 1),
    rgba: b64(t.rgba),
  }));

  const payload = JSON.stringify({
    world: state.world,
    cols: state.cols,
    rows: state.rows,
    orient: state.orient,
    structure: b64(bytes),
    maps: maps,
  });

  try {
    const res = await a.apply(payload);
    logLine(res || "完成");
    $("#stateChip").textContent = "完成";
  } catch (e) {
    logLine("失败: " + e);
    $("#stateChip").textContent = "失败";
  }
  btn.disabled = false;
}

async function exportStructure() {
  if (!state.image) return;
  const a = api();
  if (!a) { alert("桥接未就绪"); return; }
  const bytes = buildStructure(state.cols, state.rows, state.orient, BASE_ID, PREFIX);
  const payload = JSON.stringify({
    cols: state.cols,
    rows: state.rows,
    orient: state.orient,
    structure: b64(bytes),
  });
  const res = await a.export_structure(payload);
  if (res) logLine(res);
}

/* ---------- 默认图片 ---------- */
async function loadDefaultImage() {
  try {
    const r = await fetch("assets/default.jpg");
    if (!r.ok) return;
    const blob = await r.blob();
    readFile(new File([blob], "kaki.jpg", { type: "image/jpeg" }));
  } catch (e) {}
}

/* ---------- boot ---------- */
function bind() {
  document.querySelectorAll(".mode").forEach((m) => {
    m.onclick = () => {
      document.querySelectorAll(".mode").forEach((x) => x.classList.remove("on"));
      m.classList.add("on");
      m.querySelector("input").checked = true;
      state.orient = m.querySelector("input").value;
    };
  });
  $("#pickWorld").onclick = pickWorld;
  $("#go").onclick = apply;
  $("#export").onclick = exportStructure;
  $("#applySize").onclick = () => setSize(Number($("#cols").value), Number($("#rows").value));
  window.addEventListener("resize", fitCanvas);
  window.addEventListener("pywebviewready", () => {
    api().default_world().then((w) => {
      if (w) {
        state.world = w;
        $("#worldPath").textContent = w;
        $("#go").disabled = !state.image;
      }
    });
  });
}

initTheme();
buildGridPicker();
bindDrop();
bind();
setSize(2, 2);
document.fonts.ready.then(() => {
  const ok = document.fonts.check('13px "Maple Mono NF CN"');
  const el = $("#log");
  el.textContent = (ok ? "字体：Maple Mono 已加载" : "字体：回退到系统字体") + "\n" + el.textContent;
});
