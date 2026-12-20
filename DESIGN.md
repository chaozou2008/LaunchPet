# Launch Pet 游戏开发方案

Dec 19, 2026 · @zouchao

## 项目目标与市场依据

一晚上做出一款可上架 Poki 的网页游戏《Launch Pet》（弹射萌宠），先用 Poki Playtesting 验证游玩时长，再迭代并正式提交，靠广告分成赚钱。

Poki 的收入完全来自广告：玩家从 Poki 站内进入时与开发者五五分，开发者自己带来的流量收入全归开发者。广告收入取决于游玩时长，所以设计目标是**让玩家多玩几局、多留几天**，而不是画面多精美。

2026 年 12 月 Poki 首页热门榜前列包括 Drift Boss、Stickman Hook、Monkey Mart、Blocky Blast Puzzle、Level Devil、Drive Mad、Slice Master、Blumgi 系列、Upgrade the Cars、Harvest Loop。它们的共同点：

| 规律 | 代表游戏 | 对本项目的要求 |
| --- | --- | --- |
| 一键或单指操作 | Drift Boss、Stickman Hook | 只用"按住蓄力、松开发射"，手机和电脑一致 |
| 长线升级或关卡 | Monkey Mart、Upgrade the Cars、Drive Mad | 每局拿金币，升级后飞得更远，解锁新地图 |
| 简单、可爱、鲜艳的画风 | Blumgi 系列、Drive Mad | 低多边形 3D，圆形主角，无骨骼动画 |
| 包体小、加载快 | 全部 | 首包控制在 5 MB 以内，3 秒内可玩 |
| 天然广告位 | 全部 | 局间插屏 + 激励广告（双倍金币等） |

## 玩法设计

玩家把一只圆滚滚的小动物从弹弓射出去，飞得越远金币越多，用金币升级后再飞，循环往复；每局 15–30 秒。

### 核心循环

1. **蓄力发射**：按住屏幕（或鼠标、空格）拉弓，松开发射。角度在 20°–70° 间随按住时长来回摆动，力度由升级决定。
2. **飞行**：主角是刚体球，受重力和空气阻力。空中点一下可触发已解锁的能力（滑翔、火箭冲刺），有次数或燃料限制。
3. **碰撞道具**：蘑菇弹跳垫（向上弹）、蹦床（大幅弹起）、加速环（水平加速）、金币串、障碍（石头、仙人掌，减速）。
4. **落地结算**：速度低于阈值后停止，显示距离、金币、是否破纪录。
5. **商店升级**：花金币升级，返回第 1 步。

### 升级项

| 升级 | 效果 | 等级上限 | 首级价格 | 价格增长 |
| --- | --- | --- | --- | --- |
| 弹弓力度 | 初速度 +8%/级 | 20 | 50 | ×1.35 |
| 流线外形 | 空气阻力 −5%/级 | 15 | 80 | ×1.4 |
| 弹性 | 弹跳保留速度 +4%/级 | 15 | 100 | ×1.4 |
| 滑翔翼 | 解锁后可滑翔，每级滑翔时间 +0.5 秒 | 10 | 300 | ×1.5 |
| 火箭 | 解锁后可冲刺，每级燃料 +20% | 10 | 800 | ×1.5 |
| 金币磁铁 | 吸附半径 +15%/级 | 10 | 200 | ×1.45 |

### 地图与目标

| 地图 | 解锁条件 | 特色 |
| --- | --- | --- |
| 草原 | 默认 | 蘑菇、蹦床、石头 |
| 雪山 | 单局达到 1,000 米 | 冰面滑行（摩擦小）、雪人障碍 |
| 太空 | 单局达到 5,000 米 | 低重力、陨石、星星加速 |

关卡按距离分段程序化生成（每 50 米一段，从预设片段池中随机拼接），无需手工摆关卡。

### 数值原则

- 第 1 局约 80 米，前 10 局每局都能买到至少一个升级，保证前期正反馈。
- 金币 ≈ 距离 ÷ 2 + 拾取金币；破纪录额外奖励。
- 目标：新玩家首次会话 ≥ 8 分钟，约 20 局后解锁雪山。
- 所有数值放在 `src/config/balance.ts`，便于试玩后调整。

