import puppeteer from 'puppeteer';
import { spawn } from 'child_process';

const server = spawn('node', ['serve.mjs'], { stdio: 'pipe' });
await new Promise(r => setTimeout(r, 1200));

const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });

const errors = [];
page.on('console', (m) => {
  const t = m.type();
  if (t === 'error' || t === 'warning') errors.push(`[${t}] ${m.text()}`);
});
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));

await page.goto('http://127.0.0.1:8077', { waitUntil: 'networkidle0', timeout: 60000 });
await new Promise(r => setTimeout(r, 2000));
await page.screenshot({ path: 'shot_menu.png' });

await page.click('#btn-start');
await new Promise(r => setTimeout(r, 12000));
const state = await page.evaluate(() => document.querySelector('#loading')?.classList.contains('hidden'));
console.log('loading hidden:', state);
await page.screenshot({ path: 'shot_game1.png' });

await page.keyboard.down('KeyW');
await new Promise(r => setTimeout(r, 2500));
await page.keyboard.up('KeyW');
await page.screenshot({ path: 'shot_game2.png' });

await page.keyboard.down('KeyW');
await new Promise(r => setTimeout(r, 2500));
await page.keyboard.up('KeyW');
await page.screenshot({ path: 'shot_game3.png' });

const fps = await page.evaluate(() => new Promise(res => {
  let n = 0;
  const t0 = performance.now();
  const cb = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(cb); else res((n / 2).toFixed(1)); };
  requestAnimationFrame(cb);
}));
console.log('approx fps:', fps);

console.log('--- console messages ---');
errors.slice(0, 30).forEach(e => console.log(e));
if (!errors.length) console.log('(no errors/warnings)');

await browser.close();
server.kill();
