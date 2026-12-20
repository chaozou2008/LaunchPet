import {
    _decorator, Camera, Canvas, Color, Component, director, Director, DirectionalLight, EventKeyboard, game, Game as CCGame,
    input, Input, KeyCode, Layers, Node, profiler, ResolutionPolicy, screen, UITransform, Vec3, Vec4, view,
} from 'cc';
import { DEBUG } from 'cc/env';
import { Sfx } from './audio/Sfx';
import { Ads, Platform } from './platform';
import { ECONOMY, LAUNCH, MAP_ORDER, MapDef, MapId, MAPS, PETS, UpgradeId, UPGRADES } from './config/balance';
import { initArt, loadTexture, node3d } from './game/Art';
import { Backdrop } from './game/Backdrop';
import { CameraRig, FOV } from './game/CameraRig';
import { Course } from './game/Course';
import { Dust, SpeedLines, Trail } from './game/Fx';
import { GameState } from './game/GameState';
import { Launcher } from './game/Launcher';
import { Pet } from './game/Pet';
import { PetPhysics } from './game/PetPhysics';
import { priceOf, RunStats, statsFor } from './game/Stats';
import { World } from './game/World';
import { Save } from './save/SaveData';
import { Hud } from './ui/Hud';
import { menuScreen, resultScreen, shopScreen, ShopTab } from './ui/Screens';
import { mk } from './ui/UiFactory';

// 入口：场景里不放任何东西（assets/scene/main.scene 是空场景），场景加载完后由这里用代码创建全部内容。
// 不需要在编辑器里挂脚本：模块加载时监听 EVENT_AFTER_SCENE_LAUNCH 自己启动（做法同 CoinExorcist）。

const { ccclass } = _decorator;

class LaunchPet {
    private state = GameState.Menu;
    private map!: MapDef;
    private worldRoot!: Node;
    private light!: DirectionalLight;
    private physics = new PetPhysics();
    private stats!: RunStats;
    private rig!: CameraRig;
    private backdrop!: Backdrop;
    private world!: World;
    private course!: Course;
    private mapLoading = false;
    private launcher!: Launcher;
    private pet!: Pet;
    private hud!: Hud;
    private trail!: Trail;
    private dust!: Dust;
    private speedLines!: SpeedLines;
    private overlay!: Node;
    private screen: Node | null = null;
    private holding = false;
    private time = 0;
    private runCoins = 0;   // 本局拾取的金币
    private tmp = new Vec3();
    private tmp2 = new Vec3();
    private recordHit = false;   // 本局已经越过最佳纪录
    private playedOnce = false;  // 本次打开游戏后玩过至少一局：之后从菜单开局也先走插屏（和 LAUNCH 一致）
    private freeRocket = false;  // 看广告换来的下一局免费火箭（3 级）
    private slow = 0;            // 破纪录慢动作剩余时间

