import { Label, Node, resources, Sprite, SpriteFrame, tween, Vec3, view } from 'cc';
import { MapId, PETS, UpgradeId, UPGRADES } from '../config/balance';
import { priceOf } from '../game/Stats';
import { Save } from '../save/SaveData';
import { label, mk, pin } from './UiFactory';
import { button, dim, panel, popIn, SKIN, UI } from './Widgets';

function coinIcon(parent: Node, size: number): Node {
    const n = mk('coin', parent, size, size);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    resources.load('textures/sprites/coin_0/spriteFrame', SpriteFrame, (e, f) => { if (!e) sp.spriteFrame = f; });
    return n;
}

/** 开始界面：标题 + PLAY。背景就是游戏画面本身（弹弓和主角）。 */
export interface MapChoice { id: MapId; name: string; unlock: number; locked: boolean }

/** 开始界面：标题 + PLAY + SHOP + 地图选择。背景就是游戏画面本身（弹弓和主角）。 */
export function menuScreen(parent: Node, onPlay: () => void, onShop: () => void,
    maps: { maps: MapChoice[]; current: MapId; onPick: (id: MapId) => void }): Node {
    const vis = view.getVisibleSize();
    const root = mk('Menu', parent, vis.width, vis.height);
    const title = label(root, 'LAUNCH PET', Math.min(120, Math.floor(vis.width / 7.2)), '#ffe9a8', { outline: UI.brown, outlineWidth: 12 });
    title.node.setPosition(0, vis.height * 0.22, 0);
    tween(title.node).repeatForever(tween(title.node).to(1.2, { position: new Vec3(0, vis.height * 0.22 + 10, 0) }, { easing: 'sineInOut' })
        .to(1.2, { position: new Vec3(0, vis.height * 0.22, 0) }, { easing: 'sineInOut' })).start();
    const sub = label(root, 'Fling your pet as far as you can!', Math.min(34, Math.floor(vis.width / 22)), '#ffffff', { outline: UI.brown, outlineWidth: 5 });
    sub.node.setPosition(0, vis.height * 0.22 - 90, 0);
    const play = button(root, 'PLAY', 300, 110, SKIN.green, onPlay);
    const portrait = vis.height > vis.width;
    play.node.setPosition(portrait ? 0 : vis.width * 0.18, portrait ? -vis.height * 0.2 : -vis.height * 0.03, 0);
    tween(play.node).repeatForever(tween(play.node).to(0.6, { scale: new Vec3(1.06, 1.06, 1) }).to(0.6, { scale: Vec3.ONE })).start();
    const shop = button(root, 'SHOP', 220, 84, SKIN.orange, onShop);
    shop.node.setPosition(portrait ? 0 : vis.width * 0.18, (portrait ? -vis.height * 0.2 : -vis.height * 0.03) - 112, 0);

    // 地图选择：每张地图一个按钮，当前地图橙色，未解锁灰色并写明解锁条件
    // 一排按钮，宽度按屏幕宽度均分（竖屏 720 宽也放得下 3 个）
    const n = maps.maps.length, gap = 16;
    const bw = Math.min(300, (vis.width - 40 - gap * (n - 1)) / n);
    const fs = bw >= 260 ? 26 : 22;
    maps.maps.forEach((m, i) => {
        const cur = m.id === maps.current;
        const b = button(root, m.name, bw, 66, cur ? SKIN.orange : m.locked ? SKIN.grey : SKIN.green, () => {
            if (!m.locked && !cur) maps.onPick(m.id);
        });
        b.label.fontSize = fs;
        if (m.locked) {
            // 未解锁：名字上移，下面一行小字写解锁条件（写在一行会超出按钮）
            b.label.fontSize = fs - 2;
            b.label.node.setPosition(0, 11, 0);
            const req = label(b.node, `REACH ${m.unlock} m`, fs - 9, '#fff3c4', { outline: '#3a2a12', outlineWidth: 3 });
            req.node.setPosition(0, -15, 0);
        }
        b.node.setPosition((i - (n - 1) / 2) * (bw + gap), -vis.height / 2 + 70, 0);
    });
    return root;
}

export interface ResultInfo { meters: number; distanceCoins: number; pickupCoins: number; bonus: number; newBest: boolean; unlocked?: string }

/** 结算面板上的激励广告：x2 金币；未解锁火箭时提供"下一局免费火箭" */
export interface ResultAds { double: () => Promise<boolean>; freeRocket?: () => Promise<boolean> }

