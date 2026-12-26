"""CHROME HELIX (world helix3d): the Blender-made hero assets.
  blender -b --factory-startup --python-exit-code 1 --python helix3d_blender.py -- <ABS out dir> [glb|hdr|all]
  gyro.glb   the chamber gyroscope (nested gimbal rings ringA..ringE + core, each its own node; unit outer radius 1) and
             the ring gate ('gate', unit radius 1). Geometry + material NAMES only (chrome / gunmetal / ember / crystal):
             the world shades them itself (cubemap chrome + fresnel), so there are no textures in the file.
  studio.hdr the chrome's environment: a black studio with crimson softboxes and warm strip lights, Cycles, equirect.
Heavy: hold the shared slot.
"""
import bpy, bmesh, sys, os, math, random
from math import sin, cos, pi, radians
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; WHAT = argv[1] if len(argv) > 1 else 'all'
os.makedirs(OUT, exist_ok=True); random.seed(7)
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)

def mat(name, col, metal, rough, emit=None, es=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = es
    return m
M = {'chrome': mat('chrome', (0.92, 0.9, 0.88), 1, 0.07), 'gunmetal': mat('gunmetal', (0.06, 0.05, 0.05), 1, 0.38),
     'ember': mat('ember', (0.4, 0.02, 0.01), 0, 0.3, (1, 0.22, 0.03), 6), 'crystal': mat('crystal', (0.5, 0.01, 0.02), 0, 0.1, (1, 0.05, 0.03), 4)}
MI = {k: i for i, k in enumerate(M)}

def revolve(bm, prof, segs, mats, R=0.0, dash=None):
    """prof: [(r, z)] closed loop; mats: one material per profile edge."""
    n = len(prof); rows = []
    for i in range(segs):
        a = 2 * pi * i / segs
        rows.append([bm.verts.new(((R + r) * cos(a), (R + r) * sin(a), z)) for r, z in prof])
    for i in range(segs):
        A, B = rows[i], rows[(i + 1) % segs]
        for k in range(n):
            f = bm.faces.new((A[k], B[k], B[(k + 1) % n], A[(k + 1) % n]))
            mk = mats[k]
            if dash and mk == 'ember' and (i % dash[0]) >= dash[1]: mk = 'gunmetal'
            f.material_index = MI[mk]

def paint(verts, mk):
    for f in set(f for v in verts for f in v.link_faces): f.material_index = MI[mk]

def box(bm, c, s, rz=0.0, mk='gunmetal', bevel=0.0):
    r = bmesh.ops.create_cube(bm, size=1.0)
    T = Matrix.Translation(c) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Diagonal((*s, 1))
    bmesh.ops.transform(bm, matrix=T, verts=r['verts']); paint(r['verts'], mk)
    if bevel:
        es = list(set(e for v in r['verts'] for e in v.link_edges))
        g = bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES')
        for f in g['faces']: f.material_index = MI[mk]

def cyl(bm, p0, p1, r, mk='chrome', segs=14, r2=None):
    d = Vector(p1) - Vector(p0); L = d.length
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=L)
    T = Matrix.Translation((Vector(p0) + Vector(p1)) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=T, verts=res['verts']); paint(res['verts'], mk)

def sphere(bm, c, r, mk='chrome', sub=2, scale=(1, 1, 1)):
    res = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Diagonal((*scale, 1)), verts=res['verts']); paint(res['verts'], mk)

def band_profile(w, h, groove=0.45, bev=0.22, inner=True, outer=False):
    """a bevelled box section (half width w radial, half height h axial) with a channel sunk in the inner face and
    the outer one (ember in it when asked). Returns the profile and one material per edge."""
    b = min(w, h) * bev; g = h * groove; d = w * 0.35
    P = [(w, -h + b), (w, -g), (w - d, -g), (w - d, g), (w, g), (w, h - b), (w - b, h), (-w + b, h), (-w, h - b),
         (-w, g), (-w + d, g), (-w + d, -g), (-w, -g), (-w, -h + b), (-w + b, -h), (w - b, -h)]
    Ms = ['chrome', 'gunmetal', 'ember' if outer else 'gunmetal', 'gunmetal', 'chrome', 'chrome', 'chrome', 'chrome', 'chrome',
          'gunmetal', 'ember' if inner else 'gunmetal', 'gunmetal', 'chrome', 'chrome', 'chrome', 'chrome']
    return P, Ms

def merge(bm, b2):
    tmp = bpy.data.meshes.new('t'); b2.to_mesh(tmp); b2.free(); bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)

def finish(name, bm, sharp=38):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in M.values(): me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=radians(sharp))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    print(name, 'tris', sum(len(p.vertices) - 2 for p in me.polygons)); return o