    async start() {
        await initArt();
        await Platform.init();
        Save.load();
        const win = screen.windowSize;
        const portrait = win.height > win.width;
        view.setDesignResolutionSize(portrait ? 720 : 1280, portrait ? 1280 : 720,
            portrait ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.FIXED_HEIGHT);
        const vis = view.getVisibleSize();
        const scene = director.getScene()!;
        profiler.hideStats();

        // 灯光：暖色主光从镜头左上前方打过来（主角正面受光）；阴影用贴片（Art.blobShadow），不开实时阴影
        const sun = node3d('Sun', scene);
        sun.setPosition(-1, 1.3, 1.1);
        sun.lookAt(Vec3.ZERO);
        const light = sun.addComponent(DirectionalLight);
        light.color = new Color(255, 244, 226, 255);
        scene.globals.shadows.enabled = false;
        const amb = scene.globals.ambient;
        amb.skyColor = new Vec4(0.59, 0.78, 1, 1);
        amb.groundAlbedo = new Vec4(0.47, 0.63, 0.35, 1);

        const worldRoot = node3d('WorldRoot', scene);
        this.rig = new CameraRig(worldRoot);
        this.rig.portraitBoost = portrait ? 1.7 : 1;
        void this.rig.enablePostProcess();
        this.worldRoot = worldRoot;
        this.light = light;
        this.backdrop = new Backdrop(this.rig.node, FOV);
        await this.applyMap(Save.data.map);
        this.launcher = new Launcher(worldRoot);
        this.trail = new Trail(worldRoot);
        this.dust = new Dust(worldRoot, await loadTexture('textures/dot'));
        this.pet = new Pet(worldRoot);
        this.physics.onStep = (ph) => this.course.check(ph);

        // UI：Canvas + 正交 UI 相机（只画 UI_2D 层，叠在 3D 画面上）
        const canvasNode = mk('Canvas', null, vis.width, vis.height);
        scene.addChild(canvasNode);
        const uiCamNode = new Node('UICamera');
        uiCamNode.layer = Layers.Enum.UI_2D;
        canvasNode.addChild(uiCamNode);
        uiCamNode.setPosition(0, 0, 1000);
        const uiCam = uiCamNode.addComponent(Camera);
        uiCam.projection = Camera.ProjectionType.ORTHO;
        uiCam.priority = 1;
        uiCam.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        uiCam.visibility = Layers.Enum.UI_2D;
        uiCam.near = 1;
        uiCam.far = 2000;
        const canvas = canvasNode.addComponent(Canvas);
        canvas.cameraComponent = uiCam;
        canvas.alignCanvasWithScreen = true;
        this.speedLines = new SpeedLines(canvasNode);
        this.hud = new Hud(canvasNode, vis.width, vis.height);
        this.overlay = mk('Overlay', canvasNode, vis.width, vis.height);
        await Sfx.init(scene);

        this.hud.setBest(Save.data.best);
        this.hud.setCoins(Save.data.coins);
        this.resetScene();
        this.showMenu();

        // 输入：触摸、鼠标、空格都走 press / release；holding 标记保证同一次按下只处理一次。
        // 界面按钮自己处理点击；这里只在 Aim（开始蓄力）和 Flight（滑翔 / 火箭）时响应。
        input.on(Input.EventType.TOUCH_START, () => this.press());
        input.on(Input.EventType.TOUCH_END, () => this.release());
        input.on(Input.EventType.TOUCH_CANCEL, () => this.release());
        input.on(Input.EventType.MOUSE_DOWN, () => this.press());
        input.on(Input.EventType.MOUSE_UP, () => this.release());
        input.on(Input.EventType.KEY_DOWN, (e: EventKeyboard) => { if (e.keyCode === KeyCode.SPACE) this.press(); });
        input.on(Input.EventType.KEY_UP, (e: EventKeyboard) => { if (e.keyCode === KeyCode.SPACE) this.release(); });
        // 切到后台（切标签页、接电话）：松开按键、暂停、静音；回来时恢复（广告期间由 Ads 自己管理）
        game.on(CCGame.EVENT_HIDE, () => {
            this.release();
            if (Ads.busy) return;
            director.pause();
            Sfx.suspend(true);
        });
        game.on(CCGame.EVENT_SHOW, () => {
            if (Ads.busy) return;
            director.resume();
            Sfx.suspend(false);
        });

        // 每帧更新：挂一个组件拿到 update(dt)
        scene.addChild(new Node('Loop'));
        scene.getChildByName('Loop')!.addComponent(GameLoop).game = this;

        // 运行时创建的相机：组件上的 visibility 没同步到底层相机，搭完后再设一次才生效（CoinExorcist 踩过）
        const reapply = () => {
            uiCam.visibility = 0; uiCam.visibility = Layers.Enum.UI_2D;
            this.rig.cam.visibility = 0; this.rig.cam.visibility = Layers.Enum.DEFAULT;
        };
        reapply();
        director.once(Director.EVENT_AFTER_DRAW, reapply);
        Platform.loadingFinished();
        console.log(`[boot] ready, platform=${Platform.name}`);

        // 调试 / 自动测试接口（无头 Chrome 用 tools/web/cdp.mjs 调用）。只在调试包里有，发布包不暴露（防刷金币）
        if (DEBUG) this.installDebugApi();
    }

