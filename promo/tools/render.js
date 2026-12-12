const fs = require('fs');
const path = require('path');
const { launch, goto } = require('./cdp');

const args = process.argv.slice(2);
const opt = { fps: 30, scale: 2, width: 1920, height: 1080, out: 'frames', from: 0, to: null };
for (let i = 0; i < args.length; i += 2) {
  const k = args[i].replace(/^--/, '');
  const v = args[i + 1];
  opt[k] = isNaN(Number(v)) ? v : Number(v);
}

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, opt.out);
const DUR = 42.0;
const total = opt.to != null ? opt.to : Math.round(DUR * opt.fps);

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const page = await launch({ width: opt.width, height: opt.height, scale: opt.scale });
  try {
    await goto(page, 'http://127.0.0.1:8777/promo/promo.html');
    await page.evaluate('window.ready');
    const t0 = Date.now();
    for (let i = opt.from; i < total; i++) {
      const file = path.join(DIR, String(i).padStart(5, '0') + '.jpg');
      if (fs.existsSync(file)) continue;
      const t = i / opt.fps;
      await page.evaluate(`seek(${t.toFixed(4)})`);
      const shot = await page.screenshot({ format: 'jpeg', quality: 92 });
      fs.writeFileSync(file, shot);
      if (i % 40 === 0) {
        const per = (Date.now() - t0) / Math.max(1, i - opt.from + 1);
        console.log(`frame ${i}/${total}  ${per.toFixed(0)}ms/frame  eta ${((total - i) * per / 1000 / 60).toFixed(1)}min`);
      }
    }
    console.log('done in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } finally {
    await page.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

