const $ = (s) => document.querySelector(s);

const state = {
  world: null,        // 世界 id（相对 worlds 目录）或绝对路径
  worldLabel: "",
  cols: 1,
  rows: 1,
  image: null,
  imageDataUrl: null,
  orient: "wall",
  outDir: "",
};

const PRESETS = [1, 2, 3, 4, 5, 6];
const BOX_CAP = 27;

/* ---------- 主题 ---------- */
function initTheme() {
  const btn = $("#theme");
  const apply = (t) => {
    document.documentElement.dataset.theme = t;
    btn.textContent = t === "block" ? "纸感主题" : "方块主题";
    localStorage.setItem("ms-theme", t);
    draw();
  };
  const q = new URLSearchParams(location.search).get("theme");
  apply(q || localStorage.getItem("ms-theme") || "paper");
  btn.onclick = () =>
    apply(document.documentElement.dataset.theme === "block" ? "paper" : "block");
}

/* ---------- 世界 ---------- */
async function loadWorlds() {
  const sel = $("#world");
  sel.innerHTML = "";
  try {
    const worlds = await (await fetch("/api/worlds")).json();
    $("#worldCount").textContent = worlds.length + " 个";
    worlds.forEach((w, i) => {
      const o = document.createElement("option");
      o.value = w.id;
      o.textContent = w.title;
      if (i === 0) o.selected = true;
      sel.appendChild(o);
    });
    if (worlds.length) setWorld(worlds[0].id, worlds[0].title);
    sel.onchange = () => {
      const o = sel.options[sel.selectedIndex];
      setWorld(o.value, o.textContent);
    };
  } catch (e) {
    sel.innerHTML = "<option>读取失败</option>";
  }
}

function setWorld(id, label) {
  state.world = id;
  state.worldLabel = label;
  $("#worldPath").textContent = id;
}

async function loadStatus() {
  try {
    const j = await (await fetch("/api/status")).json();
    const el = $("#status");
    if (j.gameRunning) {
      el.textContent = "游戏运行中 · 无法写入";
      el.className = "chip warn";
    } else {
      el.textContent = "游戏未运行 · 可写入";
      el.className = "chip ok";
    }
  } catch (e) {}
}

/* ---------- 路径浏览 ---------- */
let browsePath = "";

async function openBrowser(start) {
  $("#modal").classList.add("on");
  await browse(start || "");
}

async function browse(path) {
  try {
    const r = await fetch("/api/browse?path=" + encodeURIComponent(path || ""));
    const j = await r.json();
    browsePath = j.path;
    $("#modalPath").textContent = j.path || "此电脑";
    const list = $("#modalList");
    list.innerHTML = "";
    j.dirs.forEach((d) => {
      const row = document.createElement("div");
      row.className = "modal-row" + (d.isWorld ? " world" : "");
      row.textContent = (d.isWorld ? "▣ " : "▸ ") + d.name;
      row.onclick = () => browse(d.path);
      list.appendChild(row);
    });
    if (!j.dirs.length) {
      const empty = document.createElement("div");
      empty.className = "modal-empty";
      empty.textContent = "（空）";
      list.appendChild(empty);
    }
    $("#modalUp").onclick = () => browse(j.parent || "");
    $("#modalPick").onclick = () => {
      if (browsePath) {
        if (pickMode === "out") {
          $("#outPath").value = browsePath + "\\\\mapart";
          state.outDir = browsePath;
        } else {
          const sel = $("#world");
          const opt = document.createElement("option");
          opt.value = browsePath;
          opt.textContent = browsePath;
          sel.appendChild(opt);
          sel.value = browsePath;
          setWorld(browsePath, browsePath);
        }
      }
      $("#modal").classList.remove("on");
      pickMode = "world";
    };
  } catch (e) {
    $("#modalPath").textContent = "读取失败: " + e;
  }
}