    private installDebugApi() {
        const g = this;
        (globalThis as any).__lp = {
            press: () => g.press(),
            release: () => g.release(),
            play: () => g.toAim(),
            shop: (tab?: ShopTab) => g.showShop(tab),
            buyPet: (id: string) => g.buyPet(id),
            pick: (id: string) => g.selectPet(id),
            buy: (id: UpgradeId) => g.buy(id),
            addCoins: (n: number) => { Save.data.coins += n; Save.save(); g.hud.setCoins(Save.data.coins); },
            resetSave: () => { Save.reset(); g.hud.setCoins(0); g.hud.setBest(0); },
            get state() { return g.state; },
            get x() { return g.physics.x; },
            get angle() { return g.launcher.angle; },
            get best() { return Save.data.best; },
            get coins() { return Save.data.coins; },
            get runCoins() { return g.runCoins; },
            get save() { return JSON.parse(JSON.stringify(Save.data)); },
            get map() { return g.map.id; },
            setBest: (m: number) => { Save.data.best = m; Save.save(); g.hud.setBest(m); },
            switchMap: (id: MapId) => g.switchMap(id),
            /** 游戏加速（数值模拟用）：director 的时间缩放 */
            speed: (k: number) => director.getScheduler().setTimeScale(k),
        };
    }

    // ---------- 地图 ----------

    /** 搭建某张地图的地面、装饰、背景、道具，并设置地面摩擦和光色 */
    private async applyMap(id: MapId) {
        const m = MAPS[id];
        this.map = m;
        this.world?.root.destroy();
        this.mapLoading = true;
        this.course?.root.destroy();
        this.backdrop.clear();
        await this.backdrop.load(m.backdrop);
        this.world = new World(this.worldRoot, await loadTexture(m.ground), m);
        this.course = new Course(this.worldRoot, m);
        await this.course.load();
        this.mapLoading = false;
        this.physics.rollFriction = m.rollFriction;
        this.physics.bounceFriction = m.bounceFriction;
        this.rig.cam.clearColor = new Color().fromHEX(m.sky);
        this.light.color = new Color().fromHEX(m.sun);
    }

    private async switchMap(id: MapId) {
        if (this.mapLoading || id === this.map.id || Save.data.best < MAPS[id].unlock) return;
        this.closeScreen();   // 加载期间不留按钮（防止加载到一半点 PLAY）
        Save.data.map = id;
        Save.save();
        await this.applyMap(id);
        this.resetScene();
        this.showMenu();
    }

    // ---------- 界面切换 ----------

    private closeScreen() {
        this.screen?.destroy();
        this.screen = null;
    }

    private showMenu() {
        this.state = GameState.Menu;
        Platform.gameplayStop();
        this.hud.setHint('');
        this.closeScreen();
        this.hud.setSoundButton(true);
        this.screen = menuScreen(this.overlay, () => { if (this.playedOnce) void this.nextRun(); else this.toAim(); }, () => this.showShop('upgrades'), {
            maps: MAP_ORDER.map((id) => ({ id, name: MAPS[id].name, unlock: MAPS[id].unlock, locked: Save.data.best < MAPS[id].unlock })),
            current: this.map.id,
            onPick: (id) => { void this.switchMap(id); },
        });
    }

    /** 从结算 / 商店回主界面：宠物放回弹弓，菜单里可以换地图 */
    private toMenu() {
        if (Ads.busy) return;
        this.resetScene();
        this.showMenu();
    }

