/* 在线改存档 —— 浏览器端流程 */
(function () {
  "use strict";

  var $ = function (s) { return document.querySelector(s); };
  var BASE_ID = -4294966900;
  var PREFIX = "§b地图 ";

  var state = {
    files: [],
    image: null,
    canvas: null,
    cols: 2,
    rows: 2,
    orient: "wall"
  };

  // ---------- 世界文件夹 ----------
  $("#pickWorld").onclick = function () { $("#worldInput").click(); };

  $("#worldInput").onchange = function (e) {
    var files = Array.from(e.target.files || []);
    state.files = files;

    var logs = files.filter(function (f) {
      return /(^|\/)db\/\d+\.log$/.test(f.webkitRelativePath || f.name);
    });
    var hasLevel = files.some(function (f) {
      return /(^|\/)level\.dat$/.test(f.webkitRelativePath || f.name);
    });

    if (!logs.length) {
      $("#worldInfo").textContent = "没找到 db/*.log，选的是世界目录吗？";
      checkReady();
      return;
    }
    $("#worldInfo").textContent =
      logs.length + " 个日志 · " + (hasLevel ? "疑似有效世界" : "缺 level.dat");
    checkReady();
  };

  // ---------- 图片 ----------
  function pickImage() {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = function () {
      var f = input.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          state.image = img;
          $("#imageInfo").textContent = f.name + " · " + img.width + "×" + img.height;
          drawPreview();
          checkReady();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(f);
    };
    input.click();
  }
  $("#pickImage").onclick = pickImage;

  ["#cols", "#rows"].forEach(function (s) {
    $(s).oninput = function () {
      state.cols = Math.min(8, Math.max(1, parseInt($("#cols").value) || 1));
      state.rows = Math.min(8, Math.max(1, parseInt($("#rows").value) || 1));
      drawPreview();
    };
  });
  $("#orient").onchange = function () { state.orient = $("#orient").value; };

  // ---------- 预览（真实 128/格） ----------
  function coverCanvas() {
    var MW = state.cols * 128, MH = state.rows * 128;
    var c = document.createElement("canvas");
    c.width = MW; c.height = MH;
    var ctx = c.getContext("2d");
    var img = state.image;
    var s = Math.max(MW / img.width, MH / img.height);
    var dw = img.width * s, dh = img.height * s;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (MW - dw) / 2, (MH - dh) / 2, dw, dh);
    return c;
  }

  function drawPreview() {
    var cv = $("#preview");
    if (!state.image) {
      cv.width = 256; cv.height = 256;
      var ctx0 = cv.getContext("2d");
      ctx0.fillStyle = "#f2efe7";
      ctx0.fillRect(0, 0, 256, 256);
      $("#previewInfo").textContent = "—";
      return;
    }
    var c = coverCanvas();
    cv.width = c.width;
    cv.height = c.height;
    cv.getContext("2d").drawImage(c, 0, 0);
    $("#previewInfo").textContent =
      state.cols + "×" + state.rows + " · " + (state.cols * 128) + "×" + (state.rows * 128) + " 像素";
  }

  // ---------- 生成 ----------
  function checkReady() {
    var hasWorld = $("#worldInfo").textContent.indexOf("日志") >= 0;
    $("#go").disabled = !(hasWorld && state.image);
  }

  function readFileBytes(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(new Uint8Array(r.result)); };
      r.onerror = reject;
      r.readAsArrayBuffer(file);
    });
  }

  $("#go").onclick = async function () {
    var btn = $("#go");
    btn.disabled = true;
    $("#state").textContent = "处理中";
    var log = function (s) {
      $("#status").textContent += s + "\n";
    };
    $("#status").textContent = "";

    try {
      var files = state.files;

      // 1. 找所有日志，取编号最大的
      var logs = files
        .map(function (f) {
          var p = f.webkitRelativePath || f.name;
          var m = /(^|\/)db\/(\d+)\.log$/.exec(p);
          return m ? { file: f, num: parseInt(m[2]), path: p } : null;
        })
        .filter(Boolean)
        .sort(function (a, b) { return a.num - b.num; });

      if (!logs.length) throw new Error("没有找到 db/*.log");
      var target = logs[logs.length - 1];
      log("使用日志: " + target.path);

      // 2. 解出明文并算最大序列号（扫所有日志，避免漏掉）
      var maxSeq = 0;
      for (var i = 0; i < logs.length; i++) {
        var raw = await readFileBytes(logs[i].file);
        var plain = MSJournal.decrypt(raw);
        var s = MSJournal.maxSequence(plain);
        if (s > maxSeq) maxSeq = s;
      }
      var seq = Math.max(maxSeq + 1, 1e12);
      log("最大序列号: " + maxSeq + " → 使用 " + seq);

      // 3. 生成地图记录
      var src = coverCanvas();
      var tiles = [];
      var entries = [];
      for (var r = 0; r < state.rows; r++) {
        for (var cIdx = 0; cIdx < state.cols; cIdx++) {
          var idx = r * state.cols + cIdx;
          var mapId = BASE_ID + idx;
          var data = src.getContext("2d").getImageData(cIdx * 128, r * 128, 128, 128).data;
          // RGBA → 直接作为 colors
          var record = MSMapRecord.buildMapRecord(mapId, new Uint8Array(data.buffer));
          entries.push({
            key: new TextEncoder().encode("map_" + mapId),
            value: record
          });
          tiles.push({ mapId: mapId, row: r, col: cIdx });
        }
      }
      log("生成 " + entries.length + " 条地图记录");

      // 4. 追加到日志
      var rawTarget = await readFileBytes(target.file);
      var encrypted = MSJournal.isEncrypted(rawTarget);
      var plainTarget = MSJournal.decrypt(rawTarget);
      var batch = MSJournal.buildBatch(seq, entries);
      var appended = MSJournal.appendRecord(plainTarget, batch);
      var outLog = encrypted ? MSJournal.encrypt(appended) : appended;
      log("日志: " + rawTarget.length + " → " + outLog.length + " 字节" + (encrypted ? "（加密）" : "（明文）"));

      // 5. 结构文件
      var sname = "mapart-" + state.cols + "x" + state.rows + "-" + Date.now().toString(36);
      var structure = buildStructure(state.cols, state.rows, state.orient, BASE_ID, PREFIX);

      // 6. 打包
      var note = [
        "Map Studio 在线改存档",
        "",
        "解压后把 db 和 structures 覆盖到世界目录即可。",
        "结构名: " + sname,
        "地图数量: " + tiles.length,
        "摆放: " + (state.orient === "wall" ? "竖放（挂墙）" : "横放（铺地）"),
        "",
        "覆盖前请先备份世界目录。"
      ].join("\n");

      var logName = target.path.replace(/^.*[\\/]/, "");
      var zipBytes = MSZip.zip([
        { name: "db/" + logName, data: outLog },
        { name: "structures/" + sname + ".mcstructure", data: structure },
        { name: "说明.txt", data: new TextEncoder().encode(note) }
      ]);

      var blob = new Blob([zipBytes], { type: "application/zip" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = sname + ".zip";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);

      log("完成，已开始下载：" + sname + ".zip");
      $("#state").textContent = "完成";
    } catch (err) {
      log("失败: " + (err && err.message ? err.message : err));
      $("#state").textContent = "失败";
    } finally {
      btn.disabled = false;
    }
  };

  drawPreview();
})();