/** 激励广告按钮：橙色，前面一个播放三角；看完后变灰并显示 done 文字 */
function adButton(parent: Node, text: string, w: number, h: number, run: () => Promise<boolean>, done: string) {
    let used = false;
    const b = button(parent, `\u25B6 ${text}`, w, h, SKIN.orange, async () => {
        if (used) return;
        used = true;
        const ok = await run();
        if (ok) { b.label.string = done; b.setSkin(SKIN.grey); } else used = false;
    });
    b.label.fontSize = Math.round(h * 0.36);
    return b;
}

/** 结算面板：距离、金币明细（数字滚动）、UPGRADE / LAUNCH 两个按钮 */
export function resultScreen(parent: Node, r: ResultInfo, onShop: () => void, onLaunch: () => void, onMenu: () => void, ads?: ResultAds): Node {
    const vis = view.getVisibleSize();
    const root = mk('Result', parent, vis.width, vis.height);
    dim(root, vis.width, vis.height, 70);
    const W = 640, H = 640;
    const p = panel(root, W, H);
    popIn(p);
    const big = label(p, `${Math.floor(r.meters)} m`, 100, '#ffffff', { outline: UI.brown, outlineWidth: 10 });
    big.node.setPosition(0, H / 2 - 95, 0);
    if (r.newBest) {
        const nb = label(p, 'NEW RECORD!', 44, UI.gold, { outline: UI.brown, outlineWidth: 6 });
        nb.node.setPosition(0, H / 2 - 175, 0);
        tween(nb.node).repeatForever(tween(nb.node).to(0.4, { scale: new Vec3(1.1, 1.1, 1) }).to(0.4, { scale: Vec3.ONE })).start();
    }
    const rows: [string, number][] = [['Distance', r.distanceCoins], ['Pickups', r.pickupCoins]];
    if (r.bonus > 0) rows.push(['Record bonus', r.bonus]);
    const total = r.distanceCoins + r.pickupCoins + r.bonus;
    let y = H / 2 - 245;
    for (const [name, v] of rows) {
        const a = label(p, name, 32, UI.brown, { outlineWidth: 0, align: 'left' });
        a.node.setPosition(-W / 2 + 70, y, 0);
        const b = label(p, `+${v}`, 32, UI.brown, { outlineWidth: 0, align: 'right' });
        b.node.setPosition(W / 2 - 110, y, 0);
        coinIcon(p, 40).setPosition(W / 2 - 80, y, 0);
        y -= 48;
    }
    const tl = label(p, 'Total', 40, UI.brown, { outlineWidth: 0, align: 'left' });
    tl.node.setPosition(-W / 2 + 70, y - 8, 0);
    const tv = label(p, '+0', 44, '#e08a00', { outline: UI.brown, outlineWidth: 3, align: 'right' });
    tv.node.setPosition(W / 2 - 110, y - 8, 0);
    coinIcon(p, 52).setPosition(W / 2 - 76, y - 8, 0);
    const counter = { v: 0 };
    tween(counter).delay(0.3).to(0.9, { v: total }, { onUpdate: () => { tv.string = `+${Math.round(counter.v)}`; } }).start();

    if (ads) {
        const ab = adButton(p, 'x2 COINS', ads.freeRocket ? 270 : 330, 66, async () => {
            const ok = await ads.double();
            if (ok) tv.string = `+${total * 2}`;
            return ok;
        }, 'DOUBLED!');
        ab.node.setPosition(ads.freeRocket ? -150 : 0, -H / 2 + 120, 0);
        if (ads.freeRocket) {
            const fr = adButton(p, 'FREE ROCKET', 270, 66, ads.freeRocket, 'ROCKET READY!');
            fr.node.setPosition(150, -H / 2 + 120, 0);
        }
    }
    if (r.unlocked) {
        const u = label(p, `NEW MAP: ${r.unlocked}!`, 34, '#4dabf7', { outline: UI.brown, outlineWidth: 5 });
        u.node.setPosition(0, -H / 2 + 175, 0);
        tween(u.node).repeatForever(tween(u.node).to(0.4, { scale: new Vec3(1.08, 1.08, 1) }).to(0.4, { scale: Vec3.ONE })).start();
    }
    const shop = button(p, 'UPGRADE', 250, 92, SKIN.orange, onShop);
    shop.node.setPosition(-140, -H / 2 + 20, 0);
    const go = button(p, 'LAUNCH', 250, 92, SKIN.green, onLaunch);
    go.node.setPosition(140, -H / 2 + 20, 0);
    // 回主界面（换地图、看标题）：放在屏幕左上角，距离数字下面，不挤面板里的按钮
    const home = button(root, '◀ MENU', 170, 62, SKIN.grey, onMenu);
    home.label.fontSize = 26;
    pin(home.node, { top: 110, left: 30 });
    return root;
}

