#!/usr/bin/env node
// 实测首次加载的网络下载量：重新加载页面（禁用缓存），统计到游戏 ready（__lp 出现）为止的所有请求字节数。
//   node tools/web/loadsize.mjs [url]
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
const PORT = 9334;
const ROOT = path.resolve(import.meta.dirname, '../..');
const URL = process.argv[2] || 'http://127.0.0.1:8767/build/web-mobile/index.html';
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sizes = new Map(), urls = new Map();
ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Network.responseReceived') urls.set(msg.params.requestId, msg.params.response.url);
    if (msg.method === 'Network.loadingFinished') sizes.set(msg.params.requestId, msg.params.encodedDataLength);
};
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: URL });
const t0 = Date.now();
for (;;) {
    await new Promise((r) => setTimeout(r, 300));
    const r = await send('Runtime.evaluate', { expression: 'typeof __lp !== "undefined"', returnByValue: true });
    if (r.result?.result?.value || Date.now() - t0 > 60000) break;
}
await new Promise((r) => setTimeout(r, 1500));
ws.close();
let total = 0, own = 0, gz = 0; const rows = [];
// 本地服务器不压缩：按 gzip 估算线上（Poki CDN 会压缩 js / json / bin）的实际传输量
const gzipped = (u) => {
    const m = /127\.0\.0\.1:\d+\/(.*?)(\?|$)/.exec(u); if (!m) return 0;
    try { return zlib.gzipSync(fs.readFileSync(path.join(ROOT, decodeURIComponent(m[1]))), { level: 9 }).length; } catch { return 0; }
};
for (const [rid, n] of sizes) { const u = urls.get(rid) || '?'; total += n; if (u.includes('127.0.0.1')) { own += n; gz += Math.min(n, gzipped(u) || n); } rows.push([n, u]); }
rows.sort((a, b) => b[0] - a[0]);
for (const [n, u] of rows.slice(0, 15)) console.log(`${(n / 1024).toFixed(0).padStart(6)} KB  ${u.replace(/^https?:\/\/[^/]+/, '')}`);
console.log(`requests: ${rows.length}, game files: ${(own / 1048576).toFixed(2)} MB (gzip ≈ ${(gz / 1048576).toFixed(2)} MB), total incl. SDK: ${(total / 1048576).toFixed(2)} MB, ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