/* ---------- 尺寸 ---------- */
function buildGridPicker() {
  const box = $("#gridpick");
  PRESETS.forEach((n) => {
    const b = document.createElement("div");
    b.className = "gp" + (n === 1 ? " on" : "");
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
  const boxes = Math.ceil(count / BOX_CAP);
  $("#tileHint").textContent = count + " 张";
  $("#previewHint").textContent = count + " 张 · " + (state.cols * 128) + "×" + (state.rows * 128);
  $("#i-px").textContent = (state.cols * 128) + " × " + (state.rows * 128);
  $("#i-count").textContent = count;
  $("#boxCount").textContent = boxes + " 个潜影盒" + (boxes > 1 ? "（每盒 27 张）" : "");
  resizeCanvas();
}

function resizeCanvas() {
  const c = $("#canvas");
  c.width = state.cols * 128;
  c.height = state.rows * 128;
  fitCanvas();
  draw();
}

function fitCanvas() {
  const c = $("#canvas");
  const box = $("#stage").getBoundingClientRect();
  const pad = 48;
  const s = Math.max(0.2, Math.min((box.width - pad) / c.width, (box.height - pad) / c.height));
  c.style.width = Math.round(c.width * s) + "px";
  c.style.height = Math.round(c.height * s) + "px";
}

/* ---------- 图片 ---------- */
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
      $("#go").disabled = false;
      $("#goStruct").disabled = false;
      draw();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
}

/* ---------- 画布 ---------- */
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

  if (state.image) {
    // 1) 先等比裁切 + 降采样到画布真实分辨率（W×H，即每张地图 128×128）
    const off = document.createElement("canvas");
    off.width = W; off.height = H;
    const octx = off.getContext("2d");
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    const img = state.image;
    const s = Math.max(W / img.width, H / img.height);
    const dw = img.width * s, dh = img.height * s;
    octx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    // 2) 1:1 贴回主画布，关闭插值 —— 放大由 CSS pixelated 完成
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0);
  }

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
  ctx.lineWidth = Math.max(1, W / 640);
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

/* ---------- 执行 ---------- */
function bindGo() {
  $("#go").onclick = async () => {
    if (!state.world || !state.imageDataUrl) return;
    const btn = $("#go");
    btn.disabled = true;
    $("#log").textContent = "执行中…";
    $("#logHint").textContent = "写入中";
    try {
      const r = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          world: state.world,
          cols: state.cols,
          rows: state.rows,
          image: state.imageDataUrl,
        }),
      });
      const j = await r.json();
      $("#log").textContent = (j.ok ? "✓ " : "✗ ") + j.log.trim();
      $("#logHint").textContent = j.ok ? "完成" : "失败";
    } catch (e) {
      $("#log").textContent = "请求失败: " + e;
      $("#logHint").textContent = "失败";
    }
    btn.disabled = false;
  };
  $("#applySize").onclick = () => setSize(Number($("#cols").value), Number($("#rows").value));
  $("#browseBtn").onclick = () => openBrowser("");
  document.querySelectorAll(".mode").forEach((m) => {
    m.onclick = () => {
      document.querySelectorAll(".mode").forEach((x) => x.classList.remove("on"));
      m.classList.add("on");
      m.querySelector("input").checked = true;
      state.orient = m.querySelector("input").value;
    };
  });
  $("#outPick").onclick = () => { pickMode = "out"; openBrowser(state.outDir || ""); };
  $("#goStruct").onclick = () => runExportStruct();
  $("#modalClose").onclick = () => $("#modal").classList.remove("on");
  $("#modal").onclick = (e) => { if (e.target === $("#modal")) $("#modal").classList.remove("on"); };
}

let pickMode = "world";

async function runExportStruct() {
  if (!state.world || !state.imageDataUrl) return;
  const out = $("#outPath").value.trim();
  if (!out) { $("#log").textContent = "请先填导出路径"; return; }
  const btn = $("#goStruct");
  btn.disabled = true;
  $("#log").textContent = "生成结构中…";
  $("#logHint").textContent = "导出";
  try {
    const r = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        world: state.world,
        cols: state.cols,
        rows: state.rows,
        orient: state.orient,
        out: out,
        image: state.imageDataUrl,
      }),
    });
    const j = await r.json();
    $("#log").textContent = (j.ok ? "✓ " : "✗ ") + j.log.trim();
    $("#logHint").textContent = j.ok ? "完成" : "失败";
  } catch (e) {
    $("#log").textContent = "请求失败: " + e;
    $("#logHint").textContent = "失败";
  }
  btn.disabled = false;
}

window.addEventListener("resize", fitCanvas);

async function loadDemo() {
  if (!new URLSearchParams(location.search).get("demo")) return;
  try {
    const blob = await (await fetch("/demo.jpg")).blob();
    readFile(new File([blob], "demo.jpg", { type: "image/jpeg" }));
  } catch (e) {}
}

initTheme();
buildGridPicker();
bindDrop();
bindGo();
loadWorlds();
loadStatus();
setSize(1, 1);
fetch("/api/browse?path=").then(r => r.json()).then(() => {
  $("#outPath").value = "C:\\\\Users\\\\Administrator\\\\Desktop\\\\mapart";
}).catch(() => {});
loadDemo();