export type ShopTab = 'upgrades' | 'pets';

export interface ShopActions {
    buyUpgrade: (id: UpgradeId) => boolean;
    buyPet: (id: string) => boolean;
    selectPet: (id: string) => void;
    launch: () => void;
    /** 回主界面 */
    menu: () => void;
    /** 激励广告：补足到能买下一个升级的金币；返回获得的金币数（0 = 没看完） */
    freeCoins: () => Promise<number>;
    /** 激励广告：直接解锁宠物 */
    adPet: (id: string) => Promise<boolean>;
}

function shake(n: Node) {
    tween(n).stop();
    tween(n).by(0.05, { position: new Vec3(8, 0, 0) }).by(0.1, { position: new Vec3(-16, 0, 0) })
        .by(0.05, { position: new Vec3(8, 0, 0) }).start();
}

function bump(n: Node) {
    tween(n).stop();
    n.setScale(1.08, 1.08, 1);
    tween(n).to(0.25, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
}

/** 价格按钮：金币图标 + 数字；返回刷新函数 */
function priceButton(card: Node, w: number, h: number, onClick: () => void) {
    const btn = button(card, '', w, h, SKIN.green, onClick);
    const icon = coinIcon(btn.node, 40);
    const set = (text: string, coin: boolean, skin: typeof SKIN.green) => {
        btn.label.string = text;
        icon.active = coin;
        btn.label.node.setPosition(coin ? 16 : 0, 3, 0);
        icon.setPosition(-Math.max(40, text.length * 14) - 4, 2, 0);
        btn.setSkin(skin);
    };
    return { btn, set };
}

/**
 * 商店：顶部两个标签（UPGRADES 升级 / PETS 宠物），底部 LAUNCH。
 * 升级：六张卡片（等级、效果、价格）；宠物：五张卡片（头像、名字、价格 / 选择 / 使用中）。
 */
export function shopScreen(parent: Node, tab: ShopTab, act: ShopActions): Node {
    const vis = view.getVisibleSize();
    const root = mk('Shop', parent, vis.width, vis.height);
    dim(root, vis.width, vis.height, 90);
    const portrait = vis.height > vis.width;
    const cols = portrait ? 2 : 3;
    const cw = 300, ch = 190, gap = 22;
    const rowsN = Math.ceil(Math.max(UPGRADES.length, PETS.length) / cols);
    const W = cols * cw + (cols + 1) * gap, H = rowsN * ch + (rowsN + 1) * gap + 140;
    const p = panel(root, W, H);
    popIn(p);

    // 顶部：两个标签 + 金币
    const tabs: Record<ShopTab, ReturnType<typeof button>> = {} as any;
    const tabNames: [ShopTab, string][] = [['upgrades', 'UPGRADES'], ['pets', 'PETS']];
    tabNames.forEach(([id, text], i) => {
        const tw = portrait ? 180 : 230;
        tabs[id] = button(p, text, tw, 70, SKIN.grey, () => show(id));
        tabs[id].label.fontSize = portrait ? 26 : 29;
        tabs[id].node.setPosition(-W / 2 + 30 + tw / 2 + i * (tw + 16), H / 2 - 58, 0);
    });
    const coinBox = mk('coins', p, 10, 10);
    coinBox.setPosition(W / 2 - (portrait ? 120 : 170), H / 2 - 58, 0);
    coinIcon(coinBox, 56).setPosition(-60, 0, 0);
    const coinLabel = label(coinBox, `${Save.data.coins}`, 44, UI.brown, { outlineWidth: 0, align: 'left' });
    coinLabel.node.setPosition(-26, 0, 0);

    const body = mk('body', p, W, H);
    const cardPos = (i: number) => {
        const c = i % cols, r = Math.floor(i / cols);
        return new Vec3(-W / 2 + gap + cw / 2 + c * (cw + gap), H / 2 - 105 - gap - ch / 2 - r * (ch + gap), 0);
    };
    let refresh: () => void = () => {};

    const buildUpgrades = () => {
        const fns: (() => void)[] = [];
        UPGRADES.forEach((u, i) => {
            const card = panel(body, cw, ch, '#ffffff', '#ead2ad', 22);
            card.setPosition(cardPos(i));
            label(card, u.name, 34, UI.brown, { outlineWidth: 0 }).node.setPosition(0, ch / 2 - 32, 0);
            label(card, u.desc, 22, '#8a6a4a', { outlineWidth: 0 }).node.setPosition(0, ch / 2 - 64, 0);
            const lvl = label(card, '', 24, '#6a8a2a', { outlineWidth: 0 });
            lvl.node.setPosition(0, ch / 2 - 92, 0);
            const pb = priceButton(card, cw - 60, 58, () => {
                if (act.buyUpgrade(u.id)) { bump(card); refresh(); } else shake(pb.btn.node);
            });
            pb.btn.node.setPosition(0, -ch / 2 + 42, 0);
            fns.push(() => {
                const lv = Save.data.levels[u.id];
                const max = lv >= u.max;
                lvl.string = (u.id === 'glider' || u.id === 'rocket') && lv === 0 ? 'LOCKED' : `Lv ${lv} / ${u.max}`;
                const cost = priceOf(u.id, lv);
                if (max) pb.set('MAX', false, SKIN.grey);
                else pb.set(`${cost}`, true, Save.data.coins >= cost ? SKIN.green : SKIN.grey);
            });
        });
        return () => fns.forEach((f) => f());
    };

    const buildPets = () => {
        const fns: (() => void)[] = [];
        PETS.forEach((pet, i) => {
            const card = panel(body, cw, ch, '#ffffff', '#ead2ad', 22);
            card.setPosition(cardPos(i));
            const ic = mk('icon', card, 112, 112);
            ic.setPosition(-cw / 2 + 68, 10, 0);
            const sp = ic.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load(`textures/pets/${pet.id}/spriteFrame`, SpriteFrame, (e, f) => { if (!e) sp.spriteFrame = f; });
            const nm = label(card, pet.name, 26, UI.brown, { outlineWidth: 0 });
            nm.node.setPosition(62, 36, 0);
            const pb = priceButton(card, 150, 56, async () => {
                const owned = (Save.data.pets.indexOf(pet.id) >= 0);
                if (owned) { act.selectPet(pet.id); bump(card); refresh(); }
                else if (act.buyPet(pet.id)) { act.selectPet(pet.id); bump(card); refresh(); }
                else if (await act.adPet(pet.id)) { act.selectPet(pet.id); bump(card); refresh(); }   // 钱不够：看广告解锁
                else shake(pb.btn.node);
            });
            pb.btn.node.setPosition(62, -30, 0);
            fns.push(() => {
                const owned = (Save.data.pets.indexOf(pet.id) >= 0);
                const using = Save.data.pet === pet.id;
                if (using) pb.set('USING', false, SKIN.orange);
                else if (owned) pb.set('PICK', false, SKIN.green);
                else if (Save.data.coins >= pet.price) pb.set(`${pet.price}`, true, SKIN.green);
                else pb.set('\u25B6 FREE', false, SKIN.orange);   // 买不起：看广告解锁
            });
        });
        return () => fns.forEach((f) => f());
    };

    const show = (t: ShopTab) => {
        body.removeAllChildren();
        tabs.upgrades.setSkin(t === 'upgrades' ? SKIN.orange : SKIN.grey);
        tabs.pets.setSkin(t === 'pets' ? SKIN.orange : SKIN.grey);
        const inner = t === 'upgrades' ? buildUpgrades() : buildPets();
        refresh = () => { coinLabel.string = `${Save.data.coins}`; inner(); };
        refresh();
    };
    show(tab);

    const go = button(p, 'LAUNCH!', 320, 100, SKIN.green, act.launch);
    go.node.setPosition(0, -H / 2 + 10, 0);
    const home = button(p, '◀ MENU', 200, 76, SKIN.grey, act.menu);
    home.label.fontSize = 28;
    home.node.setPosition(W / 2 - 130, -H / 2 + 10, 0);
    // 金币礼包（激励广告）：钱不够买任何一个升级时显示，补足差额
    const cheapest = () => Math.min(...UPGRADES.filter((u) => Save.data.levels[u.id] < u.max).map((u) => priceOf(u.id, Save.data.levels[u.id])));
    const fc = button(p, '\u25B6 FREE COINS', 260, 76, SKIN.orange, async () => {
        const got = await act.freeCoins();
        if (got > 0) { refresh(); fc.node.active = false; }
    });
    fc.label.fontSize = 26;
    fc.node.setPosition(-W / 2 + 160, -H / 2 + 10, 0);
    fc.node.active = Save.data.coins < cheapest();
    return root;
}
