"""Normalize Tripo GLB exports for the game.

For every art/tripo_raw/*.glb:
  - join meshes, apply transforms
  - decimate if above MAX_TRIS
  - scale so the model's longest side is TARGET_SIZE (meters)
  - origin at bottom center
  - export to art/models/<name>.glb (textures kept as embedded JPEG)

Usage:
  blender.exe --background --factory-startup --python tools/blender/normalize_tripo.py
"""
import glob, os
import bpy
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "art", "tripo_raw")
OUT = os.path.join(ROOT, "art", "models")
MAX_TRIS = 5000
TARGET_SIZE = 1.0
MAX_TEX = 1024

def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

def process(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # drop empties left over from the import hierarchy
    for e in [x for x in bpy.context.scene.objects if x.type != "MESH"]:
        bpy.data.objects.remove(e)

    before = tri_count(o)
    if before > MAX_TRIS:
        md = o.modifiers.new("dec", "DECIMATE")
        md.ratio = MAX_TRIS / before
        bpy.ops.object.modifier_apply(modifier=md.name)

    me = o.data
    ext = [max(c) - min(c) for c in zip(*[v.co for v in me.vertices])]
    s = TARGET_SIZE / max(ext)  # longest side -> TARGET_SIZE, so every pet fits the same ball collider
    me.transform(Matrix.Scale(s, 4))
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    off = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
    me.transform(Matrix.Translation(-off))
    name = os.path.splitext(os.path.basename(path))[0]
    o.name = me.name = name

    # 贴图降到 1024（宠物在屏幕上很小，看不出差别；单个 GLB 从约 450 KB 降到约 150 KB）
    for img in bpy.data.images:
        if img.size[0] > MAX_TEX:
            img.scale(MAX_TEX, MAX_TEX)
    imgs = [(img.name, img.size[0], img.size[1]) for img in bpy.data.images if img.size[0]]
    dims = [round(max(c) - min(c), 3) for c in (xs, ys, zs)]
    out = os.path.join(OUT, name + ".glb")
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True,
                              export_apply=True, export_image_format="JPEG", export_image_quality=85)
    print(f"[normalize] {name}: tris {before} -> {tri_count(o)}, scale x{s:.3f}, "
          f"size(x,y,z)={dims}, images={imgs}, out={os.path.getsize(out)//1024}KB")

os.makedirs(OUT, exist_ok=True)
for p in sorted(glob.glob(os.path.join(RAW, "*.glb"))):
    process(p)
print("[normalize] done")
