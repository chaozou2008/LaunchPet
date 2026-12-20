#!/usr/bin/env node
// 重新加载游戏页面并收集控制台输出 / 未捕获异常（需要先 node tools/web/cdp.mjs start）。
//   node tools/web/logs.mjs [秒数=6] [过滤正则]
const PORT = 9334;
const URL = process.env.GAME_URL || 'http://127.0.0.1:8767/build/web-mobile/index.html';
const secs = Number(process.argv[2] || 6);
const filter = process.argv[3] ? new RegExp(process.argv[3]) : null;

const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const t = list.find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0;
const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++id, method, params }));
const out = [];
ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
        out.push(`[${msg.params.type}] ${text}`);
    } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        out.push(`[exception] ${d.exception?.description ?? d.text}`);
    }
};
send('Runtime.enable');
send('Page.navigate', { url: URL });
await new Promise((r) => setTimeout(r, secs * 1000));
ws.close();
for (const line of out) if (!filter || filter.test(line)) console.log(line.slice(0, 1500));
