# Launch Pet · 给 Claude 的项目说明

Poki 网页小游戏《Launch Pet》（弹射萌宠）：按住蓄力、松开把萌宠从弹弓射出去，飞得越远金币越多，升级后再飞。
完整方案见 `DESIGN.md`（玩法、数值、变现、美术清单、5 个开发阶段）。

## 进度

- 阶段 1（原型）✅：弹弓蓄力 / 角度摆动 / 发射、自写物理、跟随相机、距离 HUD、最佳纪录存档。
- 画面样板 ✅（草原）：AI 手绘分层背景 + 手绘树木贴片 + 前景虚化 + 卡通材质 + 彩虹拖尾 / 烟尘 / 速度线 + 界面换皮。
- 阶段 2（完整循环）✅：开始界面 → 瞄准 → 飞行 → 结算面板（金币明细）→ 升级商店（6 项）→ 再来；
  每 50 米一段的程序化道具（蘑菇、蹦床、加速环、石头、仙人掌、金币串，`game/Course.ts` + `balance.ts` 的 `SEGMENTS`）；
  滑翔 / 火箭（飞行中按住）；存档 `save/SaveData.ts`（金币、最佳、局数、升级等级）。
  10 局自动试玩：83 → 约 170 米，8/10 局能买到升级（`temp/balance_run.js` 的做法）。
- 阶段 3 收尾 ✅：音效 + 背景音乐（`tools/synth_sfx.py` 程序合成 → `assets/resources/audio/*.mp3`，`audio/Sfx.ts`，
  首次点击后才出声，左下角声音开关只在菜单 / 结算 / 商店显示）；火箭背包 + 尾焰、滑翔伞（`gen_props.py` 的 glider）；
  金币磁吸 + "+1" 飘字；破纪录 0.6 秒慢动作；撞障碍震屏。
- 宠物 ✅：商店 PETS 标签（`balance.ts` 的 `PETS`，金币解锁、选择存档），头像由 `tools/blender/render_icons.py` 渲染到 `textures/pets/`；
  开始界面有 SHOP 按钮。
- 阶段 4 ✅：雪山地图（1000 m 解锁，`balance.ts` 的 `MAPS`；太空地图按决定不做）、竖屏布局、切后台暂停；
  海滩地图（2000 m 解锁，满级约能飞 2000–2500 m，所以不能更远；沙堡障碍 `gen_props.py -- sandcastle`，沙地贴图做成无缝 + 普通重复 `groundSeamless`）；
  结算 / 商店有 ◀ MENU 回主界面（换地图在主界面）；
  数值用 `node tools/sim/sim.mjs [局数] [玩家数] [--log]`（纯逻辑模拟，2 秒出结果）：第 1 局约 78 m、每局约 26 s、中位数第 21 局到 1000 m。
- 阶段 5 ✅：平台层 `platform/`（Poki / Mock，SDK 在 `build-templates/web-mobile/index.html` 加载，`?mock` 强制 Mock）；
  广告：开下一局前插屏、结算 x2 金币 / 免费火箭、商店金币礼包、看广告解锁宠物（`platform/index.ts` 的 `Ads` 负责静音 + 暂停）；
  包体：首次下载 6.8 MB（gzip 约 3.1 MB），`tools/compress_textures.py`（调色板 PNG）、宠物贴图 1024、BGM 异步加载。
- 上线素材：封面 5 版 `art/cover/`（`tools/gen_cover.py`），截图 `art/store/`，英文简介 `art/store/description.md`，
  上传包 `dist/launch-pet-web-<日期>.zip`（`bash tools/build.sh web-mobile false` 后打包）。
- 源码在 GitHub `chaozou2008/LaunchPet`（公开仓库，`main`）；试玩网页 https://chaozou2008.github.io/LaunchPet/ （`gh-pages` 分支，`bash tools/deploy_pages.sh` 更新，先构建发布包）。
- 待人工：手机真机测帧率和手感、试听音效、部署（itch.io / Cloudflare Pages 需要登录）、Poki Playtesting 提交。

