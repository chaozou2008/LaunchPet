# 美术素材流程：Tripo3D + 火山引擎（Seedream）+ Blender

本项目的美术素材全部用 AI 生成，再用命令行脚本处理后放进游戏，不用 Cocos 编辑器。分工：

| 素材 | 工具 | 产出 |
|---|---|---|
| 萌宠 3D 模型（带贴图） | Tripo3D Studio 网页 | `art/tripo_raw/*.glb` → `art/models/` → `assets/resources/models/` |
| 道具 / 障碍物 3D 模型（弹弓、蘑菇、沙堡等） | Blender 脚本 `tools/blender/gen_props.py` | 同上 |
| 背景分层、地面贴图、树木贴片、图标、封面 | 火山引擎方舟 Seedream 生图 | `art/gen/*.jpg` → `assets/resources/textures/` |
| 宠物头像 | Blender 渲染 `tools/blender/render_icons.py` | `textures/pets/*.png` |

所有命令都在项目根目录用 Git Bash 运行。

---

## 一、Tripo3D：生成萌宠模型

### 1. 账号和积分

- 用 **Tripo Studio 网页**（https://studio.tripo3d.ai ，国际站）生成。我们的 Pro 套餐积分在 Studio 里。
- **Studio 积分和开发者 API 积分是两套**：`tripo-cli` 已安装并登录（`npm install -g tripo-cli`，`tripo login`，`tripo whoami` 查看），
  但开发者 API 余额是 0，所以命令行 `tripo make` 现在用不了。要用命令行批量生成，需要在开发者平台 https://developers.tripo3d.ai 单独充值 API 积分。
- 每个模型约 **55 积分**，导出 GLB 不扣积分。花积分前先确认。

### 2. 在 Studio 里生成

1. 打开 https://studio.tripo3d.ai/zh/workspace/generate ，选 **文本生成 3D**。
2. 参数：模型 **H3.5**、面数 **5000**、纹理 **2K**、**关闭 PBR**（游戏用卡通材质，贴图里已经烘焙了光影，PBR 贴图用不上还增加包体）。
3. 提示词统一格式：**"圆球形"的主体 + 统一风格后缀**。圆球形很重要：游戏里宠物是一个球形碰撞体，会在地上滚。

   ```
   a round chubby orange hamster curled into a perfect ball, tiny ears and paws, big shiny eyes,
   cute low-poly stylized, chunky rounded shapes, bright saturated pastel colors, soft flat shading, clean, casual mobile game style
   ```
   ```
   a round chubby penguin shaped like a perfect ball, small flippers,
   cute low-poly stylized, chunky rounded shapes, bright saturated pastel colors, soft flat shading, clean, casual mobile game style
   ```
   新宠物只换前半句（动物 + "shaped like a perfect ball" + 一两个特征），后半句风格保持不变，几只宠物才会风格统一。
4. 生成后在预览里检查：正面朝向、没有破面、颜色鲜艳。不满意就重新生成（会再扣一次积分）。
5. 导出 **GLB**，文件名用 `pet_<英文名>.glb`（如 `pet_hamster.glb`），放到 `art/tripo_raw/`。

### 3. 规整模型（Blender 命令行）

```bash
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --factory-startup --python tools/blender/normalize_tripo.py
```

`normalize_tripo.py` 会处理 `art/tripo_raw/` 下的所有 GLB：合并网格、超过 5000 三角面就减面、
缩放到**最长边 1 米**（所有宠物用同一个碰撞球）、原点放到底部中心、贴图降到 **1024**（单个模型从约 450 KB 降到约 150 KB），输出到 `art/models/`。

注意用 `blender.exe`，不要用 `blender-launcher.exe`（后者不支持 `--background`）。

### 4. 放进游戏

```bash
cp art/models/pet_*.glb assets/resources/models/
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --factory-startup --python tools/blender/render_icons.py   # 商店头像
```

然后在 `assets/scripts/config/balance.ts` 的 `PETS` 里加一行（id 就是文件名，如 `pet_cat`，再填显示名和价格），重新构建就能在商店里看到。
预览模型可以打开 `art/viewer.html`（在 `art/` 目录下起一个 http 服务）。

---

## 二、火山引擎（方舟 Seedream）：生成 2D 素材

### 1. 密钥和接口

- API Key 存在项目根目录的 `huoshanNewKey.txt`（**已加入 .gitignore，不要提交、不要贴到聊天或日志里**）。
  在火山引擎控制台 → 火山方舟 → API Key 管理 创建，并在"开通管理"里开通 Seedream 模型。
- 接口：`POST https://ark.cn-beijing.volces.com/api/v3/images/generations`
- 模型：`doubao-seedream-5-5-261028`
- 请求体（脚本里已写好）：

  ```json
  { "model": "doubao-seedream-5-5-261028", "prompt": "...", "size": "2560x1440",
    "response_format": "b64_json", "watermark": false }
  ```
  请求头 `Authorization: Bearer <key>`。返回 `data[0].b64_json`，解码后存成 jpg。每张约 20–60 秒，脚本里多张图并行生成。

