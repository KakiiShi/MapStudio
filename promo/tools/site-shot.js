const fs = require('fs');
const path = require('path');
const { launch, goto } = require('./cdp');

const OUT = path.join(__dirname, '..', 'assets');
const BASE = 'http://127.0.0.1:8777';

(async () => {
  const page = await launch({ width: 900, height: 900, scale: 2 });
  try {
    await goto(page, BASE + '/site/index.html');
    await page.evaluate('document.fonts.ready.then(()=>1)');
    await new Promise((r) => setTimeout(r, 900));
    const h = await page.evaluate('Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)');
    console.log('page height', h);
    const r = await page.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: 900, height: h, scale: 1 },
    });
    const buf = Buffer.from(r.data, 'base64');
    fs.writeFileSync(path.join(OUT, 'site-full.png'), buf);
    console.log('site-full.png', (buf.length / 1024).toFixed(0) + 'KB');
  } finally {
    await page.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
