import { Label, Node, resources, Sprite, SpriteFrame, tween, Vec3, view } from 'cc';
import { PETS, UpgradeId, UPGRADES } from '../config/balance';
import { priceOf } from '../game/Stats';
import { Save } from '../save/SaveData';
import { label, mk } from './UiFactory';
import { button, dim, panel, popIn, SKIN, UI } from './Widgets';

function coinIcon(parent: Node, size: number): Node {
    const n = mk('coin', parent, size, size);
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    resources.load('textures/sprites/coin_0/spriteFrame', SpriteFrame, (e, f) => { if (!e) sp.spriteFrame = f; });
    return n;
}

/** 开始界面：标题 + PLAY。背景就是游戏画面本身（弹弓和主角）。 */
export function menuScreen(parent: Node, onPlay: () => void, onShop: () => void): Node {
    const vis = view.getVisibleSize();
    const root = mk('Menu', parent, vis.width, vis.height);
    const title = label(root, 'LAUNCH PET', 120, '#ffe9a8', { outline: UI.brown, outlineWidth: 12 });
    title.node.setPosition(0, vis.height * 0.22, 0);
    tween(title.node).repeatForever(tween(title.node).to(1.2, { position: new Vec3(0, vis.height * 0.22 + 10, 0) }, { easing: 'sineInOut' })
        .to(1.2, { position: new Vec3(0, vis.height * 0.22, 0) }, { easing: 'sineInOut' })).start();
    const sub = label(root, 'Fling your pet as far as you can!', 34, '#ffffff', { outline: UI.brown, outlineWidth: 5 });
    sub.node.setPosition(0, vis.height * 0.22 - 90, 0);
    const play = button(root, 'PLAY', 300, 110, SKIN.green, onPlay);
    play.node.setPosition(vis.width * 0.18, -vis.height * 0.18, 0);
    tween(play.node).repeatForever(tween(play.node).to(0.6, { scale: new Vec3(1.06, 1.06, 1) }).to(0.6, { scale: Vec3.ONE })).start();
    const shop = button(root, 'SHOP', 220, 84, SKIN.orange, onShop);
    shop.node.setPosition(vis.width * 0.18, -vis.height * 0.18 - 115, 0);
    return root;
}

export interface ResultInfo { meters: number; distanceCoins: number; pickupCoins: number; bonus: number; newBest: boolean }

/** 结算面板：距离、金币明细（数字滚动）、UPGRADE / LAUNCH 两个按钮 */
export function resultScreen(parent: Node, r: ResultInfo, onShop: () => void, onLaunch: () => void): Node {
    const vis = view.getVisibleSize();
    const root = mk('Result', parent, vis.width, vis.height);
    dim(root, vis.width, vis.height, 70);
    const W = 620, H = 560;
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

    const shop = button(p, 'UPGRADE', 250, 92, SKIN.orange, onShop);
    shop.node.setPosition(-140, -H / 2 + 20, 0);
    const go = button(p, 'LAUNCH', 250, 92, SKIN.green, onLaunch);
    go.node.setPosition(140, -H / 2 + 20, 0);
    return root;
}

export type ShopTab = 'upgrades' | 'pets';

export interface ShopActions {
    buyUpgrade: (id: UpgradeId) => boolean;
    buyPet: (id: string) => boolean;
    selectPet: (id: string) => void;
    launch: () => void;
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
        tabs[id] = button(p, text, 230, 70, SKIN.grey, () => show(id));
        tabs[id].node.setPosition(-W / 2 + 140 + i * 250, H / 2 - 58, 0);
    });
    const coinBox = mk('coins', p, 10, 10);
    coinBox.setPosition(W / 2 - 170, H / 2 - 58, 0);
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
            const pb = priceButton(card, 150, 56, () => {
                const owned = (Save.data.pets.indexOf(pet.id) >= 0);
                if (owned) { act.selectPet(pet.id); bump(card); refresh(); }
                else if (act.buyPet(pet.id)) { act.selectPet(pet.id); bump(card); refresh(); }
                else shake(pb.btn.node);
            });
            pb.btn.node.setPosition(62, -30, 0);
            fns.push(() => {
                const owned = (Save.data.pets.indexOf(pet.id) >= 0);
                const using = Save.data.pet === pet.id;
                if (using) pb.set('USING', false, SKIN.orange);
                else if (owned) pb.set('PICK', false, SKIN.green);
                else pb.set(`${pet.price}`, true, Save.data.coins >= pet.price ? SKIN.green : SKIN.grey);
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
    return root;
}
