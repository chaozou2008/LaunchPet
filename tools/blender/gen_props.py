"""Generate stylized low-poly prop models for Launch Pet and export GLB + a preview render.

Usage:
  blender.exe --background --factory-startup --python tools/blender/gen_props.py
Outputs:
  art/models/<name>.glb   (origin at bottom center, Y-up after glTF export)
  art/preview/props_preview.png

Style: chunky toy look = bevelled edges + smooth shading with sharp edges above an angle,
lathe (spun profile) shapes for organic silhouettes, flat colors from one shared PALETTE.
"""
import math, random, os
import bpy, bmesh
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_MODELS = os.path.join(ROOT, "art", "models")
OUT_PREVIEW = os.path.join(ROOT, "art", "preview")
os.makedirs(OUT_MODELS, exist_ok=True)
os.makedirs(OUT_PREVIEW, exist_ok=True)

# ---------- palette (single source of truth for style consistency) ----------
PALETTE = {
    "gold": (1.00, 0.74, 0.12), "gold_light": (1.00, 0.90, 0.42), "orange": (1.00, 0.52, 0.12),
    "red": (0.94, 0.22, 0.20), "red_dark": (0.72, 0.12, 0.12),
    "white": (0.98, 0.96, 0.92), "cream": (0.99, 0.90, 0.74),
    "blue": (0.22, 0.58, 0.97), "blue_light": (0.55, 0.80, 1.00), "navy": (0.12, 0.18, 0.38),
    "yellow": (1.00, 0.84, 0.20),
    "grey": (0.60, 0.62, 0.68), "grey_light": (0.74, 0.76, 0.80), "grey_dark": (0.36, 0.37, 0.42),
    "metal": (0.78, 0.80, 0.84),
    "wood": (0.66, 0.38, 0.18), "wood_dark": (0.42, 0.22, 0.10), "wood_light": (0.93, 0.74, 0.50), "leather": (0.50, 0.27, 0.13),
    "leaf": (0.42, 0.80, 0.28), "leaf_light": (0.62, 0.90, 0.34), "leaf_dark": (0.26, 0.62, 0.24),
    "pine": (0.18, 0.58, 0.38), "pine_light": (0.26, 0.70, 0.45),
    "grass": (0.50, 0.82, 0.30), "glass": (0.50, 0.88, 1.00),
    "snow": (0.96, 0.98, 1.00), "cactus": (0.36, 0.72, 0.36), "cactus_dark": (0.18, 0.45, 0.22), "pink": (1.00, 0.55, 0.72),
    "sand": (0.98, 0.82, 0.52), "sand_dark": (0.86, 0.64, 0.36),
}
_mats = {}

def srgb_to_linear(c):
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def mat(name, rough=0.8, emit=0.0, metal=0.0):
    key = (name, rough, emit, metal)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"M_{name}" + ("_glow" if emit else ""))
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    col = (*srgb_to_linear(PALETTE[name]), 1.0)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = col
        bsdf.inputs["Emission Strength"].default_value = emit
    _mats[key] = m
    return m

GOLD = lambda: mat("gold", 0.35, metal=0.3)

# ---------- helpers ----------
def active():
    return bpy.context.view_layer.objects.active

def only_select(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o

def set_mats(o, mats):
    o.data.materials.clear()
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]):
        o.data.materials.append(m)
    return o