### 皮肤

3–5 只小动物（仓鼠、小猫、企鹅、小猪、河豚），用金币或看广告解锁，纯外观。

## 变现设计

收入只来自 Poki SDK 的两种广告：局间插屏（commercialBreak）和玩家自愿观看的激励广告（rewardedBreak）。游戏内不放任何自有广告、外链或内购。

| 广告位 | 类型 | 触发时机 | 奖励 |
| --- | --- | --- | --- |
| 局间插屏 | commercialBreak | 结算后点"再来一局"时调用，SDK 自行控制频率 | 无 |
| 双倍金币 | rewardedBreak | 结算页按钮 | 本局金币 ×2 |
| 免费火箭 | rewardedBreak | 发射前按钮，未解锁火箭时显示 | 本局临时获得 3 级火箭 |
| 解锁皮肤 | rewardedBreak | 皮肤商店 | 指定皮肤 |
| 金币礼包 | rewardedBreak | 商店里钱不够买下一个升级时显示 | 补足差额的金币 |

### SDK 接入要点

- 复制 Cocos 默认的 web-mobile 网页模板到 `build-templates/web-mobile/index.html`，在里面加载 `https://game-cdn.poki.com/scripts/v2/poki-sdk.js`。以后每次打包 Web Mobile 都会自动带上。
- 游戏代码只调用 `IPlatform` 接口，由 `PokiPlatform.ts` 对接 SDK：启动时 `PokiSDK.init()`，资源加载完调用 `PokiSDK.gameLoadingFinished()`。
- 每局开始调用 `PokiSDK.gameplayStart()`，结算、暂停、进商店时调用 `PokiSDK.gameplayStop()`。
- `commercialBreak()` 和 `rewardedBreak()` 都返回 Promise；广告期间**静音并暂停游戏**（音量置 0、`director.pause()`），结束后恢复。`rewardedBreak()` 返回 true 时才发奖励。
- 微信版用 `wx.createRewardedVideoAd` / `wx.createInterstitialAd`，抖音版用 `tt.createRewardedVideoAd` / `tt.createInterstitialAd`，广告位 ID 等开通流量主后再填。
- 在编辑器预览和本地测试时自动使用 `MockPlatform`，广告直接当成看完，避免报错。
- 以 [Poki SDK 官方文档](https://sdk.poki.com/) 为准，接入前再核对一次接口名称。

## 技术方案

用 Cocos Creator 3.8.8（3D）+ TypeScript：一套代码同时出 Poki 网页版、微信小游戏、抖音小游戏，以后还能导出安卓和 iOS App。

为了让命令行 AI 能写完大部分工作，采用**代码优先**的做法：场景里只放相机、灯光、Canvas 和一个挂了 `GameRoot` 脚本的根节点，其余对象全部由脚本创建或从预制体加载。编辑器只用来预览、调整美术效果和打包。

| 部分 | 选择 | 说明 |
| --- | --- | --- |
| 引擎 | Cocos Creator 3.8.8 | Dashboard 新建"空项目（3D）"，项目名 launch-pet |
| 渲染 | 内置前向渲染管线 | 低多边形 + 卡通材质（builtin-toon 或 unlit），平行光 + 环境光；不开实时阴影，用平面阴影（Planar Shadow）或圆形贴片做假阴影 |
| 物理 | 自写简化物理 | 只有主角一个运动体，自己写重力、阻力、弹跳和地面摩擦，更轻、更可控；道具用距离判定触发 |
| 动画与特效 | tween + ParticleSystem | 挤压拉伸、弹弓回弹、金币飘字用 tween；拖尾、烟尘用粒子 |
| UI | 引擎内置 UI | Canvas + Widget 适配，Label、Button、Sprite；不用 HTML，保证小游戏平台能用 |
| 模型 | GLB 直接导入 | 放 assets/resources/models，导入后做成预制体，单个模型 5k 面以内 |
| 资源加载 | resources + Asset Bundle | 首包只放草原地图；雪山、太空和音乐做成 Asset Bundle，方便小游戏分包 |
| 存档 | sys.localStorage | 各平台通用，加 try/catch |
| 平台差异 | 平台适配层 | 广告、存档、生命周期事件统一走 `IPlatform` 接口，按 `sys.platform` 选择 Poki、微信、抖音或本地 mock 实现 |
| 包体 | 功能裁剪 | 项目设置 → 功能裁剪，关掉不用的模块（物理引擎、2D 物理、Spine、DragonBones、地形、视频、WebView 等） |

### 目录结构

```
launch-pet/
  assets/
    scenes/
      Main.scene          # 只有 Main Camera、Main Light、Canvas、GameRoot
    scripts/
      GameRoot.ts         # 入口组件：初始化平台、存档、状态机
      game/
        GameState.ts      # 状态机：Menu → Aim → Flight → Result → Shop
        Launcher.ts       # 弹弓、蓄力、角度摆动
        Pet.ts            # 主角 + 程序化挤压拉伸
        PetPhysics.ts     # 重力、阻力、弹跳、地面摩擦
        World.ts          # 分段生成地图、对象池
        Pickups.ts        # 蘑菇、蹦床、加速环、金币、障碍
        CameraRig.ts      # 跟随、拉远、震屏
        Effects.ts        # 粒子拖尾、落地烟尘、慢动作
      ui/
        Hud.ts
        ResultPanel.ts
        ShopPanel.ts
        UiFactory.ts      # 用代码创建按钮、文字、面板
      config/
        balance.ts        # 所有数值
        maps.ts           # 3 张地图配置
      platform/
        IPlatform.ts      # 广告、生命周期、存档接口
        PokiPlatform.ts
        WechatPlatform.ts
        DouyinPlatform.ts
        MockPlatform.ts
        index.ts          # 按 sys.platform 选择实现
      save/
        SaveData.ts
      audio/
        Sfx.ts
    resources/
      models/             # Tripo3D 的 GLB 和对应预制体
      textures/
      audio/
      prefabs/
    bundles/
      map-snow/           # Asset Bundle
      map-space/
      music/
  build-templates/
    web-mobile/
      index.html          # Poki 版的网页模板，在这里加载 Poki SDK
```

### 性能与适配要求

- Poki 版首包 ≤ 5 MB；微信、抖音小游戏主包按平台当时的上限控制，其余放分包。
- 中端安卓手机稳定 60 帧，低端机不低于 30 帧；同屏物体用对象池复用。
- 设计分辨率 1280×720，横屏和竖屏都能玩：竖屏时镜头拉远，UI 用 Widget 重新贴边。
- 输入同时支持触摸、鼠标、空格键。
- 切到后台时暂停（`game.on(Game.EVENT_HIDE)`），回来时恢复。
- Poki 版不访问任何外部网址（除 Poki SDK），不放外链。

## 美术与音效

模型用 Tripo3D，背景和 UI 用火山引擎或阿里云百炼生图，动画全部用代码做（程序化动画），不用视频抽帧。先用 Cocos 内置的方块和球体占位开发，素材到了再替换预制体。

### 统一风格词

所有提示词末尾都加上这段，保证风格一致：

```
cute low-poly stylized, chunky rounded shapes, bright saturated pastel colors, soft flat shading, clean, casual mobile game style
```

### Tripo3D 模型清单

导出 GLB，减面到 5k 面以内，模型原点放在底部中心，导入 Cocos 后放在 assets/resources/models，统一在预制体里调整朝向和缩放。

| 文件名 | 提示词（英文） | 用途 |
| --- | --- | --- |
| pet\_hamster.glb | a round chubby orange hamster curled into a perfect ball, tiny ears and paws, big shiny eyes | 默认主角 |
| pet\_cat.glb | a round chubby white cat curled into a perfect ball, pink nose, big eyes | 皮肤 |
| pet\_penguin.glb | a round chubby penguin shaped like a perfect ball, small flippers | 皮肤 |
| pet\_pig.glb | a round chubby pink piglet shaped like a perfect ball | 皮肤 |
| pet\_pufferfish.glb | a round inflated yellow pufferfish, small soft spikes | 皮肤 |
| slingshot.glb | a big wooden Y-shaped slingshot with a red rubber band, standing on the ground | 发射器 |
| mushroom\_pad.glb | a big red mushroom with white spots, wide flat bouncy cap | 弹跳垫 |
| trampoline.glb | a round blue trampoline with short legs | 蹦床 |
| boost\_ring.glb | a glowing golden hoop ring with arrow marks | 加速环 |
| coin.glb | a thick shiny gold coin with a star emblem | 金币 |
| rock.glb | a rounded grey boulder | 障碍 |
| cactus.glb | a cute green cactus with two arms | 障碍 |
| snowman.glb | a cute small snowman with a carrot nose | 雪山障碍 |
| meteor.glb | a small rocky meteor with orange cracks | 太空障碍 |
| tree\_a.glb / tree\_b.glb | a low-poly round green tree / a low-poly pine tree | 草原装饰 |
| glider.glb | small colorful hang-glider wings | 滑翔翼道具 |
| rocket.glb | a small red cartoon rocket booster with fins | 火箭道具 |

### 生图清单（火山引擎 / 百炼）

| 文件名 | 尺寸 | 提示词要点 |
| --- | --- | --- |
| bg\_meadow.webp | 2048×1024，可横向平铺 | distant rolling green hills, blue sky, fluffy clouds, no foreground objects, seamless horizontal tiling |
| bg\_snow.webp | 2048×1024 | distant snowy mountains, pale blue sky, seamless horizontal tiling |
| bg\_space.webp | 2048×1024 | deep purple space, stars, colorful planets far away, seamless horizontal tiling |
| cover\_16x9.png | 1280×720 | 宣传图：主角飞在空中、彩虹拖尾、弹弓、金币，标题位置留空 |
| cover\_square.png | 512×512 | 同上的方形版本，主角居中特写 |
| ui\_icons.png | 各 256×256 | 金币、暂停、商店、广告（电视加播放符号）、每个升级项的图标，白底或透明底 |

封面对 Poki 上的点击率影响很大，至少生成 5 版，挑主角清晰、色彩最亮的一张。

### 程序化动画（代码实现）

- 主角：按速度方向拉伸、落地瞬间压扁再回弹、飞行时持续旋转、眨眼（缩放眼睛部分或换贴图）。
- 弹弓：蓄力时皮筋拉长、主角后退，发射时回弹晃动。
- 特效：彩虹粒子拖尾、落地烟尘、拾取金币的闪光和飘字、加速时屏幕边缘速度线。
- 镜头：跟随主角、速度越快镜头越远、破纪录时 0.5 秒慢动作、撞击时轻微震屏。
- 界面：按钮按下缩放、金币数字滚动增长。

### 音效

需要约 10 个：拉弓、发射、弹跳、蹦床、加速、金币、落地、破纪录、按钮、升级成功；再加一首轻快的循环背景音乐。用可商用的免费音效库，或用 Web Audio 合成。

## 一晚开发计划与验收标准

约 10 小时，分 5 个阶段；每个阶段结束时游戏都必须能玩，做不完就砍功能，不拖延下一阶段。

1. **0–1 小时：能玩的原型。** 在 Dashboard 建好 3D 空项目和 Main 场景（见最后一节的准备步骤），实现弹弓蓄力发射、主角飞行和落地，全部用占位几何体。同时美术按清单批量生成素材。
2. **1–4 小时：完整循环。** 分段生成地图、5 种道具、金币、结算面板、升级商店、存档。
3. **4–6 小时：换素材、做手感。** 导入 GLB 并做成预制体，加挤压拉伸、粒子、镜头、震屏、音效。
4. **6–8 小时：内容与平衡。** 雪山和太空两张地图（做成 Asset Bundle）、皮肤、数值调整，手机真机测试（横屏和竖屏）。
5. **8–10 小时：上线准备。** 平台适配层和 Poki SDK、全部广告位、功能裁剪、打包 Web Mobile、部署到 itch.io 或 Cloudflare Pages。微信和抖音版留到 Poki 数据验证后再打包。

**砍功能顺序**（时间不够时从上往下砍）：太空地图 → 皮肤商店 → 火箭 → 雪山地图。核心循环、升级商店和广告位不能砍。

### 验收清单

- [ ] 打开链接 3 秒内可以开始玩，首包 ≤ 5 MB
- [ ] 第一次玩不看说明，10 秒内知道怎么操作
- [ ] 一局 15–30 秒，前 10 局每局都能买到升级
- [ ] 手机竖屏、横屏和电脑上都正常显示，触摸、鼠标、空格都能操作
- [ ] 中端手机 60 帧左右，无明显卡顿
- [ ] 刷新页面后金币和升级还在
- [ ] 广告期间静音并暂停，激励广告只在看完时发奖励
- [ ] 控制台无报错，无任何外链
- [ ] 连续玩 10 分钟仍想继续（找 3 个没玩过的人测试）

## 上线与迭代路径、风险

一晚做出的是可玩版本，不是爆款；收入取决于试玩数据和之后一到两周的迭代。

1. **部署**：在构建面板打包 Web Mobile，把 `build/web-mobile/` 部署到 itch.io 或 Cloudflare Pages，确保海外能稳定访问、不用登录。
2. **Poki Playtesting**：在 [Poki for Developers](https://developers.poki.com/) 免费跑试玩，重点看平均游玩时长、第一局后的流失、玩家在哪一步离开。
3. **迭代**：按数据调数值、加内容（地图、皮肤、每日任务），再跑一轮试玩。
4. **正式提交**：数据稳定后在 developers.poki.com 提交游戏，需要可试玩链接、3 张实机截图、英文简介。
5. **国内小游戏**：同一项目打包微信小游戏和抖音小游戏，接入各自的广告位；如果签了 Poki 独家，先确认合同允许。
6. **复制**：玩法验证后，用同一套框架换皮做第二、第三款。

### 风险与应对

| 风险 | 应对 |
| --- | --- |
| Poki 审核不通过 | 先用 Playtesting 数据打磨；也可以投 CrazyGames 等其他平台 |
| 独家协议限制微信、抖音发行 | 签约前要求在合同里把微信、抖音小游戏列为例外，口头同意不算 |
| 同类弹射游戏竞争多 | 用萌宠主角、多地图和道具组合做出差异，封面多做几版 |
| 一晚做不完 | 按砍功能顺序取舍，保住核心循环和广告位 |
| 手机性能差 | 降低像素比、关阴影、用对象池、控制同屏物体数量 |
| 收入低于预期 | 网页游戏收入分化大，把这款当作验证流程和框架的第一步 |
|  |  |

## 给命令行 AI 的开发指令

命令行 AI 负责写 `assets/scripts` 里的 TypeScript；场景搭建、挂脚本、预览和打包这几步在 Cocos 编辑器里由人来做。把本文档导出为 Markdown，存到项目根目录的 `DESIGN.md`，然后一次只发一个阶段的指令，在编辑器里预览确认能玩，再发下一个阶段。

### 准备工作（人工，约 10 分钟）

1. Cocos Dashboard → 项目 → 新建 → 选"空项目（3D）"，编辑器版本 3.8.8，项目名 `launch-pet`。
2. 在编辑器里新建场景 `assets/scenes/Main.scene`：保留 Main Camera 和 Main Light，新建一个 Canvas，再新建一个空节点命名为 `GameRoot`。
3. 项目设置 → 项目数据 → 把 Main 设为初始场景；设计分辨率设为 1280×720。
4. 新建文件夹 `assets/scripts`、`assets/resources/models`、`assets/resources/textures`、`assets/resources/audio`、`assets/resources/prefabs`。
5. 在项目根目录启动命令行 AI；编辑器保持打开，它会自动编译 AI 写的脚本。
6. 阶段 1 完成后，把 `GameRoot.ts` 拖到 GameRoot 节点上，点顶部的预览按钮（选浏览器预览）。

### 通用要求（每个阶段都附上）

```
这是 Cocos Creator 3.8.8 的 3D 项目，用 TypeScript，从 'cc' 导入 API，组件用 @ccclass 装饰器。只修改 assets/scripts 下的 .ts 文件；不要手写或修改 .scene、.prefab、.meta 文件。场景里只有 Main Camera、Main Light、Canvas 和挂了 GameRoot 组件的 GameRoot 节点，其余节点全部用代码创建或从 resources 加载预制体。资源缺失时用内置几何体（box、sphere）占位，不能报错。所有数值放在 config/balance.ts。
```

**阶段 1：原型**

```
阅读 DESIGN.md。按「技术方案」的目录结构建好脚本文件。在 GameRoot.ts 里用代码创建地面、弹弓（占位）、主角（球体）、跟随相机。实现：按住蓄力、角度 20°–70° 来回摆动、松开发射（支持触摸、鼠标、空格）；PetPhysics.ts 自写单体物理（重力、空气阻力、地面弹跳和摩擦）；速度低于阈值时结束，用 Label 显示距离。完成后告诉我需要在编辑器里做哪些操作。
```

**阶段 2：完整循环**

```
按 DESIGN.md「玩法设计」实现：每 50 米一段的程序化地图和对象池；蘑菇、蹦床、加速环、金币、障碍 5 种道具；状态机 Menu → Aim → Flight → Result → Shop；用 UiFactory 在 Canvas 下用代码创建 HUD、结算面板、升级商店（六个升级项按文档表格），用 Widget 适配横竖屏；SaveData 用 sys.localStorage 存档（try/catch）。保持可玩，完成后列出改了哪些文件。
```

**阶段 3：素材与手感**

```
resources/models、textures、audio 里已经放了素材，文件名见 DESIGN.md「美术与音效」。我已在编辑器里把 GLB 做成预制体放在 resources/prefabs，名字与模型相同。用 resources.load 加载并替换占位物体，缺失的继续用占位。用 tween 和 ParticleSystem 实现文档里的全部程序化动画：挤压拉伸、弹弓回弹、彩虹拖尾、落地烟尘、金币飘字、镜头随速度拉远、破纪录慢动作、震屏。实现 Sfx.ts，首次点击后再播放声音。
```

**阶段 4：内容与适配**

```
加入雪山（低摩擦、雪人）和太空（低重力、陨石）两张地图及解锁条件，地图资源从 Asset Bundle（bundles/map-snow、bundles/map-space）加载；加入皮肤选择。横竖屏自适应：竖屏时镜头拉远。监听 Game.EVENT_HIDE / EVENT_SHOW 暂停和恢复。按文档数值原则调 balance.ts：第 1 局约 80 米，前 10 局每局能买到升级，约 20 局解锁雪山。写一个可在预览里开启的自动模拟模式，连跑 30 局并在控制台输出每局距离和金币，用来验证数值。
```

**阶段 5：平台适配、Poki SDK 与打包**

```
按 DESIGN.md「变现设计」实现 platform 目录：IPlatform 接口（init、loadingFinished、gameplayStart、gameplayStop、showInterstitial、showRewarded 返回 Promise<boolean>）；PokiPlatform（调用 window.PokiSDK）、WechatPlatform（wx 广告 API）、DouyinPlatform（tt 广告 API）、MockPlatform；index.ts 按 sys.platform 选择，Poki 判断 window.PokiSDK 是否存在。广告期间静音并 director.pause()。实现文档里的 5 个广告位。生成 build-templates/web-mobile/index.html（基于 3.8.8 默认模板，加入 Poki SDK 的 script 标签）。最后对照「验收清单」逐条自查并列出结果。
```

### 打包

在编辑器的 项目 → 构建 里选 Web Mobile 打包；也可以用命令行（路径以本机安装位置为准）：

```
"C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe" --project D:\path\to\launch-pet --build "platform=web-mobile;debug=false"
```

打包前在 项目设置 → 功能裁剪 里关掉不用的模块，打包后检查 `build/web-mobile` 的大小（目标 ≤ 5 MB）。
