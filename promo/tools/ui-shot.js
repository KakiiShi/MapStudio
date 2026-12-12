const fs = require('fs');
const path = require('path');
const { launch, goto } = require('./cdp');

const OUT = path.join(__dirname, '..', 'assets');
const BASE = 'http://127.0.0.1:8777';

(async () => {
  const page = await launch({ width: 1440, height: 900, scale: 2 });
  try {
    await goto(page, BASE + '/desktop/webui/index.html');
    await page.evaluate('document.fonts.ready.then(()=>1)');
    await new Promise((r) => setTimeout(r, 300));

    await page.evaluate(`(async () => {
      const r = await fetch('${BASE}/promo/assets/demo-src.jpg');
      const b = await r.blob();
      readFile(new File([b], 'kaki.jpg', { type: 'image/jpeg' }));
      for (let i = 0; i < 100 && !state.image; i++) await new Promise(r => setTimeout(r, 50));
      state.world = 'C:\\\\Users\\\\Kaki\\\\AppData\\\\Local\\\\MinecraftPE_Netease\\\\minecraftWorlds\\\\KakiWorld';
      document.querySelector('#worldPath').textContent = 'KakiWorld';
      document.querySelector('#go').disabled = false;
      document.querySelector('#export').disabled = false;
      await new Promise(r => setTimeout(r, 300));
      return !!state.image;
    })()`);

    const snap = async (name, js) => {
      await page.evaluate(js);
      await new Promise((r) => setTimeout(r, 250));
      const shot = await page.screenshot({ format: 'png' });
      fs.writeFileSync(path.join(OUT, name), shot);
      console.log(name, (shot.length / 1024).toFixed(0) + 'KB');
    };

    const base = `document.querySelector('#log').textContent = '字体：Maple Mono 已加载\\n存档: KakiWorld';`;

    await snap('ui-a-2x2.png', `(() => { setSize(2,2); ${base} document.querySelector('#stateChip').textContent='待命'; })()`);
    await snap('ui-b-4x4.png', `(() => { setSize(4,4); ${base} document.querySelector('#stateChip').textContent='待命'; })()`);
    await snap('ui-c-writing.png', `(() => { setSize(4,4);
      document.querySelector('#log').textContent = '字体：Maple Mono 已加载\\n存档: KakiWorld\\n开始写入…';
      document.querySelector('#stateChip').textContent='写入中';
      document.querySelector('#go').disabled = true; })()`);
    await snap('ui-d-done.png', `(() => { setSize(4,4);
      document.querySelector('#log').textContent = '字体：Maple Mono 已加载\\n存档: KakiWorld\\n开始写入…\\n完成！潜影盒已放进背包';
      document.querySelector('#stateChip').textContent='完成';
      document.querySelector('#go').disabled = false; })()`);

    // Close-up anchor points for the animated cursor, in CSS px of the 1440x900 viewport.
    const pts = await page.evaluate(`(() => {
      const r = (sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return {x:b.x+b.width/2, y:b.y+b.height/2, w:b.width, h:b.height}; };
      return { four: r('.gp[data-n="4"]'), go: r('#go'), stage: r('#stage') };
    })()`);
    fs.writeFileSync(path.join(OUT, 'ui-points.json'), JSON.stringify(pts, null, 2));
    console.log(pts);
  } finally {
    await page.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
