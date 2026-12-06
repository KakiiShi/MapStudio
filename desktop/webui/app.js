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
const DISPLAY_SCALE = 4;

const bgArt = new Image();
bgArt.onload = () => { if (!state.image) draw(); };
bgArt.src = "assets/bg-kaki.png";

function initTheme() {
  document.documentElement.dataset.theme =
    localStorage.getItem("ms-theme") || "paper";
}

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
  c.width = state.cols * 256;
  c.height = state.rows * 256;

  draw();
}

let rafPending = false;
function scheduleDraw() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    draw();
  });
}

function fitCanvas() {
  scheduleDraw();
}

function watchStageSize() {
  const stage = $("#stage");
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => scheduleDraw()).observe(stage);
  }
  window.addEventListener("resize", scheduleDraw);
}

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
  const accent = cssVar("--accent") || "#b23a23";

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);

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

  // 先按真实地图分辨率（每格 128px）生成，再整数放大显示
  // 这样预览看到的就是导出的像素，不会比成品清楚
  const MW = state.cols * 128;
  const MH = state.rows * 128;
  const src = document.createElement("canvas");
  src.width = MW;
  src.height = MH;
  const sc = src.getContext("2d");
  const s = Math.max(MW / img.width, MH / img.height);
  const dw = img.width * s, dh = img.height * s;
  sc.imageSmoothingEnabled = true;
  sc.imageSmoothingQuality = "high";
  sc.drawImage(img, (MW - dw) / 2, (MH - dh) / 2, dw, dh);

  // 像素化放大（关闭平滑），保证方块感真实
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, MW, MH, 0, 0, W, H);

  const lw = Math.max(2, Math.round(W / 400));
  const halo = lw + Math.max(3, Math.round(lw * 1.2));

  const drawV = (x, hw, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - hw / 2), 0, Math.max(1, hw), H);
  };
  const drawH = (y, hw, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, Math.round(y - hw / 2), W, Math.max(1, hw));
  };

  for (let i = 1; i < state.cols; i++) {
    const x = Math.round((i * W) / state.cols);
    drawV(x, halo, "rgba(255,255,255,0.45)");
    drawV(x, lw, rgba(accent, 0.95));
  }
  for (let j = 1; j < state.rows; j++) {
    const y = Math.round((j * H) / state.rows);
    drawH(y, halo, "rgba(255,255,255,0.45)");
    drawH(y, lw, rgba(accent, 0.95));
  }

  // 外框（同样带描边）
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillRect(0, 0, W, halo);
  ctx.fillRect(0, H - halo, W, halo);
  ctx.fillRect(0, 0, halo, H);
  ctx.fillRect(W - halo, 0, halo, H);
  ctx.fillStyle = rgba(accent, 0.85);
  ctx.fillRect(0, 0, W, lw);
  ctx.fillRect(0, H - lw, W, lw);
  ctx.fillRect(0, 0, lw, H);
  ctx.fillRect(W - lw, 0, lw, H);
}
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

async function loadDefaultImage() {
  try {
    const r = await fetch("assets/default.jpg");
    if (!r.ok) return;
    const blob = await r.blob();
    readFile(new File([blob], "kaki.jpg", { type: "image/jpeg" }));
  } catch (e) {}
}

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
  watchStageSize();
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
