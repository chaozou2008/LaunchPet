import { Camera, Color, js, Layers, Material, Node, resources, sys, Vec3 } from 'cc';
import { CAMERA } from '../config/balance';
import { node3d } from './Art';

export const FOV = 40;

/** 侧面跟随相机：看向主角前方，速度越快拉得越远。竖屏时额外拉远。 */
export class CameraRig {
    readonly node: Node;
    readonly cam: Camera;
    private pos = new Vec3();
    private look = new Vec3();
    private tmp = new Vec3();
    portraitBoost = 1;
    private shakeT = 0;
    private shakeAmp = 0;

    /** 撞击震屏 */
    shake(amount: number) {
        this.shakeAmp = this.shakeT > 0 ? Math.max(this.shakeAmp, amount) : amount;
        this.shakeT = 0.3;
    }
    /** 镜头基础距离；调试时网址带 ?cam=10 可临时覆盖，不用重新构建 */
    baseDistance = (() => {
        const m = typeof location !== 'undefined' ? /[?&]cam=([\d.]+)/.exec(location.search) : null;
        return m ? Number(m[1]) : CAMERA.distance;
    })();

    constructor(parent: Node) {
        this.node = node3d('MainCamera', parent);
        this.cam = this.node.addComponent(Camera);
        this.cam.projection = Camera.ProjectionType.PERSPECTIVE;
        this.cam.fov = FOV;
        this.cam.near = 0.5;
        this.cam.far = 400;
        this.cam.priority = 0;
        this.cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        this.cam.clearColor = new Color().fromHEX('#9fd4ff');
        this.cam.visibility = Layers.Enum.DEFAULT;
    }

    /**
     * 后处理：泛光（让高光、彩虹、金币有一点光晕）+ FXAA 抗锯齿。用引擎内置管线的 BuiltinPipelineSettings 组件，
     * 滤镜材质是手写的载体材质（materials/pp_*.mtl）。
     * 现状（3.8.8 + 本项目引擎配置）：开 FXAA 后 3D 画面全黑，泛光报 BloomTex0_0 找不到 —— 默认关闭，
     * 网址带 ?pp 才尝试启用，留待单独排查（可能要在 engine.json 打开 custom-pipeline-post-process 等模块）。
     */
    async enablePostProcess() {
        try {
            if (typeof location === 'undefined' || !location.search.includes('pp')) return;
            const Settings = js.getClassByName('BuiltinPipelineSettings') as any;
            if (!Settings) { console.warn('[cam] BuiltinPipelineSettings not available'); return; }
            const load = (p: string) => new Promise<Material | null>((r) => resources.load(p, Material, (e, m) => r(e ? null : m)));
            const [bloom, fxaa] = await Promise.all([load('materials/pp_bloom'), load('materials/pp_fxaa')]);
            const s = this.node.addComponent(Settings) as any;
            if (fxaa) { s.fxaaMaterial = fxaa; s.fxaaEnable = true; }
            // 泛光：3.8.8 这套配置下 Kawase / Mipmap 两种模式运行时都报 BloomTex0_0 找不到（踩过），暂时关闭，
            // 等以后单独排查（可能要开 custom-pipeline-post-process 模块）。网址带 ?bloom 可以试开。
            const tryBloom = typeof location !== 'undefined' && location.search.includes('bloom');
            if (bloom && tryBloom && !sys.isMobile) {
                // Kawase 模式在 3.8.8 运行时报 BloomTex0_0 找不到（踩过），用 Mipmap 模式
                s.mipmapBloomMaterial = bloom;
                s.bloomType = 1;          // MipmapFilter
                s.bloomThreshold = 0.82;
                s.bloomIntensity = 0.55;
                s.bloomIterations = 3;
                s.bloomEnable = true;
            }
        } catch (e) {
            console.warn('[cam] post process disabled', e);
        }
    }

    /** 立即对准（开局 / 重置时） */
    snap(x: number, y: number, speed = 0) {
        this.target(x, y, speed, this.pos, this.look);
        this.node.setPosition(this.pos);
        this.node.lookAt(this.look);
    }

    follow(x: number, y: number, speed: number, dt: number) {
        this.target(x, y, speed, this.tmp, this.look);
        const k = 1 - Math.exp(-CAMERA.smooth * dt);
        Vec3.lerp(this.pos, this.pos, this.tmp, k);
        this.node.setPosition(this.pos);
        if (this.shakeT > 0) {
            this.shakeT -= dt;
            const a = this.shakeAmp * Math.max(0, this.shakeT / 0.3);
            this.node.setPosition(this.pos.x + (Math.random() - 0.5) * a, this.pos.y + (Math.random() - 0.5) * a, this.pos.z);
        }
        this.node.lookAt(this.look);
    }

    /**
     * 镜头既要跟住主角，又要让地面一直留在画面下方（飞高了只看到天空会失去速度感）：
     * 看向点只跟一半的高度，飞得越高镜头拉得越远。
     */
    private target(x: number, y: number, speed: number, pos: Vec3, look: Vec3) {
        const h = Math.max(0, y);
        const dist = (this.baseDistance + speed * CAMERA.speedZoom + h * CAMERA.heightZoom) * this.portraitBoost;
        const lx = x + CAMERA.lead * (this.portraitBoost > 1 ? 0.35 : 1);   // 竖屏横向空间小，少往前看一点
        const ly = 1.8 + h * 0.72;
        look.set(lx, ly, 0);
        pos.set(lx, ly + CAMERA.height + dist * 0.04, dist);
    }
}