    private showShop(tab: ShopTab = 'upgrades') {
        this.state = GameState.Shop;
        Platform.gameplayStop();
        this.hud.setHint('');
        this.closeScreen();
        this.hud.setSoundButton(true);
        this.screen = shopScreen(this.overlay, tab, {
            buyUpgrade: (id) => this.buy(id),
            buyPet: (id) => this.buyPet(id),
            selectPet: (id) => this.selectPet(id),
            launch: () => { void this.nextRun(); },
            menu: () => this.toMenu(),
            freeCoins: async () => {
                const need = Math.min(...UPGRADES.filter((u) => Save.data.levels[u.id] < u.max).map((u) => priceOf(u.id, Save.data.levels[u.id])));
                const gift = Math.max(30, need - Save.data.coins);
                if (!(await Ads.rewarded())) return 0;
                Save.data.coins += gift;
                Save.save();
                this.hud.setCoins(Save.data.coins);
                Sfx.play('buy');
                return gift;
            },
            adPet: async (id) => {
                if (!(await Ads.rewarded())) return false;
                if (Save.data.pets.indexOf(id) < 0) Save.data.pets.push(id);
                Save.save();
                Sfx.play('buy');
                return true;
            },
        });
    }

    private buyPet(id: string): boolean {
        const pet = PETS.find((p) => p.id === id);
        if (!pet || (Save.data.pets.indexOf(id) >= 0) || Save.data.coins < pet.price) return false;
        Save.data.coins -= pet.price;
        Save.data.pets.push(id);
        Save.save();
        this.hud.setCoins(Save.data.coins);
        Sfx.play('buy');
        return true;
    }

    /** 换宠物：存档并马上换掉弹弓上的模型（商店背后就能看到） */
    private selectPet(id: string) {
        if (!(Save.data.pets.indexOf(id) >= 0)) return;
        Save.data.pet = id;
        Save.save();
        void this.pet.setModel(id);
    }

    private buy(id: UpgradeId): boolean {
        const u = UPGRADES.find((x) => x.id === id)!;
        const lv = Save.data.levels[id];
        if (lv >= u.max) return false;
        const cost = priceOf(id, lv);
        if (Save.data.coins < cost) return false;
        Save.data.coins -= cost;
        Save.data.levels[id] = lv + 1;
        Save.save();
        this.hud.setCoins(Save.data.coins);
        Sfx.play('buy');
        return true;
    }

    /** 从结算 / 商店开始下一局：先放插屏广告（Poki 自己控制频率，可能直接返回） */
    private async nextRun() {
        if (Ads.busy) return;
        this.closeScreen();
        await Ads.interstitial();
        this.toAim();
    }

    /** 回到弹弓前（新的一局） */
    private toAim() {
        this.closeScreen();
        this.resetScene();
        this.state = GameState.Aim;
        this.hud.setSoundButton(false);
        this.hud.setHint('HOLD TO AIM');
    }

    private resetScene() {
        this.stats = statsFor(Save.data.levels);
        if (this.freeRocket) {
            const lv = { ...Save.data.levels, rocket: Math.max(3, Save.data.levels.rocket) };
            this.stats.rocketFuel = statsFor(lv).rocketFuel;
        }
        this.physics.applyStats(this.stats);
        this.physics.reset(LAUNCH.pouch.x, LAUNCH.pouch.y);
        this.course.magnet = this.stats.magnet;
        void this.pet.setModel(Save.data.pet);
        this.course.attract = false;
        this.recordHit = false;
        this.slow = 0;
        this.pet.setRocket(this.stats.rocketFuel > 0);
        this.pet.showGlider(false);
        Sfx.setLoop(false);
        this.course.reset(Save.data.runs * 7919 + 17);
        this.runCoins = 0;
        this.pet.resetPose();
        this.pet.setPosition(LAUNCH.pouch.x, LAUNCH.pouch.y);
        this.rig.snap(LAUNCH.pouch.x, LAUNCH.pouch.y);
        this.world.update(LAUNCH.pouch.x);
        this.backdrop.update(this.rig.node.position.x);
        this.launcher.showAim(false);
        this.hud.setDistance(0);
        this.hud.setCoins(Save.data.coins);
        this.trail.reset();
    }

    // ---------- 输入 ----------

    private press() {
        if (this.holding) return;
        this.holding = true;
        Sfx.unlock();
        if (this.state === GameState.Aim) {
            this.state = GameState.Charging;
            Sfx.play('stretch', 0.6);
            this.launcher.beginCharge();
            this.hud.setHint('');
        } else if (this.state === GameState.Flight) {
            this.physics.holding = true;
        }
    }

