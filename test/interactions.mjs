import puppeteer from 'puppeteer';
import { spawn } from 'child_process';
import fs from 'fs';

const server = spawn('node', ['serve.mjs']);
await new Promise(r => setTimeout(r, 1200));
const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });

await page.goto('http://127.0.0.1:8077', { waitUntil: 'networkidle0', timeout: 60000 });
await new Promise(r => setTimeout(r, 1500));

const results = {};

// start game (loads audio)
await page.evaluate(() => document.getElementById('btn-start').click());
await new Promise(r => setTimeout(r, 9000));
results.gameState = await page.evaluate(() => window.__game.state);

// door interaction: teleport in front of wardA door (hall side), aim at it
await page.evaluate(() => {
  const g = window.__game;
  g.player.pos.set(0, 1.68, 4.5);
  g.player.yaw = Math.PI;         // facing +z
  g.player.pitch = 0;
});
// look left toward door on west wall (x=-1.3): yaw needed ~ PI/2? west is -x.
// forward = (-sin yaw, 0, -cos yaw). For -x: -sin(yaw) = -1 -> yaw = PI/2.
await page.evaluate(() => { window.__game.player.yaw = Math.PI / 2; });
await new Promise(r => setTimeout(r, 500));
await page.keyboard.press('KeyE');
await new Promise(r => setTimeout(r, 1200));
results.doorTest = await page.evaluate(() => {
  const g = window.__game;
  const d = g.level.doors[0];
  return { open: d.open, rotY: +d.pivot.rotation.y.toFixed(2), colliderRemoved: !g.level.colliders.includes(d.collider) };
});
// walk through doorway into wardA (headless renders ~2fps; allow long wait)
await page.evaluate(() => { window.__game.player.pos.set(0, 1.68, 4.5); window.__game.player.yaw = Math.PI / 2; });
await page.keyboard.down('KeyW');
await new Promise(r => setTimeout(r, 12000));
await page.keyboard.up('KeyW');
results.walkedIntoRoom = await page.evaluate(() => window.__game.player.pos.x < -2);

// fuse pickup: teleport to bathroom facing fuse on sink
await page.evaluate(() => { window.__game.player.pos.set(-3.4, 1.68, 9.9); window.__game.player.yaw = -1.1; window.__game.player.pitch = -0.46; });
await new Promise(r => setTimeout(r, 400));
await page.keyboard.press('KeyE');
await new Promise(r => setTimeout(r, 600));
results.fusePickup = await page.evaluate(() => ({ fuses: window.__game.fuses, monsterActive: window.__game.monster.active }));

// grab remaining fuses instantly then use fusebox
await page.evaluate(() => {
  const g = window.__game;
  g.fuses = 3;
});
await page.evaluate(() => { window.__game.player.pos.set(0, 1.68, 7.6); window.__game.player.yaw = 0; window.__game.player.pitch = -0.05; });
// fusebox at x=1.18 facing corridor (-x). player at hall z=7.6? hall ends x 1.22... stand at x=0.6? colliders: fusebox near wall. aim east: yaw=-PI/2 gives +x? -sin(-PI/2)=1 -> +x yes
await page.evaluate(() => { window.__game.player.pos.set(0.5, 1.68, 7.6); window.__game.player.yaw = -Math.PI / 2; });
await new Promise(r => setTimeout(r, 400));
await page.keyboard.press('KeyE');
await new Promise(r => setTimeout(r, 800));
results.powerOn = await page.evaluate(() => window.__game.powerOn);

// exit (monster disabled so the walk-out can be tested in isolation)
await page.evaluate(() => { window.__game.monster.active = false; });
await page.evaluate(() => { window.__game.player.pos.set(0, 1.68, 25.0); window.__game.player.yaw = Math.PI; });
await page.keyboard.down('KeyW');
for (let i = 0; i < 5; i++) {
  await new Promise(r => setTimeout(r, 4000));
  const s = await page.evaluate(() => ({ st: window.__game.state, z: +window.__game.player.pos.z.toFixed(2), doorsOpen: window.__game.level.exitDoors[0].open }));
  console.log('exit walk', i, JSON.stringify(s));
  if (s.st !== 'playing') break;
}
await page.keyboard.up('KeyW');
results.win = await page.evaluate(() => window.__game.state);
await page.screenshot({ path: 'shot_win.png' });

// death: restart then force monster catch
await page.evaluate(() => document.getElementById('btn-again').click());
await new Promise(r => setTimeout(r, 1500));
results.restarted = await page.evaluate(() => ({ state: window.__game.state, fuses: window.__game.fuses }));
await page.evaluate(() => {
  const g = window.__game;
  g.monster.spawnFarFrom(g.player.pos);
  g.monster.pos.set(g.player.pos.x + 0.8, 0, g.player.pos.z);
});
for (let i = 0; i < 6; i++) {
  await new Promise(r => setTimeout(r, 5000));
  const st = await page.evaluate(() => window.__game.state);
  if (st === 'dead') break;
}
results.death = await page.evaluate(() => window.__game.state);
await page.screenshot({ path: 'shot_death.png' });

console.log(JSON.stringify(results, null, 2));
console.log('errors:', errors.length ? errors.slice(0, 10) : 'none');

await browser.close();
server.kill();
