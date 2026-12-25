// Setup: mkdir /home/claude/pg, copy these files there, `npm i three@0.160.0 gltf-validator`, then NODE_PATH=$(npm root -g) node <file>
// opens Polygo with the real three.js (from npm) and software WebGL
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
module.exports = async (o = {}) => { const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const cx = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, isMobile: !!o.mobile, deviceScaleFactor: 1, acceptDownloads: true, colorScheme: o.dark ? 'dark' : 'light' });
  const p = await cx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file:') || u.startsWith('blob:') || u.startsWith('data:')) return r.continue();
    const m = u.match(/three@0\.160\.0\/(.*)$/); if (m) { const f = path.join('/home/claude/pg/node_modules/three', m[1]); return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }); } return r.abort(); });
  await p.goto('file://' + (o.file || '/home/claude/soft/apps/polygo/index.html')); await p.waitForTimeout(1500); return { b, p, errs, cx }; };
