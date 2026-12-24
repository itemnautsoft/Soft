// test copy with an eval hook + real multi-touch through the browser's own input pipeline
const fs = require('fs'), run = require('./run.cjs');
module.exports = async (o = {}) => { let h = fs.readFileSync('/home/claude/soft/apps/polygo/index.html', 'utf8'); const i = h.lastIndexOf('</script>'); h = h.slice(0, i) + '\nwindow.__ev = s => eval(s);\n' + h.slice(i); fs.writeFileSync('/home/claude/pg/test.html', h);
  const r = await run({ mobile: true, file: '/home/claude/pg/test.html', ...o }); const cdp = await r.cx.newCDPSession(r.p); r.ev = s => r.p.evaluate(s => window.__ev(s), s);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  r.tap = async (x, y) => { await T('touchStart', [[x, y]]); await T('touchEnd', []); await r.p.waitForTimeout(80); };
  r.drag = async (path, hold = 0, end = true) => { await T('touchStart', [path[0]]); if (hold) await r.p.waitForTimeout(hold); for (let k = 1; k < path.length; k++) for (let s = 1; s <= 5; s++) await T('touchMove', [[path[k - 1][0] + (path[k][0] - path[k - 1][0]) * s / 5, path[k - 1][1] + (path[k][1] - path[k - 1][1]) * s / 5]]); if (end) await T('touchEnd', []); await r.p.waitForTimeout(80); };
  r.two = async (a0, b0, a1, b1, n = 8) => { await T('touchStart', [a0]); await T('touchStart', [a0, b0]); const l = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; for (let s = 1; s <= n; s++) await T('touchMove', [l(a0, a1, s / n), l(b0, b1, s / n)]); await T('touchEnd', []); await r.p.waitForTimeout(80); };
  r.shot = n => r.p.screenshot({ path: '/tmp/s_' + n + '.png' }); return r; };