def ring(name, R, w, h, segs=128, blocks=0, teeth=0, pivot=None, pivR=None, dash=None, inner=True, outer=False, double=0.0):
    bm = bmesh.new(); P, Ms = band_profile(w, h, inner=inner, outer=outer)
    if double:
        for dz in (-double, double): revolve(bm, [(r, z + dz) for r, z in P], segs, Ms, R, dash)
        for i in range(24):
            a = 2 * pi * i / 24; cyl(bm, (R * cos(a), R * sin(a), -double), (R * cos(a), R * sin(a), double), w * 0.55, 'gunmetal', 8)
    else: revolve(bm, P, segs, Ms, R, dash)
    for i in range(blocks):                                   # clamp housings riding the ring
        a = 2 * pi * (i + 0.5) / blocks
        box(bm, (R * cos(a), R * sin(a), 0), (w * 2.7, w * 2.2, h * 2.6), a, 'gunmetal', bevel=w * 0.25)
        box(bm, ((R + w * 1.36) * cos(a), (R + w * 1.36) * sin(a), 0), (w * 0.12, w * 1.5, h * 1.5), a, 'ember')
        for sz in (-1, 1): cyl(bm, (R * cos(a), R * sin(a), sz * h * 1.25), (R * cos(a), R * sin(a), sz * h * 1.75), w * 0.6, 'chrome', 10)
    for i in range(teeth):                                    # gear teeth on the outer edge
        a = 2 * pi * i / teeth
        box(bm, ((R + w * 1.25) * cos(a), (R + w * 1.25) * sin(a), 0), (w * 0.7, 2 * pi * R / teeth * 0.5, h * 1.3), a, 'chrome')
    if pivot:                                                 # the axle stubs out to the parent ring
        ax = Vector((1, 0, 0)) if pivot == 'X' else Vector((0, 1, 0))
        for sg in (-1, 1):
            cyl(bm, ax * sg * (R - w), ax * sg * (pivR + 0.004), w * 0.55, 'chrome', 16)
            cyl(bm, ax * sg * (R + w * 0.6), ax * sg * (R + w * 2.2), w * 1.25, 'gunmetal', 16)
            cyl(bm, ax * sg * (pivR - w * 2.0), ax * sg * (pivR - w * 0.5), w * 1.1, 'gunmetal', 16)
            sphere(bm, ax * sg * (R + w * 2.2), w * 0.9, 'ember', 1)
    return finish(name, bm)

def build_glb():
    ring('ringA', 1.00, 0.040, 0.030, 160, blocks=20, inner=True, outer=True, dash=(8, 6))
    ring('ringB', 0.845, 0.030, 0.046, 144, teeth=96, pivot='X', pivR=0.96, dash=(6, 5))
    ring('ringC', 0.700, 0.050, 0.017, 128, blocks=8, pivot='Y', pivR=0.815, inner=True, outer=True)
    ring('ringD', 0.560, 0.026, 0.028, 112, teeth=60, pivot='X', pivR=0.65, dash=(4, 3))
    ring('ringE', 0.430, 0.016, 0.014, 96, pivot='Y', pivR=0.534, double=0.024)
    # the core: an ember crystal in a chrome cage on an axle, three ringed planets
    bm = bmesh.new()
    sphere(bm, (0, 0, 0), 0.115, 'crystal', 1, (1, 1, 1.3))
    for ax in ('X', 'Y', 'Z'):
        b2 = bmesh.new(); P, Ms = band_profile(0.008, 0.008, inner=False); revolve(b2, P, 64, Ms, 0.2)
        if ax != 'Z': bmesh.ops.transform(b2, matrix=Matrix.Rotation(pi / 2, 4, ax), verts=b2.verts)
        merge(bm, b2)
    cyl(bm, (0, 0, -0.40), (0, 0, 0.40), 0.012, 'chrome', 12)
    for sg in (-1, 1):
        cyl(bm, (0, 0, sg * 0.30), (0, 0, sg * 0.40), 0.03, 'chrome', 12, r2=0.0)
        cyl(bm, (0, 0, sg * 0.19), (0, 0, sg * 0.215), 0.06, 'gunmetal', 20)
        cyl(bm, (0, 0, sg * 0.215), (0, 0, sg * 0.225), 0.05, 'ember', 20)
    for i, (pr, pz, ps) in enumerate(((0.29, 0.02, 0.034), (0.33, -0.05, 0.026), (0.31, 0.08, 0.02))):
        a = 2.1 * i + 0.4; c = Vector((pr * cos(a), pr * sin(a), pz))
        sphere(bm, c, ps, 'chrome', 2); cyl(bm, (0, 0, pz * 0.3), c, 0.004, 'gunmetal', 6)
        b2 = bmesh.new(); P, Ms = band_profile(0.004, 0.0015, inner=False); revolve(b2, P, 32, ['ember'] * len(P), ps * 1.6)
        bmesh.ops.transform(b2, matrix=Matrix.Translation(c) @ Matrix.Rotation(0.5 + i, 4, 'X'), verts=b2.verts)
        merge(bm, b2)
    finish('core', bm, 30)
    # the ring gate: a heavy hoop with housings and inward blades, two thin outer hoops
    bm = bmesh.new(); P, Ms = band_profile(0.07, 0.05, inner=True, outer=False); revolve(bm, P, 160, Ms, 1.0, (10, 8))
    for R2, w2 in ((1.16, 0.012), (1.24, 0.008)):
        P2, M2 = band_profile(w2, w2, inner=False); revolve(bm, P2, 128, M2, R2)
    for i in range(12):
        a = 2 * pi * (i + 0.5) / 12
        box(bm, (cos(a), sin(a), 0), (0.2, 0.2, 0.13), a, 'gunmetal', bevel=0.02)
        box(bm, (1.105 * cos(a), 1.105 * sin(a), 0), (0.012, 0.15, 0.09), a, 'ember')
        cyl(bm, (1.08 * cos(a), 1.08 * sin(a), 0), (1.25 * cos(a), 1.25 * sin(a), 0), 0.014, 'chrome', 8)
        for sz in (-1, 1): cyl(bm, (cos(a), sin(a), sz * 0.06), (cos(a), sin(a), sz * 0.09), 0.06, 'chrome', 12)
    for i in range(24):
        a = 2 * pi * i / 24; L = 0.22 if i % 2 == 0 else 0.12
        cyl(bm, (0.93 * cos(a), 0.93 * sin(a), 0), ((0.93 - L) * cos(a), (0.93 - L) * sin(a), 0), 0.03, 'chrome', 4, r2=0.0)
    finish('gate', bm)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'gyro.glb'), export_format='GLB', export_apply=True, export_yup=True,
                              export_texcoords=False, export_tangents=False, export_animations=False)
    print('GLB', os.path.getsize(os.path.join(OUT, 'gyro.glb')))

