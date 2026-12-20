#!/usr/bin/env node
// 数值模拟（不依赖引擎、不用浏览器）：直接用游戏里的纯逻辑代码
//   config/balance.ts、game/Stats.ts、game/PetPhysics.ts、game/CourseLogic.ts
// 先用 Cocos 自带的 tsc 编译到 temp/sim，再模拟多名"玩家"各玩 N 局。
//
// 玩家模型：角度 ~ N(45°, 7°)；有火箭就在发射 0.3 秒后按住直到燃料用完，否则有滑翔就在下落时按住；
//           每局结算后把钱花在最便宜的升级上（贪心）。
// 用法：node tools/sim/sim.mjs [局数=40] [玩家数=30] [--log]
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'temp', 'sim');
const TSC = 'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript/bin/tsc';
const SRC = ['config/balance.ts', 'game/Stats.ts', 'game/PetPhysics.ts', 'game/CourseLogic.ts'].map((f) => path.join(ROOT, 'assets/scripts', f));

fs.rmSync(OUT, { recursive: true, force: true });
execFileSync(process.execPath, [TSC, '--outDir', OUT, '--module', 'commonjs', '--target', 'es2019', '--skipLibCheck',
    '--rootDir', path.join(ROOT, 'assets/scripts'), ...SRC], { stdio: 'inherit' });
const require = createRequire(import.meta.url);
const B = require(path.join(OUT, 'config/balance.js'));
const { statsFor, priceOf } = require(path.join(OUT, 'game/Stats.js'));
const { PetPhysics } = require(path.join(OUT, 'game/PetPhysics.js'));
const { CourseLogic, rng } = require(path.join(OUT, 'game/CourseLogic.js'));

const RUNS = Number(process.argv[2] || 40);
const PLAYERS = Number(process.argv[3] || 30);
const LOG = process.argv.includes('--log');

function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }

function playRun(save, r, map = B.MAPS.meadow) {
    const s = statsFor(save.levels);
    const ph = new PetPhysics();
    const course = new CourseLogic();
    ph.applyStats(s);
    ph.rollFriction = map.rollFriction;
    ph.bounceFriction = map.bounceFriction;
    course.magnet = s.magnet;
    course.reset(save.runs * 7919 + 17);
    ph.onStep = (p) => course.check(p);
    const angle = Math.max(B.LAUNCH.minAngle, Math.min(B.LAUNCH.maxAngle, 45 + gauss(r) * 7));
    ph.reset(B.LAUNCH.pouch.x, B.LAUNCH.pouch.y);
    ph.launch(s.speed, angle);
    course.attract = true;
    let t = 0, pickups = 0;
    const dt = 1 / 60;
    while (!ph.stopped && t < 120) {
        if (s.rocketFuel > 0) ph.holding = t > 0.3 && ph.fuelLeft > 0;
        else if (s.gliderTime > 0) ph.holding = ph.vy < 0 && !ph.rolling;
        ph.update(dt);
        course.update(ph.x, dt, ph.y);
        for (const e of course.events) if (e.kind === 'coin') pickups += B.ECONOMY.pickupValue;
        course.events.length = 0;
        t += dt;
    }
    const meters = Math.max(0, ph.x - B.LAUNCH.pouch.x);
    const dist = Math.floor(meters * B.ECONOMY.coinsPerMeter);
    const newBest = meters > save.best;
    const bonus = newBest && save.runs > 0 ? Math.floor((dist + pickups) * B.ECONOMY.recordBonus) : 0;
    save.coins += dist + pickups + bonus;
    save.runs += 1;
    if (newBest) save.best = meters;
    return { meters, pickups, earned: dist + pickups + bonus, time: t, angle };
}

function shop(save) {
    const bought = [];
    for (;;) {
        const c = B.UPGRADES.filter((u) => save.levels[u.id] < u.max)
            .map((u) => ({ id: u.id, p: priceOf(u.id, save.levels[u.id]) }))
            .filter((c) => c.p <= save.coins).sort((a, b) => a.p - b.p)[0];
        if (!c) break;
        save.coins -= c.p;
        save.levels[c.id] += 1;
        bought.push(c.id[0]);
    }
    return bought.join('');
}

const unlockRuns = [], beachRuns = [], firstBuyFails = [], times = [], firstRun = [];
let sample = '';
for (let pl = 0; pl < PLAYERS; pl++) {
    const r = rng(1000 + pl * 31);
    const save = { coins: 0, best: 0, runs: 0, levels: Object.fromEntries(B.UPGRADES.map((u) => [u.id, 0])) };
    let unlock = null, beach = null, noBuy = 0;
    for (let i = 0; i < RUNS; i++) {
        const res = playRun(save, r);
        const b = shop(save);
        if (i < 10 && !b) noBuy++;
        if (unlock === null && res.meters >= B.MAPS.snow.unlock) unlock = i + 1;
        if (beach === null && res.meters >= B.MAPS.beach.unlock) beach = i + 1;
        times.push(res.time);
        if (i === 0) firstRun.push(res.meters);
        if (pl === 0 && LOG) sample += `${i + 1}\t${res.angle.toFixed(0)}°\t${res.meters.toFixed(0)}m\t${res.time.toFixed(1)}s\t+${res.earned}\t(pk ${res.pickups})\t${b || '-'}\n`;
    }
    unlockRuns.push(unlock ?? Infinity);
    beachRuns.push(beach ?? Infinity);
    firstBuyFails.push(noBuy);
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
if (LOG) console.log('player 0:\n' + sample);
console.log(`players=${PLAYERS} runs=${RUNS}`);
console.log(`first run distance: median ${med(firstRun).toFixed(0)} m`);
console.log(`run length: median ${med(times).toFixed(1)} s`);
console.log(`runs without a purchase in the first 10: median ${med(firstBuyFails)}`);
console.log(`snow unlock (1000 m) at run: median ${med(unlockRuns)}, ` +
    `unlocked by ${unlockRuns.filter((x) => x !== Infinity).length}/${PLAYERS} players within ${RUNS} runs`);
console.log(`beach unlock (${B.MAPS.beach.unlock} m) at run: median ${med(beachRuns)}, ` +
    `unlocked by ${beachRuns.filter((x) => x !== Infinity).length}/${PLAYERS} players within ${RUNS} runs`);