def bevel(o, width, segs=2, angle=35):
    """Apply scale, then add + apply an angle-limited bevel so edges look soft and chunky."""
    only_select(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    md = o.modifiers.new("bevel", "BEVEL")
    md.width, md.segments = width, segs
    md.limit_method, md.angle_limit = "ANGLE", math.radians(angle)
    md.profile = 0.7
    bpy.ops.object.modifier_apply(modifier=md.name)
    return o

def cyl(r, h, verts, m, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    return set_mats(active(), m)

def cone(r1, r2, h, verts, m, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=h, location=loc, rotation=rot)
    return set_mats(active(), m)

def sphere(r, m, loc=(0, 0, 0), scale=(1, 1, 1), segs=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc)
    o = active(); o.scale = scale
    return set_mats(o, m)

def ico(r, sub, m, loc=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = active(); o.scale = scale
    return set_mats(o, m)

def torus(R, r, segs, rsegs, m, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=segs,
                                     minor_segments=rsegs, location=loc, rotation=rot)
    return set_mats(active(), m)

def align(o, direction, up=(0, 0, 1)):
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector(up).rotation_difference(Vector(direction))
    return o

def cone_between(p1, p2, r1, r2, verts, m):
    p1, p2 = Vector(p1), Vector(p2)
    v = p2 - p1
    o = cone(r1, r2, v.length, verts, m, loc=(p1 + p2) / 2)
    return align(o, v)

def stripe(o, n):
    """Alternate material index 0/1 in n angular bands around local Z."""
    for p in o.data.polygons:
        c = p.center
        p.material_index = int((math.atan2(c.y, c.x) + math.pi) / (2 * math.pi) * n) % 2
    return o

def bm_obj(bm, name, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return set_mats(o, mats)

def lathe(profile, segs, mats, name="lathe", mat_fn=None):
    """Spin a (radius, z) profile around Z. Points with radius 0 become poles."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / segs),
                                        r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)])
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(segs):
            j = (i + 1) % segs
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if mat_fn:
        for f in bm.faces:
            f.material_index = mat_fn(f.calc_center_median(), f.normal)
    return bm_obj(bm, name, mats)

def prism(points2d, depth, m, name="prism"):
    """Extrude a 2D polygon (in XY) along Z by depth, centered on Z=0."""
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, y, -depth / 2)) for x, y in points2d])
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    top = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, depth))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm_obj(bm, name, [m])

def finalize(parts, name, sharp_angle=40):
    """Join parts, apply transforms, smooth shade with sharp edges, origin at bottom center."""
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = active()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(sharp_angle))
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    off = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
    me.transform(Matrix.Translation(-off))
    o.location = (0, 0, 0)
    o.name = me.name = name
    return o

# ---------- models ----------
def make_coin():
    R, T = 0.4, 0.1
    body = bevel(cyl(R, T, 32, GOLD(), rot=(math.pi / 2, 0, 0)), 0.025, 3)
    parts = [body]
    for side in (1, -1):
        rim = torus(R - 0.045, 0.035, 32, 8, GOLD(), loc=(0, -side * T / 2, 0), rot=(math.pi / 2, 0, 0))
        pts = [((0.2 if i % 2 == 0 else 0.09) * math.cos(math.pi / 2 + i * math.pi / 5),
                (0.2 if i % 2 == 0 else 0.09) * math.sin(math.pi / 2 + i * math.pi / 5)) for i in range(10)]
        star = bevel(prism(pts, 0.05, mat("gold_light", 0.3, emit=0.4), "star"), 0.012, 2)
        star.rotation_euler = (math.pi / 2, 0, 0)
        star.location = (0, -side * T / 2, 0)
        parts += [rim, star]
    return finalize(parts, "coin", 35)

def make_coin_lite():
    """Low-poly pickup coin (~400 tris, used in large numbers on the course): 20-sided body with a single bevel,
    raised rim and a star on both faces. Faces +-Y in Blender (= facing the game camera); spins around Z (game Y)."""
    R, T = 0.4, 0.12
    parts = [bevel(cyl(R, T, 20, GOLD(), rot=(math.pi / 2, 0, 0)), 0.03, 1)]
    for side in (1, -1):
        parts.append(torus(R - 0.05, 0.035, 20, 4, GOLD(), loc=(0, -side * T / 2, 0), rot=(math.pi / 2, 0, 0)))
        pts = [((0.21 if i % 2 == 0 else 0.095) * math.cos(math.pi / 2 + i * math.pi / 5),
                (0.21 if i % 2 == 0 else 0.095) * math.sin(math.pi / 2 + i * math.pi / 5)) for i in range(10)]
        star = prism(pts, 0.05, mat("gold_light", 0.3, emit=0.4), "star")
        star.rotation_euler = (math.pi / 2, 0, 0)
        star.location = (0, -side * T / 2, 0)
        parts.append(star)
    o = finalize(parts, "coin_lite", 35)
    # 原点放在几何中心（金币在空中自转，不立在地上）
    zs = [v.co.z for v in o.data.vertices]
    o.data.transform(Matrix.Translation((0, 0, -(max(zs) + min(zs)) / 2)))
    return o

def make_boost_ring():
    ring = torus(0.72, 0.11, 48, 12, [mat("gold", 0.3, emit=0.8), mat("orange", 0.35, emit=0.6)])
    stripe(ring, 16)
    inner = torus(0.58, 0.025, 48, 6, mat("gold_light", 0.3, emit=3.0))
    parts = [ring, inner]
    for i in range(8):
        a = i * math.pi / 4 + math.pi / 8
        for s in (1, -1):  # bulbs on both faces
            parts.append(sphere(0.045, mat("white", 0.3, emit=2.5),
                                loc=(0.72 * math.cos(a), 0.72 * math.sin(a), s * 0.1), segs=10, rings=6))
    o = finalize(parts, "boost_ring", 60)
    o.rotation_euler = (0, math.pi / 2, 0)  # face +X: pet flies through along X
    return finalize([o], "boost_ring", 60)

def make_mushroom():
    stem = lathe([(0, 0), (0.34, 0), (0.38, 0.035), (0.34, 0.16), (0.29, 0.42), (0.27, 0.7), (0.26, 0.85), (0, 0.85)],
                 20, [mat("cream", 0.85)], "stem")
    cap_prof = [(0, 1.42), (0.26, 1.40), (0.5, 1.33), (0.68, 1.2), (0.8, 1.04), (0.86, 0.9),
                (0.87, 0.82), (0.82, 0.76), (0.72, 0.76), (0.5, 0.8), (0.25, 0.83), (0, 0.84)]
    cap = lathe(cap_prof, 28, [mat("red", 0.55), mat("cream", 0.85)], "cap",
                mat_fn=lambda c, n: 1 if n.z < -0.2 else 0)
    bpy.context.view_layer.update()
    parts = [stem, cap]
    spots = [(0, 90, 0.15), (20, 55, 0.13), (95, 50, 0.12), (165, 57, 0.14), (235, 52, 0.13), (305, 55, 0.12),
             (60, 25, 0.11), (130, 20, 0.12), (200, 25, 0.11), (270, 20, 0.12), (340, 25, 0.11)]
    for th, ph, r in spots:
        t, p = math.radians(th), math.radians(ph)
        d = Vector((math.cos(p) * math.cos(t), math.cos(p) * math.sin(t), math.sin(p)))
        hit, loc, nrm, _ = cap.ray_cast(Vector((0, 0, 0.85)) + d * 3, -d)
        if not hit:
            continue
        sp = sphere(r, mat("white", 0.7), loc=loc - nrm * 0.015, scale=(1, 1, 0.28), segs=14, rings=7)
        align(sp, nrm)
        parts.append(sp)
    for i in range(7):  # little grass tuft hugging the stem base
        a = i * 2 * math.pi / 7 + 0.3
        b = cone(0.07, 0.0, 0.22 + 0.06 * (i % 3), 5, mat("grass", 0.9),
                 loc=(0.4 * math.cos(a), 0.4 * math.sin(a), 0.1))
        b.rotation_euler = (0.35 * math.sin(a), -0.35 * math.cos(a), 0)
        parts.append(b)
    return finalize(parts, "mushroom_pad", 45)

def make_trampoline():
    h, R = 0.38, 0.82
    pad = torus(R, 0.1, 32, 10, [mat("blue", 0.5), mat("yellow", 0.5)], loc=(0, 0, h))
    stripe(pad, 12)
    bed = bevel(cyl(R - 0.16, 0.03, 32, mat("navy", 0.9), loc=(0, 0, h - 0.03)), 0.01, 1)
    target = cyl(0.22, 0.035, 24, mat("blue_light", 0.6), loc=(0, 0, h - 0.025))
    target2 = cyl(0.1, 0.04, 20, mat("yellow", 0.6), loc=(0, 0, h - 0.02))
    parts = [pad, bed, target, target2]
    for i in range(24):  # springs between bed and frame
        a = i * 2 * math.pi / 24
        p1 = (math.cos(a) * (R - 0.17), math.sin(a) * (R - 0.17), h - 0.03)
        p2 = (math.cos(a) * (R - 0.05), math.sin(a) * (R - 0.05), h - 0.02)
        parts.append(cone_between(p1, p2, 0.018, 0.018, 6, mat("metal", 0.3, metal=0.8)))
    for i in range(6):  # bent legs (two segments + joint)
        a = i * 2 * math.pi / 6 + math.pi / 6
        top = Vector((math.cos(a) * R, math.sin(a) * R, h - 0.05))
        mid = Vector((math.cos(a) * (R + 0.06), math.sin(a) * (R + 0.06), h * 0.45))
        foot = Vector((math.cos(a) * (R + 0.02), math.sin(a) * (R + 0.02), 0.03))
        parts.append(cone_between(top, mid, 0.04, 0.04, 8, mat("grey_dark", 0.5)))
        parts.append(cone_between(mid, foot, 0.04, 0.04, 8, mat("grey_dark", 0.5)))
        parts.append(sphere(0.042, mat("grey_dark", 0.5), loc=mid, segs=8, rings=5))
        parts.append(sphere(0.06, mat("grey_dark", 0.5), loc=foot, scale=(1, 1, 0.5), segs=10, rings=5))
    return finalize(parts, "trampoline", 50)

def make_slingshot():
    """Chunky cartoon wooden slingshot (like the concept art): thick tapered trunk, flat-cut light end grain,
    leather wraps, a big leather pouch hammock in front, thick red bands. Pouch center at z=1.45, y=-0.22 (front)."""
    w, wl, lt = mat("wood", 0.8), mat("wood_light", 0.8), mat("leather", 0.7)
    parts = [bevel(cone_between((0, 0, 0), (0, 0, 1.0), 0.26, 0.2, 14, w), 0.03, 2)]
    parts.append(sphere(0.22, w, loc=(0, 0, 1.0), scale=(1.15, 1, 0.9), segs=16, rings=10))  # fork joint
    root_flare = lathe([(0, 0), (0.36, 0), (0.3, 0.06), (0.24, 0.22), (0, 0.22)], 14, [w], "flare")
    parts.append(root_flare)
    tips = []
    for s in (1, -1):
        tip = Vector((s * 0.55, 0, 1.85))
        arm = bevel(cone_between((s * 0.08, 0, 1.0), tip, 0.19, 0.16, 14, w), 0.03, 2)
        parts.append(arm)
        cap = bevel(cyl(0.165, 0.05, 14, wl, loc=tip), 0.015, 1)   # flat-cut end grain
        align(cap, tip - Vector((s * 0.08, 0, 1.0)))
        parts.append(cap)
        d = (tip - Vector((s * 0.08, 0, 1.0))).normalized()
        for k in range(2):  # leather wraps near the top
            pos = tip - d * (0.22 + k * 0.13)
            t = torus(0.175, 0.035, 16, 6, lt, loc=pos)
            align(t, d)
            parts.append(t)
        tips.append(tip - d * 0.28)
    pc = Vector((0, -0.24, 1.45))
    pouch = sphere(0.26, lt, loc=pc, scale=(1.25, 0.55, 0.62), segs=18, rings=10)
    parts.append(pouch)
    for t in tips:
        end = Vector((math.copysign(0.3, t.x), pc.y, pc.z + 0.04))
        parts.append(cone_between(t, end, 0.06, 0.06, 10, mat("red", 0.45)))
        parts.append(sphere(0.07, mat("red_dark", 0.5), loc=end, segs=10, rings=6))
    return finalize(parts, "slingshot", 50)

def make_glider():
    """Striped arched canopy + strings meeting at the origin (attach point above the pet). Arc spans X (flight
    direction) so it reads well from the side camera; depth along Y gives it volume."""
    parts = []
    R, segs = 1.15, 8
    for i in range(segs):
        a0 = math.radians(25 + i * (130 / segs))
        a1 = math.radians(25 + (i + 1) * (130 / segs))
        am = (a0 + a1) / 2
        seg_len = 2 * R * math.sin((a1 - a0) / 2) * 1.04
        c = cube_obj(mat("red" if i % 2 == 0 else "yellow", 0.6), seg_len, 1.3, 0.1)
        c.location = (R * math.cos(am), 0, 1.0 + R * math.sin(am))
        c.rotation_euler = (0, -(am - math.pi / 2), 0)
        parts.append(bevel(c, 0.03, 2))
    for end in (25, 155):
        a = math.radians(end)
        for y in (-0.6, 0.6):
            parts.append(cone_between((R * math.cos(a), y, 1.0 + R * math.sin(a)), (0, 0, 0), 0.015, 0.015, 5, mat("grey_dark", 0.5)))
    parts.append(sphere(0.06, mat("grey_dark", 0.5), loc=(0, 0, 0), segs=8, rings=5))
    return finalize(parts, "glider", 40)

def cube_obj(m, sx, sy, sz):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = active()
    o.scale = (sx, sy, sz)
    return set_mats(o, m)

def make_snowman():
    """Cute snowman obstacle: three snow balls, carrot nose, coal eyes / buttons, striped scarf, twig arms."""
    sn, coal, carrot = mat("snow", 0.9), mat("navy", 0.6), mat("orange", 0.6)
    parts = [sphere(0.5, sn, loc=(0, 0, 0.45), scale=(1, 1, 0.92), segs=20, rings=12),
             sphere(0.36, sn, loc=(0, 0, 1.12), segs=18, rings=10),
             sphere(0.27, sn, loc=(0, 0, 1.62), segs=16, rings=10)]
    for x in (-0.1, 0.1):
        parts.append(sphere(0.04, coal, loc=(x, -0.24, 1.7), segs=8, rings=6))
    parts.append(cone_between((0, -0.24, 1.62), (0, -0.52, 1.6), 0.055, 0.005, 10, carrot))
    for z in (1.0, 1.15, 1.3):
        parts.append(sphere(0.035, coal, loc=(0, -0.345 - (0.02 if z == 1.15 else 0), z), segs=8, rings=6))
    scarf = torus(0.3, 0.07, 18, 6, [mat("red", 0.6), mat("leaf", 0.7)], loc=(0, 0, 1.42))
    stripe(scarf, 8)
    parts.append(scarf)
    parts.append(cone_between((0.12, -0.27, 1.4), (0.22, -0.34, 1.12), 0.06, 0.05, 6, mat("red", 0.6)))   # scarf tail
    for s_ in (1, -1):
        sh = Vector((s_ * 0.33, 0, 1.2))
        tip = Vector((s_ * 0.75, 0, 1.5))
        parts.append(cone_between(sh, tip, 0.03, 0.02, 5, mat("wood_dark", 0.8)))
        parts.append(cone_between(tip.lerp(sh, 0.3), tip.lerp(sh, 0.3) + Vector((s_ * 0.12, 0, 0.12)), 0.018, 0.01, 4, mat("wood_dark", 0.8)))
    return finalize(parts, "snowman", 45)

def make_cactus():
    """Cute rounded cactus with two arms, a pink flower on top, dark green ribs suggested by toon outline."""
    g, gd = mat("cactus", 0.8), mat("cactus_dark", 0.8)
    body = lathe([(0, 0), (0.3, 0), (0.34, 0.2), (0.34, 1.2), (0.3, 1.42), (0.18, 1.55), (0, 1.58)], 16, [g], "body")
    parts = [body]
    for s_, h, up in [(1, 0.7, 0.45), (-1, 0.95, 0.35)]:
        elbow = Vector((s_ * 0.55, 0, h))
        parts.append(cone_between((s_ * 0.2, 0, h), elbow, 0.16, 0.16, 12, g))
        parts.append(sphere(0.16, g, loc=elbow, segs=12, rings=8))
        top = elbow + Vector((0, 0, up))
        parts.append(cone_between(elbow, top, 0.16, 0.15, 12, g))
        parts.append(sphere(0.15, g, loc=top, segs=12, rings=8))
    pot = lathe([(0, -0.02), (0.42, -0.02), (0.46, 0.06), (0.4, 0.12), (0, 0.12)], 16, [mat("grass", 0.9)], "base")
    parts.append(pot)
    for i in range(5):  # flower petals
        a = i * 2 * math.pi / 5
        parts.append(sphere(0.07, mat("pink", 0.6), loc=(0.07 * math.cos(a), 0.07 * math.sin(a), 1.6), scale=(1, 1, 0.5), segs=8, rings=5))
    parts.append(sphere(0.05, mat("yellow", 0.6), loc=(0, 0, 1.62), segs=8, rings=5))
    for k in range(10):  # tiny spines
        a = k * 2.3
        z = 0.3 + (k % 5) * 0.22
        parts.append(cone(0.015, 0.0, 0.08, 4, gd, loc=(0.35 * math.cos(a), 0.35 * math.sin(a), z),
                          rot=(math.pi / 2, 0, a + math.pi / 2)))
    return finalize(parts, "cactus", 45)

def make_sandcastle():
    """Beach obstacle (replaces the cactus on the beach map): round keep + two side towers, crenellations, door, red flag."""
    sd, sdd = mat("sand", 0.95), mat("sand_dark", 0.95)
    parts = [lathe([(0, 0), (0.62, 0), (0.6, 0.12), (0.56, 0.16), (0, 0.16)], 20, [sdd], "base")]

    def tower(x, r, h):
        t = lathe([(0, 0.1), (r * 1.08, 0.1), (r, h * 0.5), (r * 0.94, h), (r * 1.12, h + 0.02), (r * 1.12, h + 0.1), (0, h + 0.1)], 16, [sd], "tower")
        t.location.x = x
        out = [t]
        for k in range(6):  # crenellations
            a = k * 2 * math.pi / 6
            c = cube_obj(sd, r * 0.38, r * 0.38, 0.14)
            c.location = (x + r * 0.95 * math.cos(a), r * 0.95 * math.sin(a), h + 0.17)
            c.rotation_euler = (0, 0, a)
            out.append(c)
        for z in (h * 0.35, h * 0.7):  # pressed-bucket ridges
            out.append(torus(r * 1.0, 0.025, 16, 4, sdd, loc=(x, 0, z)))
        return out

    parts += tower(0, 0.34, 1.05)
    parts += tower(-0.42, 0.2, 0.6)
    parts += tower(0.42, 0.2, 0.6)
    door = sphere(0.13, mat("wood_dark", 0.8), loc=(0, -0.33, 0.26), scale=(1, 0.4, 1.25), segs=12, rings=8)
    parts.append(door)
    for x in (-0.42, 0.42):
        parts.append(sphere(0.05, mat("wood_dark", 0.8), loc=(x, -0.2, 0.42), scale=(1, 0.5, 1.3), segs=8, rings=6))
    parts.append(cone_between((0, 0, 1.15), (0, 0, 1.62), 0.015, 0.015, 6, mat("wood", 0.7)))
    parts.append(prism([(0, 0), (0.3, -0.08), (0, -0.16)], 0.02, mat("red", 0.6), "flag"))
    parts[-1].location = (0.01, 0.01, 1.62)
    parts[-1].rotation_euler = (math.pi / 2, 0, 0)
    for i, (x, y) in enumerate([(0.5, -0.38), (-0.55, -0.32)]):   # shells at the foot
        parts.append(sphere(0.06, mat("pink" if i == 0 else "cream", 0.6), loc=(x, y, 0.18), scale=(1, 0.8, 0.45), segs=8, rings=5))
    return finalize(parts, "sandcastle", 45)

def noisy_rock(seed, r, col, loc, scale):
    random.seed(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    for v in bm.verts:
        n = v.co.normalized()
        v.co *= 1 + 0.12 * math.sin(n.x * 5 + seed) * math.cos(n.y * 4) + random.uniform(-0.06, 0.06)
        if v.co.z < -r * 0.35:
            v.co.z = -r * 0.35
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    return bm_obj(bm, "rock", [mat(col, 0.95)])

def make_rock():
    parts = [noisy_rock(3, 0.55, "grey", (0, 0, 0.19), (1.0, 0.85, 0.8)),
             noisy_rock(7, 0.3, "grey_light", (0.55, -0.2, 0.1), (1.0, 0.9, 0.85)),
             noisy_rock(11, 0.2, "grey", (-0.5, -0.15, 0.07), (1.0, 1.0, 0.8))]
    return finalize(parts, "rock", 28)

def make_tree_round():
    trunk = lathe([(0, 0), (0.2, 0), (0.15, 0.08), (0.11, 0.3), (0.1, 0.75), (0, 0.75)], 10,
                  [mat("wood", 0.85)], "trunk")
    parts = [trunk]
    blobs = [((0, 0, 1.1), 0.55, "leaf"), ((0.38, -0.1, 0.95), 0.38, "leaf_dark"), ((-0.35, 0.05, 0.92), 0.4, "leaf"),
             ((0.12, -0.2, 1.42), 0.38, "leaf_light"), ((-0.2, -0.25, 1.2), 0.3, "leaf_light"),
             ((0.05, 0.3, 1.3), 0.36, "leaf_dark")]
    for loc, r, col in blobs:
        parts.append(ico(r, 2, mat(col, 0.85), loc=loc))
    return finalize(parts, "tree_a", 30)

def make_tree_pine():
    parts = [bevel(cyl(0.11, 0.45, 10, mat("wood", 0.85), loc=(0, 0, 0.22)), 0.02, 1)]
    tiers = [(0.72, 0.35, 0.75), (0.56, 0.8, 0.65), (0.4, 1.2, 0.58)]
    for i, (r, z0, h) in enumerate(tiers):
        prof = [(0, z0 + h), (r * 0.35, z0 + h * 0.62), (r * 0.92, z0 + 0.07), (r, z0 + 0.01),
                (r * 0.88, z0 - 0.04), (r * 0.4, z0 + 0.02), (0, z0 + 0.04)]
        t = lathe(prof, 12, [mat("pine" if i % 2 == 0 else "pine_light", 0.85)], "tier")
        t.rotation_euler.z = i * 0.25
        parts.append(t)
    return finalize(parts, "tree_b", 40)

def make_rocket():
    body_prof = [(0, -0.42), (0.17, -0.42), (0.23, -0.32), (0.26, -0.1), (0.26, 0.12), (0.23, 0.3),
                 (0.17, 0.44), (0.09, 0.55), (0, 0.6)]
    def body_mat(c, n):
        if c.z > 0.36: return 1           # white nose
        if -0.06 < c.z < 0.02: return 1   # white band
        return 0
    body = lathe(body_prof, 24, [mat("red", 0.45), mat("white", 0.5)], "body", body_mat)
    nozzle = lathe([(0.12, -0.4), (0.13, -0.46), (0.19, -0.6), (0.16, -0.62), (0.1, -0.5), (0, -0.5)],
                   20, [mat("grey_dark", 0.45, metal=0.5)], "nozzle")
    win_ring = torus(0.095, 0.028, 20, 8, mat("metal", 0.3, metal=0.8), loc=(0, -0.245, 0.17), rot=(math.pi / 2, 0, 0))
    glass = sphere(0.085, mat("glass", 0.15), loc=(0, -0.235, 0.17), scale=(1, 0.45, 1), segs=16, rings=8)
    parts = [body, nozzle, win_ring, glass]
    fin_pts = [(0.0, 0.0), (0.0, 0.32), (0.22, 0.05), (0.26, -0.2), (0.2, -0.22), (0.12, -0.05)]
    for i in range(3):
        a = i * 2 * math.pi / 3 + math.pi / 2
        f = bevel(prism([(x + 0.22, y - 0.2) for x, y in fin_pts], 0.05, mat("red_dark", 0.5), "fin"), 0.015, 2)
        f.rotation_euler = (math.pi / 2, 0, a)  # stand in XZ plane, spin around body axis
        parts.append(f)
    o = finalize(parts, "rocket", 45)
    o.rotation_euler = (0, math.pi / 2, 0)  # point +X (flight direction)
    return finalize([o], "rocket", 45)

# ---------- scene setup / render ----------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def export(o):
    only_select(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_MODELS, o.name + ".glb"),
                              export_format="GLB", use_selection=True, export_apply=True)

def setup_render(objs):
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            sc.render.engine = eng; break
        except TypeError:
            pass
    try:
        sc.eevee.taa_render_samples = 64
    except AttributeError:
        pass
    sc.render.resolution_x, sc.render.resolution_y = 2560, 1440
    sc.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("W"); sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*srgb_to_linear((0.66, 0.84, 0.98)), 1)
    bg.inputs["Strength"].default_value = 0.75

    bpy.ops.mesh.primitive_plane_add(size=80)
    gm = bpy.data.materials.new("ground"); gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*srgb_to_linear((0.78, 0.90, 0.62)), 1)
    gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    active().data.materials.append(gm)

    bpy.ops.object.light_add(type="SUN", rotation=(math.radians(48), math.radians(12), math.radians(-35)))
    active().data.energy = 2.6; active().data.angle = math.radians(12)
    bpy.ops.object.light_add(type="SUN", rotation=(math.radians(70), 0, math.radians(150)))
    active().data.energy = 0.5; active().data.angle = math.radians(30)

    # Render each model alone with its own framed camera, then tile into a contact sheet.
    import numpy as np
    TILE, COLS = 800, 3
    sc.render.resolution_x = sc.render.resolution_y = TILE
    bpy.ops.object.camera_add()
    cam = active(); cam.data.lens = 50
    sc.camera = cam
    tiles = []
    for o in objs:
        for other in objs:
            other.hide_render = other is not o
        o.location = (0, 0, 0)
        if o.name == "boost_ring":
            o.rotation_euler = (0, 0, math.radians(-55))
        if o.name == "rocket":
            o.location.z = 0.35
            o.rotation_euler = (0, math.radians(-10), math.radians(-25))
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
        center = sum(pts, Vector()) / 8
        radius = max((p - center).length for p in pts)
        dist = radius / math.tan(math.atan(18 / cam.data.lens)) * 1.25
        cam.location = center + Vector((0.45, -1.0, 0.55)).normalized() * dist
        cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
        path = os.path.join(OUT_PREVIEW, f"tile_{o.name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(path)
        tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(TILE, TILE, 4))
        bpy.data.images.remove(img)
        os.remove(path)
    rows = math.ceil(len(tiles) / COLS)
    sheet = np.ones((rows * TILE, COLS * TILE, 4), dtype=np.float32)
    for i, t in enumerate(tiles):
        r, c = divmod(i, COLS)
        y0 = (rows - 1 - r) * TILE  # image pixels are bottom-up
        sheet[y0:y0 + TILE, c * TILE:(c + 1) * TILE] = t
    out = bpy.data.images.new("sheet", COLS * TILE, rows * TILE, alpha=True)
    out.pixels = sheet.ravel()
    out.filepath_raw = os.path.join(OUT_PREVIEW, "props_preview.png")
    out.file_format = "PNG"
    out.save()

def main():
    reset()
    builders = [make_coin, make_boost_ring, make_mushroom, make_trampoline, make_slingshot,
                make_rock, make_tree_round, make_tree_pine, make_rocket, make_cactus, make_glider, make_coin_lite, make_snowman, make_sandcastle]
    # 只生成部分模型：blender ... --python gen_props.py -- sandcastle snowman（不重渲预览图）
    import sys
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if only:
        builders = [b for b in builders if b.__name__[5:] in only]
    objs = []
    for b in builders:
        o = b()
        export(o)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        print(f"[gen_props] {o.name}: {tris} tris")
        objs.append(o)
    if not only:
        setup_render(objs)
    print("[gen_props] done")

main()