    private release() {
        if (!this.holding) return;
        this.holding = false;
        this.physics.holding = false;
        if (this.state !== GameState.Charging) return;
        this.state = GameState.Flight;
        const p = this.pet.root.position;
        this.physics.reset(p.x, p.y);
        this.physics.applyStats(this.stats);
        this.physics.launch(this.stats.speed, this.launcher.angle);
        this.freeRocket = false;   // 免费火箭只管一局
        Platform.gameplayStart();
        this.launcher.release();
        this.course.attract = true;
        Sfx.play('launch');
        this.hud.setHint(this.stats.rocketFuel > 0 ? 'HOLD TO BOOST' : this.stats.gliderTime > 0 ? 'HOLD TO GLIDE' : '');
    }

    // ---------- 每帧 ----------

    tick(dt: number) {
        this.time += dt;
        if (this.state === GameState.Charging) {
            this.launcher.updateCharge(dt, this.tmp);
            this.pet.setPosition(this.tmp.x, this.tmp.y);
        } else if (this.state === GameState.Flight) {
            this.flight(dt);
        }
        if (this.backdrop) this.backdrop.update(this.rig.node.position.x);
        // 换地图时旧道具层已销毁、新的还在加载：这期间不更新（否则旋转金币时访问已销毁的节点报错）
        if (!this.mapLoading) this.course?.update(this.physics.x, dt, this.physics.y);
        this.hud?.update(dt);
        this.trail?.update(dt);
        this.dust?.update(dt);
        this.speedLines?.update(this.state === GameState.Flight ? this.physics.speed : 0, dt);
    }

    private flight(dt: number) {
        const ph = this.physics;
        // 破纪录慢动作：越过最佳纪录的瞬间放慢 0.6 秒
        let pdt = dt;
        if (this.slow > 0) {
            this.slow -= dt;
            pdt = dt * 0.3;
            if (this.slow <= 0) this.hud.setHint('');
        }
        if (ph.update(pdt)) {
            this.pet.bounce(ph.lastImpact);
            this.dust.burst(ph.x, ph.lastImpact);
            Sfx.play('land', Math.min(1, 0.3 + ph.lastImpact / 20));
        }
        this.handleEvents();
        Sfx.setLoop(ph.thrusting);
        if (ph.thrusting) {
            this.pet.nozzle(this.tmp2);
            this.dust.pop(this.tmp2.x, this.tmp2.y, 3, '#ff9a2a', 0.7, 2.5, 0.35, true);
            this.dust.pop(this.tmp2.x + 0.2, this.tmp2.y, 1, '#fff0a0', 0.45, 1, 0.15);
        }
        this.pet.showGlider(ph.gliding);
        if (!ph.rolling) this.trail.emit(ph.x, ph.y);
        if (this.hud && (this.stats.rocketFuel > 0 || this.stats.gliderTime > 0)) {
            const left = this.stats.rocketFuel > 0 ? ph.fuelLeft : ph.gliderLeft;
            if (left <= 0) this.hud.setHint('');
        }
        this.pet.setPosition(ph.x, ph.y);
        const tilt = Math.atan2(ph.vy, Math.max(1, ph.vx)) * 180 / Math.PI * 0.4;
        this.pet.roll(ph.vx, pdt, ph.gliding || ph.thrusting ? tilt : null);
        const meters = Math.max(0, ph.x - LAUNCH.pouch.x);
        if (!this.recordHit && Save.data.best > 20 && meters > Save.data.best) {
            this.recordHit = true;
            this.slow = 0.6;
            Sfx.play('record');
            this.hud.setHint('NEW RECORD!');
        }
        this.hud.setDistance(meters);
        this.hud.setCoins(Save.data.coins + this.runCoins);
        this.rig.follow(ph.x, ph.y, ph.speed, dt);
        this.world.update(this.rig.node.position.x);
        if (ph.stopped) this.finish(meters);
    }