## 和 DESIGN.md 不同的地方（以这里为准）

- **完全不用编辑器**（做法同 `D:/WorkPlace/CoinExorcist`）：`assets/scene/main.scene` 是手写的空场景，
  `assets/scripts/Boot.ts` 在模块加载时监听 `EVENT_AFTER_SCENE_LAUNCH` 自启动，不需要 GameRoot 节点和挂脚本。
- 项目根目录就是 Cocos 项目（不是 `launch-pet/` 子目录）。
- 纯色材质不能 `new Material().initialize({ effectName: 'builtin-standard' })`（命令行构建的包里 effect 没加载，报 `localSetLayout` undefined），
  要用 `game/Art.ts` 的 `colorMat()`：复制 GLB 导入的材质 `models/coin/M_gold` 再改颜色。
- GLB 放 `assets/resources/models/`，预制体路径是 `models/<name>/<name>`（`loadModel()` 已处理，缺失返回 null 用占位体）。

## 画面风格（样板已定，按这个做后续地图）

- 背景 / 装饰全部是 AI 手绘（Seedream），3D 模型只用于主角、弹弓、道具：
  - 背景层：`tools/gen_bg.py` 生成 → `tools/prep_bg.py` 裁成 2:1、抠洋红 → `textures/bg_far.jpg`、`bg_mid.png`；前景虚化草丛 `bg_fg.png`。
    `game/Backdrop.ts`：挂在相机下的平面，镜像重复 + 滚动 UV 做视差，配置在 `balance.ts` 的 `BACKDROP`。
  - 树 / 灌木 / 图标：`tools/gen_art.py` 生成（洋红底）→ `tools/cut_sprites.py` 按背景色距离抠图、按空行空列切开 → `textures/sprites/*.png`，
    `Art.billboard()` 立在地面上（alpha 测试，不用排序）。粉色花和洋红太接近会半透明，`bush_1/3` 不用。
  - 草地：`textures/grass.jpg`（gen_bg.py grass_a），卡通材质 + 镜像重复。
- 材质：`Art.toonMat()` 卡通（两档明暗、暗部偏冷、细描边）；宠物用 `soft`（贴图里已烘焙光影）。阴影用 `Art.blobShadow()` 贴片。
- 特效 `game/Fx.ts`：彩虹拖尾、落地烟尘、速度线（UI Graphics）。界面：奶油色胶囊（Graphics 画）+ AI 金币图标 + Arial Black。

## 踩过的坑（都在代码注释里）

- effect 只有被材质资源依赖才会打包：`assets/resources/materials/*.mtl` 是手写的载体材质（toon / unlit / pp_*），启动时加载再用它们的 effectAsset 建材质。
- 管线在 gamma 空间着色：材质颜色直接用 sRGB 值；GLB 导入的颜色是线性值，要转回 sRGB（`Art.toToon`）。
- 内置 quad 的 V 方向和图片相反：背景 / 贴片的 tilingOffset 用 (x, -1, ox, 1)。
- 后处理（BuiltinPipelineSettings）在当前配置下不可用：FXAA 让 3D 全黑，泛光报 BloomTex0_0 —— 默认关闭（网址带 `?pp` 才试），待排查。

## 代码结构

- `Boot.ts` 入口和状态机；`config/balance.ts` 全部数值；`game/PetPhysics.ts` 纯逻辑物理（可脱离引擎模拟）；
  `game/Launcher.ts` 弹弓；`game/Pet.ts` 主角表现；`game/World.ts` 地面 / 装饰；`game/CameraRig.ts`；`game/Art.ts` 材质 / 几何体 / 模型加载；
  `game/CourseLogic.ts` 道具生成 / 碰撞（纯逻辑，模拟共用）、`game/Course.ts` 道具表现；`platform/` 平台和广告；`game/Stats.ts` 升级 → 属性和价格；`save/SaveData.ts`；
  `ui/UiFactory.ts`（`mk` / `label` / `pin` / `setText`）、`ui/Widgets.ts`（面板 / 按钮）、`ui/Screens.ts`（开始 / 结算 / 商店）、`ui/Hud.ts`。
