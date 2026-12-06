import puppeteer from 'puppeteer';
import { spawn } from 'child_process';
const server = spawn('node', ['serve.mjs']);
await new Promise(r=>setTimeout(r,1200));
const browser = await puppeteer.launch({headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:8077', {waitUntil:'networkidle0', timeout:60000});
await new Promise(r=>setTimeout(r,1500));
await page.evaluate(()=>document.getElementById('btn-start').click());
await new Promise(r=>setTimeout(r,8000));
const c = await page.evaluate(()=>{
  const g=window.__game;
  return g.level.colliders.filter(cc=> cc.maxX > -1.4 && cc.minX < 0 && cc.minZ < 11 && cc.maxZ > 4)
    .map(x=>`${x.tag}: x[${x.minX.toFixed(2)},${x.maxX.toFixed(2)}] z[${x.minZ.toFixed(2)},${x.maxZ.toFixed(2)}]`);
});
console.log(c.join('\n'));
await browser.close(); server.kill();