### 2. 脚本一览

| 脚本 | 生成什么 | 用法 |
|---|---|---|
| `tools/gen_bg.py` | 远景 / 中景背景、地面贴图 | `python -I tools/gen_bg.py far_beach mid_beach sand_ground` |
| `tools/gen_art.py` | 前景虚化层、树木 / 装饰贴片、金币图标 | `python -I tools/gen_art.py fg_beach palms_a beachbits_a` |
| `tools/gen_cover.py` | Poki 封面 5 版 | `python -I tools/gen_cover.py` |

提示词都写在脚本的字典里（`PROMPTS` / `ITEMS` / `VARIANTS`），加新素材就加一条再按名字运行。
输出到 `art/gen/<名字>.jpg`，同时保存 `<名字>.prompt.json`（记录实际用的模型和提示词，这个文件会提交，方便以后复现）。

### 3. 提示词写法（保证风格统一）

- **统一风格后缀**：背景用 `gen_bg.py` 的 `STYLE`，贴片用 `gen_art.py` 的 `PAINT`（"stylized painted ... soft cel-shaded ... bright saturated ..."），不要每次重写。
- **需要抠图的素材放在纯洋红底上**：提示词里加 `MAGENTA` 那句（"isolated on a perfectly flat solid pure magenta #FF00FF background ..."）。
  中景背景写"上半部分是纯洋红"，前景层写"只占下方三分之一，上面是纯洋红"。
- **贴片一次生成多个**："four separate ... standing in a row with wide empty gaps"，物体之间留空，脚本才能自动切开。
- **地面贴图**："seamless tileable texture ... seen from directly above ... even lighting, no shadows, no perspective"。
- 避开和洋红接近的颜色（粉色花、粉贝壳抠完会半透明），不行就不用那一张（如 `bush_1/3`）。

### 4. 后处理

```bash
python tools/prep_bg.py art/gen/bg_far_beach.jpg art/gen/bg_mid_beach.jpg _beach   # 裁成 2:1、2048x1024，中景抠洋红
python tools/cut_sprites.py        # 按背景色距离抠图，按空行空列切成单个贴片 → textures/sprites/；前景层 → bg_fg_*.png
python tools/compress_textures.py  # PNG 转 256 色调色板（约 4–5 倍压缩），已压缩的会跳过
```

- `cut_sprites.py` 每次会把所有贴片重新输出一遍。跑完用 `git checkout -- assets/resources/textures/sprites/ assets/resources/textures/bg_fg*.png`
  还原旧文件，只保留新的，再跑 `compress_textures.py`。
- 地面贴图：从生成图中间裁一块，缩到 1024x1024 存成 `textures/<名字>.jpg`。地面默认用镜像重复；
  纹路方向明显的（如沙纹）要先做成无缝贴图，并在地图配置里设 `groundSeamless: true`（做法见海滩的 sand.jpg）。
- 带 PIL 的脚本不要加 `-I` 运行（`-I` 下找不到 PIL）；只调 API 的生成脚本用 `python -I`。

### 5. 做一张新地图的完整步骤（以海滩为例）

1. `gen_bg.py` 加 `far_beach`、`mid_beach`、`sand_ground`，`gen_art.py` 加 `fg_beach`、`palms_a`、`beachbits_a`，生成。
2. `prep_bg.py ... _beach` → `cut_sprites.py`（加 `cut("palms_a", "palm")` 等） → 还原旧贴片 → `compress_textures.py`。
3. 需要换皮的障碍物在 `gen_props.py` 里写一个 `make_xxx()`，只生成这一个：
   `blender.exe --background --factory-startup --python tools/blender/gen_props.py -- sandcastle`，再复制到 `assets/resources/models/`。
4. `balance.ts`：`BACKDROP` 加一组三层背景，`MAPS` 加地图（地面、贴片名单、`models` 替换、摩擦、天空色、解锁距离），`MAP_ORDER` 加上。
5. `node tools/sim/sim.mjs 120 60` 看解锁局数是否合理，再构建、试玩、截图检查。

---

## 三、费用和注意事项

- Tripo Studio：约 55 积分 / 个模型；先定提示词再生成，避免反复重生成。
- Seedream：按张计费，一次生成 3–6 张很常见；不满意就改提示词重跑那一张。
- 原始素材 `art/tripo_raw/`、`art/gen/*.jpg|png`、`concept/` 不进 git（体积大）；只提交 `.prompt.json`、处理后的游戏素材和 `art/models/*.glb`。
- 生成的图要检查有没有文字、水印、和现有游戏或品牌相似的角色；提示词里已经加了 `no text, no logo`。