- 3D 物体在 DEFAULT 层（透视主相机），UI 在 UI_2D 层（正交 UI 相机，priority 1）。运行时建的相机要在搭完后重设一次 visibility（见 Boot.ts）。
- 调试接口 `window.__lp`（只在调试包 `build.sh web-mobile true` 里有，发布包没有；自动测试前先构建调试包）：`press()` / `release()` / `play()` / `shop(tab)` / `buy(id)` / `buyPet(id)` / `pick(id)` / `addCoins(n)` /
  `setBest(m)` / `switchMap(id)` / `speed(k)` / `resetSave()`，
  只读 `state` / `x` / `angle` / `best` / `coins` / `runCoins` / `save`。

## 常用命令（Git Bash，项目根目录）

```bash
bash tools/build.sh web-mobile true      # 构建网页版（调试）；false 为发布包。首次约 1 分钟
# 类型检查：只能用 Cocos 自带的 tsc
node /c/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript/bin/tsc --noEmit --skipLibCheck -p . | grep ^assets/
python tools/web/serve.py                # 预览 http://127.0.0.1:8767/build/web-mobile/index.html（禁缓存）
node tools/web/cdp.mjs start|eval|shot|reload|stop   # 无头 Chrome（1280x720，静音，端口 9334）
node tools/web/logs.mjs 6 "error|exception"          # 重载页面并抓控制台报错
node tools/web/cdp.mjs click <x> <y>                  # 点击视口坐标（测按钮 / 广告）
node tools/web/loadsize.mjs                           # 首次加载下载量（含 gzip 估算），先 build 发布包
node tools/sim/sim.mjs 40 100                         # 数值模拟（改 balance.ts 后跑；输出雪山 / 海滩解锁局数）
WINDOW=1304,819 node tools/web/cdp.mjs start          # 视口正好 1280x720（截商店图）；WINDOW=540,960 测竖屏
```

自动试玩一局：
```bash
node tools/web/cdp.mjs eval "(async()=>{__lp.press(); await new Promise(r=>setTimeout(r,420)); __lp.release(); for(let i=0;i<40&&__lp.state!=='result';i++) await new Promise(r=>setTimeout(r,250)); return {x:__lp.x}})()"
```

## 美术流程

完整说明（Tripo3D、火山引擎 Seedream 的账号、参数、提示词、后处理）见 `docs/ART_PIPELINE.md`。

- 道具 / 装饰：`tools/blender/gen_props.py`（Blender 5.3：`"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --factory-startup --python ...`），
  输出 `art/models/*.glb` 和 `art/preview/props_preview.png`；只生成某几个：命令末尾加 `-- sandcastle snowman`（不重渲预览图）。
- 新地图素材：`gen_bg.py far_x mid_x x_ground` + `gen_art.py fg_x ...` → `prep_bg.py ... _x` → `cut_sprites.py`
  （它会重新输出全部旧贴片，跑完 `git checkout` 还原旧的再 `compress_textures.py`）。
- 萌宠：Tripo Studio 网页生成（studio.tripo3d.ai，H3.5、面数 5000、2K 纹理、关 PBR，约 55 积分 / 个），导出 GLB 到 `art/tripo_raw/`，
  再跑 `tools/blender/normalize_tripo.py`（最长边 1 米、原点底部中心）→ `art/models/`。
  Tripo CLI（`tripo-cli`）已登录国际站，但开发者 API 积分和 Studio 积分是两套，API 余额为 0。
- 模型预览页：`art/viewer.html`（在 `art/` 下起 http 服务）。
- 复制到游戏：`cp art/models/*.glb assets/resources/models/`。
- 概念图：火山方舟 Seedream（key 在 `huoshanNewKey.txt`，不进 git，输出里不许打印 key）。

## 工作约定

- 用中文回复。只在用户要求时才 commit / push。
- 不要手改 `.meta`（命令行构建会自动生成）；不要提交 `library/ temp/ build/`、`art/tripo_raw/`、`concept/`、key 文件。