def build_hdr():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.max_bounces = 2; S.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.0012, 0.001, 1)
    def panel(loc, size, col, power, soft=True):
        bpy.ops.mesh.primitive_plane_add(size=1, location=loc); o = bpy.context.object; o.scale = (size[0], size[1], 1)
        o.rotation_euler = (-Vector(loc)).to_track_quat('Z', 'Y').to_euler()
        m = bpy.data.materials.new('e'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*col, 1)
        if soft:      # a softbox: hot in the middle, falling off to the edges
            tc = nt.nodes.new('ShaderNodeTexCoord'); gr = nt.nodes.new('ShaderNodeTexGradient'); gr.gradient_type = 'QUADRATIC_SPHERE'
            mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (-0.5, -0.5, 0)
            mp2 = nt.nodes.new('ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (1.35, 1.35, 1)
            nt.links.new(tc.outputs['UV'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], mp2.inputs['Vector']); nt.links.new(mp2.outputs['Vector'], gr.inputs['Vector'])
            mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = power * 0.85; mul.inputs[2].default_value = power * 0.15
            nt.links.new(gr.outputs['Fac'], mul.inputs[0]); nt.links.new(mul.outputs[0], em.inputs['Strength'])
        else: em.inputs['Strength'].default_value = power
        nt.links.new(em.outputs[0], out.inputs['Surface']); o.data.materials.append(m)
    CR = (1.0, 0.045, 0.03); HOT = (1.0, 0.36, 0.08); WH = (1.0, 0.86, 0.72)
    panel((-9, 3, 2.5), (7, 11), CR, 9)            # big crimson softboxes left / right / overhead
    panel((9, -2, -1.5), (6, 10), CR, 7)
    panel((1, 2, 10), (9, 5), CR, 5)
    panel((-3, -10, 1), (10, 4), HOT, 4)           # an ember wash behind
    panel((2, 11, -3), (8, 3), HOT, 3)
    panel((0, 0, -11), (16, 16), (1.0, 0.1, 0.03), 0.7)   # floor glow
    for a, z, L in ((0.5, 3.5, 9), (2.6, -2.5, 7), (4.4, 5.0, 6), (5.6, -5.0, 8)):   # warm white strips: the silver in the chrome
        panel((8 * cos(a), 8 * sin(a), z), (0.28, L), WH, 30, soft=False)
    for i in range(14):                               # small hot kickers: pin highlights
        a = random.uniform(0, 2 * pi); z = random.uniform(-7, 7)
        panel((10 * cos(a), 10 * sin(a), z), (0.35, 0.35), WH if i % 3 else HOT, 45, soft=False)
    bpy.ops.object.camera_add(location=(0, 0, 0), rotation=(pi / 2, 0, 0)); cam = bpy.context.object; S.camera = cam
    cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'
    S.render.resolution_x = 1024; S.render.resolution_y = 512; S.render.image_settings.file_format = 'HDR'
    S.view_settings.view_transform = 'Raw'; S.render.filepath = os.path.join(OUT, 'studio.hdr'); bpy.ops.render.render(write_still=True)
    print('HDR', os.path.getsize(os.path.join(OUT, 'studio.hdr')))

if WHAT in ('glb', 'all'): build_glb()
if WHAT in ('hdr', 'all'): build_hdr()
print('DONE')
