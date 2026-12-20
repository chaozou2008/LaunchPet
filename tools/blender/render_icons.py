"""Render transparent 3/4-view portrait icons of the pet models for the UI.

Usage:
  blender.exe --background --factory-startup --python tools/blender/render_icons.py
Reads art/models/pet_*.glb -> assets/resources/textures/pets/<name>.png (384x384, transparent)
"""
import glob, math, os
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "assets", "resources", "textures", "pets")
os.makedirs(OUT, exist_ok=True)


def render(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            pass
    sc.render.resolution_x = sc.render.resolution_y = 384
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("W"); sc.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.3

    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in sc.objects if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center = (lo + hi) / 2
    size = max(hi - lo)

    bpy.ops.object.light_add(type="SUN", rotation=(math.radians(50), math.radians(-20), math.radians(-30)))
    bpy.context.view_layer.objects.active.data.energy = 3.0
    bpy.ops.object.light_add(type="SUN", rotation=(math.radians(70), 0, math.radians(160)))
    bpy.context.view_layer.objects.active.data.energy = 1.0

    # 3/4 front view: glTF +Z (front) == Blender -Y
    az, el = math.radians(-28), math.radians(12)
    d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    bpy.ops.object.camera_add(location=center + d * size * 3)
    cam = bpy.context.view_layer.objects.active
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = size * 1.15
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    name = os.path.splitext(os.path.basename(path))[0]
    sc.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print(f"[icons] {name}")


for p in sorted(glob.glob(os.path.join(ROOT, "art", "models", "pet_*.glb"))):
    render(p)
print("[icons] done")
