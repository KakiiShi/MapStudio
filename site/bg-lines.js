/* 流动红线背景 + 入场动画（两个页面共用） */
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var cv = document.getElementById("bg");
  if (!cv) return;
  var ctx = cv.getContext("2d");
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.floor(W * DPR);
    cv.height = Math.floor(H * DPR);
    cv.style.width = W + "px";
    cv.style.height = H + "px";
  }
  resize();
  window.addEventListener("resize", resize);

  // 深浅不一的红
  var TONES = [
    "rgba(122,31,16,",   // 深
    "rgba(178,58,35,",   // 主红
    "rgba(209,104,80,",  // 浅
    "rgba(151,44,24,"    // 中间
  ];

  var LINES = 14;
  var t0 = performance.now();

  function draw(now) {
    var t = (now - t0) / 1000;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    for (var i = 0; i < LINES; i++) {
      var base = ((i + 0.5) / LINES) * H;
      var tone = TONES[i % TONES.length];
      var alpha = 0.05 + ((i * 37) % 11) / 120;   // 0.05 ~ 0.14
      var width = 0.5 + ((i * 13) % 5) * 0.28;

      ctx.beginPath();
      for (var x = -20; x <= W + 20; x += 8) {
        var y = base
          + Math.sin(x * 0.0042 + t * 0.33 + i * 0.65) * 16
          + Math.sin(x * 0.0015 - t * 0.21 + i * 1.73) * 24
          + Math.sin(x * 0.009 + t * 0.12 + i * 2.4) * 4;
        if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = tone + alpha + ")";
      ctx.lineWidth = width;
      ctx.stroke();
    }

    if (!reduce) requestAnimationFrame(draw);
  }

  requestAnimationFrame(draw);

  // 滚动入场
  var items = document.querySelectorAll("[data-reveal]");
  // 兜底：1.5 秒后全部显示，避免任何情况下内容不可见
  setTimeout(function () {
    items.forEach(function (el) { el.classList.add("in"); });
  }, 1500);
  if (!("IntersectionObserver" in window) || reduce) {
    items.forEach(function (el) { el.classList.add("in"); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  items.forEach(function (el) { io.observe(el); });
})();
