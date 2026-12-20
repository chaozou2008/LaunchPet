#!/usr/bin/env node
// 无头 Chrome 测试工具（只用 Node 自带的 fetch / WebSocket，不装依赖）。
//   node tools/web/cdp.mjs start                    启动无头 Chrome（默认 1280x720，环境变量 WINDOW=720,1280 可改竖屏；端口 9334，静音）并打开游戏
//   node tools/web/cdp.mjs eval "<js 表达式>"         在游戏页面里执行（支持 await），打印 JSON 结果
//   node tools/web/cdp.mjs evalfile <file.js>        同上，从文件读脚本
//   node tools/web/cdp.mjs shot <out.png>            截图
//   node tools/web/cdp.mjs click <x> <y>            点击视口坐标
//   node tools/web/cdp.mjs reload | stop
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 9334;
const URL = process.env.GAME_URL || 'http://127.0.0.1:8767/build/web-mobile/index.html';
const CHROME = process.env.CHROME_PATH || (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : process.platform === 'win32'
        ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
        : 'google-chrome');
const PROFILE = path.resolve(import.meta.dirname, '../../temp/chrome-profile');
const [, , cmd, arg] = process.argv;

async function target() {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    return list.find((t) => t.type === 'page');
}

async function session(fn) {
    const t = await target();
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    try { return await fn(send); } finally { ws.close(); }
}

async function evaluate(expr) {
    return session(async (send) => {
        const r = await send('Runtime.evaluate', { expression: `(async () => { return (${expr}); })()`, awaitPromise: true, returnByValue: true, timeout: 600000 });
        if (r.result?.exceptionDetails) return { error: r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text };
        return r.result?.result?.value;
    });
}

if (cmd === 'start') {
    fs.mkdirSync(PROFILE, { recursive: true });
    const p = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
        `--window-size=${process.env.WINDOW || '1280,720'}`, '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', URL],
        { detached: true, stdio: 'ignore' });
    p.unref();
    for (let i = 0; i < 40; i++) { try { await target(); console.log('started'); process.exit(0); } catch { await new Promise((r) => setTimeout(r, 250)); } }
    console.log('failed to start'); process.exit(1);
} else if (cmd === 'eval' || cmd === 'evalfile') {
    const src = cmd === 'eval' ? arg : fs.readFileSync(arg, 'utf8');
    const v = await evaluate(cmd === 'evalfile' ? `(async () => { ${src} })()` : src);
    console.log(JSON.stringify(v, null, 1));
} else if (cmd === 'shot') {
    const data = await session(async (send) => (await send('Page.captureScreenshot', { format: 'png' })).result.data);
    fs.writeFileSync(arg, Buffer.from(data, 'base64'));
    console.log('saved', arg);
} else if (cmd === 'click') {
    // node tools/web/cdp.mjs click <x> <y>   （视口像素坐标，按下-抬起一次）
    const [x, y] = [Number(process.argv[3]), Number(process.argv[4])];
    await session(async (send) => {
        for (const type of ['mousePressed', 'mouseReleased']) {
            await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
            await new Promise((r) => setTimeout(r, 60));
        }
    });
    console.log('clicked', x, y);
} else if (cmd === 'viewport') {
    // node tools/web/cdp.mjs viewport <w> <h>   把页面视口固定成精确尺寸（商店截图用）
    const [w, h] = [Number(process.argv[3]), Number(process.argv[4])];
    await session((send) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }));
    console.log('viewport', w, h);
} else if (cmd === 'reload') {
    await session((send) => send('Page.navigate', { url: URL }));
    console.log('reloaded');
} else if (cmd === 'stop') {
    await session((send) => send('Browser.close')).catch(() => {});
    console.log('stopped');
}
