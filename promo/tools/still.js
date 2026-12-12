const fs = require('fs');
const path = require('path');
const { launch, goto } = require('./cdp');

const OUT = path.join(__dirname, '..', 'stills');
const BASE = 'http://127.0.0.1:8777/promo/promo.html';
const times = process.argv.slice(2).map(Number);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await launch({ width: 1920, height: 1080, scale: 1 });
  page.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      console.log('PAGE ERROR:', JSON.stringify(m.params.exceptionDetails).slice(0, 600));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      console.log('CONSOLE:', m.params.args.map((a) => a.value).join(' '));
    }
  });
  try {
    await goto(page, BASE);
    const ok = await page.evaluate('window.ready');
    console.log('ready:', ok);
    for (const t of times) {
      await page.evaluate(`seek(${t})`);
      const shot = await page.screenshot({ format: 'jpeg', quality: 92 });
      const f = path.join(OUT, `t${String(t.toFixed(1)).padStart(4, '0')}.jpg`);
      fs.writeFileSync(f, shot);
      console.log(f, (shot.length / 1024).toFixed(0) + 'KB');
    }
  } finally {
    await page.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