    /** 道具碰撞产生的事件 → 特效和金币 */
    private handleEvents() {
        for (const e of this.course.events) {
            switch (e.kind) {
                case 'coin': {
                    this.runCoins += ECONOMY.pickupValue;
                    this.dust.pop(e.x, e.y, 5, '#ffd43b', 0.35, 4, 0.35);
                    Sfx.play('coin', 0.6, 0.05);
                    this.tmp2.set(e.x, e.y + 0.6, 0);
                    this.rig.cam.convertToUINode(this.tmp2, this.hud.root, this.tmp2);
                    this.hud.popText(this.tmp2.x, this.tmp2.y, '+' + ECONOMY.pickupValue);
                    break;
                }
                case 'mushroom':
                case 'trampoline':
                    this.pet.bounce(12);
                    this.dust.pop(e.x, e.y, 8, '#ffffff', 0.5, 5, 0.4);
                    Sfx.play(e.kind === 'mushroom' ? 'bounce' : 'trampoline');
                    break;
                case 'ring':
                    this.dust.pop(e.x, e.y, 12, '#ffe066', 0.45, 7, 0.45);
                    Sfx.play('ring');
                    this.rig.shake(0.25);
                    break;
                case 'rock':
                case 'cactus':
                    this.pet.bounce(16);
                    this.dust.pop(e.x, e.y, 8, '#d9c7a0', 0.6, 4, 0.5, true);
                    Sfx.play('thud');
                    this.rig.shake(0.6);
                    break;
            }
        }
        this.course.events.length = 0;
    }

    private finish(meters: number) {
        this.playedOnce = true;
        this.state = GameState.Result;
        Platform.gameplayStop();
        this.holding = false;
        this.physics.holding = false;
        this.course.attract = false;
        this.pet.settle();
        this.pet.showGlider(false);
        Sfx.setLoop(false);
        this.hud.setHint('');
        const newBest = meters > Save.data.best;
        const unlocked = MAP_ORDER.filter((id) => Save.data.best < MAPS[id].unlock && meters >= MAPS[id].unlock).map((id) => MAPS[id].name);
        const distanceCoins = Math.floor(meters * ECONOMY.coinsPerMeter);
        const pickupCoins = this.runCoins;
        const bonus = newBest && Save.data.runs > 0 ? Math.floor((distanceCoins + pickupCoins) * ECONOMY.recordBonus) : 0;
        Save.data.coins += distanceCoins + pickupCoins + bonus;
        Save.data.runs += 1;
        if (newBest) Save.data.best = meters;
        Save.save();
        this.hud.setBest(Save.data.best);
        this.hud.setCoins(Save.data.coins);
        // 停下后稍等一下再弹结算面板，让玩家看清停在哪里
        const id = setTimeout(() => {
            if (this.state !== GameState.Result) return;
            this.closeScreen();
            this.hud.setSoundButton(true);
            this.screen = resultScreen(this.overlay, { meters, distanceCoins, pickupCoins, bonus, newBest, unlocked: unlocked[0] },
                () => this.showShop(), () => { void this.nextRun(); }, () => this.toMenu(), {
                    double: async () => {
                        if (!(await Ads.rewarded())) return false;
                        Save.data.coins += distanceCoins + pickupCoins + bonus;
                        Save.save();
                        this.hud.setCoins(Save.data.coins);
                        Sfx.play('buy');
                        return true;
                    },
                    freeRocket: Save.data.levels.rocket > 0 ? undefined : async () => {
                        if (!(await Ads.rewarded())) return false;
                        this.freeRocket = true;
                        return true;
                    },
                });
        }, 650);
        void id;
    }
}

@ccclass('GameLoop')
class GameLoop extends Component {
    game: LaunchPet | null = null;
    update(dt: number) { this.game?.tick(dt); }
}

let booted = false;
function boot() {
    if (booted || !director.getScene()) return;
    booted = true;
    new LaunchPet().start().catch((e) => console.error('[boot] failed', e));
}

director.once(Director.EVENT_AFTER_SCENE_LAUNCH, boot);
// 脚本晚于场景加载时（例如热重载）直接启动
if (director.getScene()) boot();

// 让这些类被引用，避免被构建裁剪
export const _keep = [UITransform, GameLoop];
