# the night workshop: a coastal repair shop after closing time. Built, furnished and lit by script
import sys, math, random, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
R = random.Random(11)
def build(A, OUT, PIC, spp=64):
    s = Room(A, OUT, spp); X0, X1, Z0, Z1, H = -6.2, 6.2, -6.5, 6.0, 4.3
    s.decal_scale = (1/12.4, 1/12.5, 1); s.decal_off = (.5, .5, 0)
    m = s.mat
    m('floor', 'concrete_floor_worn_001', '#b4b0a8', rough_mul=.8, nor=.7, tile=3.1, decal=PIC+'floor.png', sat=.7)
    m('floor2', 'concrete_floor_worn_001', '#8f8c86', nor=.7, tile=3.1, sat=.7)
    m('low', 'PaintedBricks004', '#5b9e9a', tile=1.55, nor=1.2, sat=.35); m('high', 'PaintedBricks004', '#ddd7c6', tile=1.55, nor=1.2, sat=.35)
    m('red', 'PaintedBricks004', '#b3282a', tile=1.55, nor=1.0, sat=.3); m('bay', 'PaintedBricks004', '#5d6b66', tile=1.55, nor=1.2, sat=.35)
    m('deck', 'CorrugatedSteel005', '#4a4d50', tile=1.2, nor=1.4, sat=.4); m('beam', 'PaintedMetal004', '#3a3f45', tile=1.4, sat=.5); m('redpaint', 'PaintedMetal004', '#b52a22', tile=.9, sat=.5)
    m('yellow', 'PaintedMetal004', '#c98a14', tile=1.1, sat=.5); m('black', tint='#121316', rough=.45); m('rubber', 'rubber_tiles', '#3c3c3e', tile=1.0, nor=1.5); m('steel', 'PaintedMetal004', '#8b9094', tile=.8, metal=.35, sat=.3)
    m('grey', 'PaintedMetal004', '#7d8587', tile=.7, sat=.35); m('shutter', 'painted_metal_shutter', '#a9b0ae', tile=1.6, nor=1.3); m('wood', 'Wood066', '#a98058', tile=1.2); m('ply', 'Wood066', '#c9a77a', tile=1.6)
    m('asphalt', 'Concrete034', '#2c2c30', tile=3, nor=1.0, sat=.3); m('white', tint='#dcd8cf', rough=.6); m('alu', tint='#b9bdc2', rough=.32, metal=1); m('doorin', emit='#ff9d4d', L=.75); m('leaf', tint='#1d3a1c', rough=.6); m('trunk', tint='#4a3a2c', rough=.9)
    for n in 'tires oil brakes smoke hours parts line plate0 plate1 plate2 plate3 poster0 poster1 poster2'.split(): s.picture(n, PIC+n+'.png', rough=.45)
    s.picture('exit', PIC+'exit.png', glow=5); nt = s.picture('night', PIC+'night.jpg', glow=.42)
    # ---- floor (its own picture), the second bay's floor, the street
    me = D.meshes.new('floor'); me.from_pydata([P(X0, 0, Z1), P(X1, 0, Z1), P(X1, 0, Z0), P(X0, 0, Z0)], [], [(0, 1, 2, 3)]); me.materials.append(s.mats['floor'])
    a, l = me.uv_layers.new(name='UVMap'), me.uv_layers.new(name='LM')
    for k, (u, v) in enumerate([(X0, -Z1), (X1, -Z1), (X1, -Z0), (X0, -Z0)]): a.data[k].uv = (u, v+.25); l.data[k].uv = [(0, 0), (1, 0), (1, 1), (0, 1)][k]
    fl = D.objects.new('floor', me); s.sc.collection.objects.link(fl); s.floor = fl
    s.quad((X0, 0, 11.6), (5.4, 0, 0), (0, 0, -5.6), 'floor2', px=.6); s.quad((X1, -.01, 14), (24, 0, 0), (0, 0, -24), 'asphalt', px=.1)
    # ---- walls: blocks painted twice, a red line between; openings: the bay (left), the office door, the roller door (right)
    def wall(o, u, w, y0, y1, px=1.0):                         # a wall strip along u from o, in three paints
        for a, b, mt in ((0, 1.5, 'low'), (1.5, 1.62, 'red'), (1.62, H, 'high')):
            lo, hi = max(a, y0), min(b, y1)
            if hi > lo: s.quad((o[0], lo, o[2]), (u[0]*w, 0, u[2]*w), (0, hi-lo, 0), mt, uo=(o[0]*u[0]+o[2]*u[2], lo), px=px)
    bk = lambda x, w, y0=0, y1=H: wall((x+w, 0, Z1), (-1, 0, 0), w, y0, y1)          # back wall, seen from -z
    bk(X0, .3); bk(X0+.3, 4.7, 3.35, H); bk(-1.2, 5.75); bk(4.55, .95, 2.1, H); bk(5.5, .7)
    wall((X0, 0, Z1), (0, 0, -1), 12.5, 0, H, .7)                                          # left wall
    wall((X0, 0, Z0), (1, 0, 0), 12.4, 0, H, .55)                                           # front wall
    rt = lambda z, w, y0=0, y1=H: wall((X1, 0, z), (0, 0, 1), w, y0, y1)              # right wall
    rt(Z0, 5.5); rt(-1.0, 4.7, 3.15, H); rt(3.7, 2.3)
    for z, sg in ((-1.0, 1), (3.7, -1)): s.quad((X1+.35, 0, z) if sg > 0 else (X1, 0, z), (-.35*sg, 0, 0), (0, 3.15, 0), 'high')
    s.quad((X1, 3.15, -1.0), (.35, 0, 0), (0, 0, 4.7), 'high')
    # skirting, conduit, corner guards
    for (x, z, w, d) in ((1.68, Z1-.02, 5.7, .03), (5.85, Z1-.02, .66, .03)): s.box(x, .08, z, w, .16, d, 'black')
    s.box(X0+.02, .08, -.25, .03, .16, 12.5, 'black'); s.box(0, .08, Z0+.02, 12.4, .16, .03, 'black'); s.box(X1-.02, .08, -3.75, .03, .16, 5.5, 'black')
    for z in (-1.0, 3.7): s.box(X1-.03, 1.0, z, .12, 2.0, .12, 'yellow')
    for x in (X0+.3, -1.2): s.box(x, 1.0, Z1-.03, .12, 2.0, .12, 'yellow')
    # ceiling: a steel deck on beams, ducts, sprinkler line
    s.quad((X0, H, Z0), (12.4, 0, 0), (0, 0, 12.5), 'deck', px=.4)
    for z in (-5.2, -2.95, -.7, 1.55, 3.8, 5.8):
        s.box(0, H-.02, z, 12.4, .03, .2, 'beam'); s.box(0, H-.18, z, 12.4, .3, .025, 'beam'); s.box(0, H-.34, z, 12.4, .03, .2, 'beam')
    s.tube((X0, 3.72, 5.35), (X1, 3.72, 5.35), .05, 'redpaint'); s.tube((-3.1, 3.8, Z0), (-3.1, 3.8, Z1), .035, 'grey')
    for x in (-4.4, -.2, 3.9): s.tube((x, 3.72, 5.35), (x, H, 5.35), .02, 'redpaint', 6)
    for y, x in ((1.0, 4.28), (1.0, 3.98)): s.tube((x, 1.15, Z1-.05), (x, 3.9, Z1-.05), .022, 'grey', 6)
    s.box(4.13, 1.25, Z1-.07, .5, .7, .14, 'grey')
    # ---- the bay behind: a car on a two-post lift
    s.quad((-.8, 0, 11.6), (-5.4, 0, 0), (0, H, 0), 'bay', px=.6); s.quad((X0, 0, 11.6), (0, 0, -5.6), (0, H, 0), 'bay', px=.6); s.quad((-.8, 0, Z1+.3), (0, 0, 5.3), (0, H, 0), 'bay', px=.6); s.quad((X0, H, Z1), (5.4, 0, 0), (0, 0, 5.6), 'deck', px=.3)
    s.quad((-1.2, 0, Z1), (0, 0, .3), (0, 3.35, 0), 'high'); s.quad((X0+.3, 0, Z1+.3), (0, 0, -.3), (0, 3.35, 0), 'high'); s.quad((X0+.3, 3.35, Z1), (4.7, 0, 0), (0, 0, .3), 'high')
    for x in (-5.15, -1.95):
        q = 1 if x < -3 else -1
        s.box(x, 1.56, 8.7, .3, 3.12, .33, 'yellow'); s.box(x, .012, 8.7, .55, .024, .6, 'black'); s.box(x+q*.18, 1.42, 8.7, .1, .7, .26, 'black')
        for dz in (-1, 1): s.box(x+q*.62, 1.46, 8.7+dz*.62, 1.05, .09, .1, 'black', rotY=-q*dz*48); s.tube((x+q*.98, 1.5, 8.7+dz*1.02), (x+q*.98, 1.62, 8.7+dz*1.02), .07, 'black')
    s.box(-3.55, 3.08, 8.7, 3.2, .1, .22, 'yellow'); s.box(-1.9, 1.7, 8.47, .3, .45, .2, 'redpaint')
    s.prop('covered_car', -3.55, 1.6, 8.75, 0)
    # ---- the roller door, half up, and the street
    for k in range(6): s.box(X1+.1, 2.72+k*.082, 1.35, .03, .076, 4.68, 'shutter')
    s.box(X1+.18, 3.42, 1.35, .44, .44, 4.8, 'grey')
    for z in (-.97, 3.67): s.box(X1+.1, 1.55, z, .1, 3.1, .06, 'steel')
    s.quad((28, -4.4, -13), (0, 0, 30), (0, 10, 0), 'night', fit=True, px=.32)
    s.box(X1+1.4, .06, 1.35, 1.9, .14, 26, 'floor2', px=.15); s.box(13.5, .05, 2, .14, .02, 26, 'white', px=.15)
    s.prop('street_lamp_01', 10.6, 0, 4.6, -90, 1.25, keep=6000)
    def palm(x, z, h, lean, seed):
        q = random.Random(seed); pts = [(x+lean*(t/10)**2, h*t/10, z+.15*math.sin(t*.7)) for t in range(11)]
        for a, b in zip(pts, pts[1:]): s.tube(a, b, .13-.006*pts.index(a), 'trunk', 7)
        cx, cy, cz = pts[-1]
        for k in range(18):
            az = k*2.399; el = q.uniform(.1, 1.1); L = q.uniform(1.7, 2.5); prev = None
            for t in range(9):
                u = t/8; r = L*u*math.cos(el*(1-u*.4)); y = cy+L*(math.sin(el)*u-1.05*u*u); p = Vector((cx+r*math.cos(az), y, cz+r*math.sin(az)))
                if prev is not None:
                    d = (p-prev); sd = Vector((-math.sin(az), 0, math.cos(az))); wd = .42*math.sin(math.pi*min(1, u*.92+.06))
                    for sg in (-1, 1): s.quad(prev, d, sd*sg*wd+Vector((0, -wd*.55, 0)), 'leaf')
                prev = p
    palm(9.6, -.9, 5.2, .7, 1); palm(12.2, 6.6, 6.2, -.6, 2); palm(16, 1.6, 5.6, .4, 3)
    # ---- back wall, left to right as the camera sees it: tire rack, lockers, door
    for x in (.2, 2.25):
        for z in (5.35, 5.9): s.tube((x, 0, z), (x, 2.3, z), .024, 'redpaint')
    for y in (.32, 1.02, 1.72):
        for z in (5.42, 5.83): s.tube((.2, y, z), (2.25, y, z), .02, 'redpaint')
    s.tube((.2, 2.28, 5.35), (2.25, 2.28, 5.35), .02, 'redpaint'); s.tube((.2, 2.28, 5.9), (2.25, 2.28, 5.9), .02, 'redpaint')
    for y in (.32, 1.02, 1.72):
        for k in range(8 if y < 1.7 else 6): s.prop('old_tyre', .38+k*.245+R.uniform(-.015, .015), y+.31, 5.62, 90+R.uniform(-4, 4), 1.02, keep=1300, px=.55)
    s.prop('cardboard_box_01', .55, 2.3, 5.6, 8, .95, keep=900, px=.6); s.prop('cardboard_box_01', 1.1, 2.3, 5.62, 95, .8, keep=900, px=.6)
    for k in range(4):                                                              # lockers with vents and handles
        x = 2.75+k*.42; s.box(x, .98, 5.76, .405, 1.86, .46, 'grey'); s.box(x, .98, 5.52, .38, 1.8, .02, 'grey'); s.box(x+.13, 1.0, 5.5, .02, .12, .02, 'black')
        for v in range(4): s.box(x, 1.62+v*.035, 5.508, .2, .01, .01, 'black'); s.box(x, .3+v*.035, 5.508, .2, .01, .01, 'black')
    s.prop('metal_toolbox', 2.8, 1.91, 5.72, 185, 1.0, keep=5000); s.prop('boombox', 3.45, 1.91, 5.72, 178, .95, keep=5000); s.prop('cardboard_box_01', 4.05, 1.91, 5.72, 20, .9, keep=900, px=.6)
    s.box(4.5, 1.06, Z1-.01, .1, 2.2, .1, 'white'); s.box(5.55, 1.06, Z1-.01, .1, 2.2, .1, 'white'); s.box(5.02, 2.15, Z1-.01, 1.15, .1, .1, 'white')
    s.quad((5.5, 0, Z1+1.6), (-.95, 0, 0), (0, 2.1, 0), 'doorin'); s.quad((4.55, 0, Z1+1.6), (.95, 0, 0), (0, 0, -1.6), 'floor2')
    for x, sg in ((4.55, 1), (5.5, -1)): s.quad((x, 0, Z1 if sg > 0 else Z1+1.6), (0, 0, 1.6*sg), (0, 2.1, 0), 'high')
    s.box(5.4, 1.02, Z1+.46, .045, 2.02, .9, 'ply', rotY=9)
    s.box(5.02, 2.52, Z1-.05, .46, .22, .08, 'black'); s.quad((5.23, 2.42, Z1-.092), (-.42, 0, 0), (0, .2, 0), 'exit', fit=True)
    sg = lambda n, x, y, w, h, z=Z1-.02, r=0: s.quad((x+w/2*math.cos(math.radians(r)), y-h/2+w/2*math.sin(math.radians(r))*.0, z), (-w, 0, 0), (0, h, 0), n, fit=True, px=2.2)
    sg('tires', 1.2, 3.22, 1.75, .7); sg('plate0', 3.0, 2.45, .33, .165); sg('plate1', 3.38, 2.45, .33, .165); sg('plate2', 3.76, 2.45, .33, .165); sg('oil', -.42, 2.72, .8, .8); sg('smoke', 4.13, 2.2, .4, .3); sg('hours', 5.86, 1.95, .34, .46)
    s.prop('wall_clock', 5.02, 3.1, Z1-.03, 180, 1.25, keep=2500); s.prop('fire_alarm', 5.75, 2.55, Z1-.02, 180); s.prop('korean_fire_extinguisher_01', 4.33, 0, 5.72, 170, keep=4000)
    s.prop('hand_truck', -.55, 0, 5.55, 172, keep=5000); s.prop('propane_tank', -.95, 0, 5.6, 0); s.prop('propane_tank', -.98, 0, 5.05, 60)
    s.prop('industrial_wall_lamp', 4.36, 3.02, Z1-.02, 180, keep=2200)
    # ---- right wall: shelves by the corner, drums, air line; past the door: posters, vending of parts, fan
    s.prop('steel_frame_shelves_01', 5.9, 0, 4.85, -90, .1, keep=3500)
    for y, z, i, r in ((.38, 4.6, 'plastic_crate_02', -85), (.38, 5.1, 'cardboard_box_01', -100), (.95, 4.55, 'industrial_pastic_container', -90), (.95, 5.12, 'oil_tin', 20), (.95, 5.28, 'oil_tin', 70), (1.52, 4.7, 'cardboard_box_01', -80), (1.52, 5.15, 'metal_jerrycan_green', 5)): s.prop(i, 5.9, y, z, r, .92, keep=1800, px=.6)
    s.prop('Barrel_01', 5.75, 0, -1.55, 20, keep=1600); s.prop('Barrel_02', 5.7, 0, -2.2, 80, keep=1700); s.prop('Barrel_01', 5.2, 0, -1.95, 130, keep=1600)
    for k, (n, z) in enumerate((('poster0', -3.1), ('poster1', -3.95), ('poster2', -4.8))): s.quad((X1-.02, 1.35+.05*(k % 2), z-.33), (0, 0, .66), (0, .94, 0), n, fit=True, px=1.5)
    s.quad((X1-.02, 2.75, -4.9), (0, 0, 1.9), (0, .72, 0), 'parts', fit=True, px=1.5)
    s.prop('plastic_monobloc_chair_01', 5.5, 0, -3.5, -70); s.prop('metal_trash_can', 5.55, 0, -5.4, -90, .8, keep=6000); s.prop('security_camera_01', 5.95, 3.55, 4.1, -140, keep=3500)
    # ---- left wall: bench, pegboard, tool chests under a work lamp
    s.box(-5.82, .9, -1.2, .74, .055, 3.3, 'wood'); s.box(-5.82, .25, -1.2, .7, .03, 3.2, 'ply')
    for z in (-2.8, -1.2, .4):
        for x in (-6.12, -5.5): s.box(x, .44, z, .06, .88, .06, 'steel')
    s.box(X0+.03, 1.72, -1.2, .02, 1.15, 2.9, 'ply')
    for z, y, i, r in ((-2.4, 1.85, 'ratchet_wrench', 90), (-2.15, 1.85, 'adjustable_wrench', 90), (-1.9, 1.85, 'pipe_wrench', 90), (-1.62, 1.85, 'pliers', 90), (-1.4, 1.85, 'adjustable_wrench', 90), (-.35, 1.55, 'crowbar_01', 90), (-.12, 1.5, 'bolt_cutters_01', 90), (.1, 1.5, 'sledgehammer_01', 90)): s.prop(i, X0+.07, y-.12, z, r, 1.15, keep=2000, px=.7)
    for k in range(6): s.prop('combination_wrench', X0+.06, 1.95, -1.15+k*.1, 90, .8+.08*k, keep=900, rotX=90, px=.6)
    s.prop('bench_vice_01', -5.72, .93, .1, 75); s.prop('old_drill_press', -5.95, .93, -2.55, 90, keep=8000); s.prop('spray_paint_bottles', -5.9, .93, -1.9, 80, keep=3500); s.prop('spray_paint_bottles_02', -5.85, .93, -1.55, 120, keep=3500); s.prop('Drill_01', -5.65, .93, -1.1, 30); s.prop('lubricant_spray', -5.95, .93, -.8, 0, keep=2000); s.prop('oil_tin', -5.9, .93, -.55, 60, keep=1400)
    s.prop('industrial_pastic_container', -5.85, .27, -2.2, 90, keep=2000, px=.6); s.prop('plastic_crate_03', -5.85, .27, -.6, 80, keep=2500, px=.6); s.prop('plastic_crate_02', -5.85, .27, .1, 95, keep=2200, px=.6)
    s.prop('metal_tool_chest', -5.85, 0, 1.15, 90, 1.25, keep=8000); s.prop('steel_frame_shelves_03', -5.8, 0, 3.0, 90, 1, keep=6000, px=.8)
    s.prop('utility_box_02', -5.9, 0, 4.9, 90, keep=4000); s.prop('ladder_sectioned_01', -6.05, 0, -3.6, 90, 1.25, keep=7000); s.prop('garden_hose_wall_mounted_01', -6.05, 1.2, -4.6, 90, keep=5000); s.prop('portable_welding_cart', -5.7, 0, -5.4, 70, keep=11000)
    s.quad((X0+.02, 2.9, -.25), (0, 0, -1.9), (0, .63, 0), 'line', fit=True, px=1.5); s.quad((X0+.02, 2.55, 3.55), (0, 0, -1.2), (0, .8, 0), 'brakes', fit=True, px=1.5)
    # ---- front wall (behind the camera, seen in the paint)
    s.prop('rollershutter_door', -2.2, 0, Z0+.02, 0, 1.25); s.prop('worn_metal_rack', 1.3, 0, -6.15, 0, keep=5000); s.prop('worn_metal_rack', 2.4, 0, -6.15, 0, keep=5000); s.prop('modular_industrial_pipes_01', 4.4, 0, -6.3, 0, keep=7000); s.prop('exterior_aircon_unit', 1.4, 3.0, -6.3, 0, keep=6000)
    for k in range(4): s.prop('old_tyre', 3.4, .08+k*.16, -5.9, 0, 1.02, keep=1300, rotX=90, px=.55)
    # ---- things standing round the car
    s.box(-3.35, .012, .9, 1.25, .022, 2.4, 'rubber'); s.box(3.3, .012, -2.2, 1.25, .022, 2.2, 'rubber', rotY=6)
    s.prop('tool_cart', 3.55, 0, 2.75, -28, keep=12000); s.prop('portable_generator', -5.05, 0, 5.2, 30, keep=9000); s.prop('metal_stool_02', -5.45, 0, 2.05, 15, keep=4000); s.prop('tire_pump', 2.9, 0, 4.7, 200, keep=4000)
    s.prop('WetFloorSign_01', 4.85, 0, 2.3, -60); s.prop('WetFloorSign_01', -2.9, 0, 4.9, 200); s.prop('wooden_crate_02', 4.3, 0, 4.55, -5, keep=3000); s.prop('cement_bag', -5.3, 0, 5.6, 30); s.prop('trashbag', -1.55, 0, 5.6, 40, .95); s.prop('plastic_broom', 5.95, 0, 4.05, -80, keep=5000)
    for x, z, r in ((-2.95, 2.9, 0), (-2.55, 3.25, 40), (2.75, -4.3, 10)):         # jack stands
        for k in range(4): a = math.radians(r+45+90*k); s.tube((x+.13*math.cos(a), 0, z+.13*math.sin(a)), (x+.03*math.cos(a), .28, z+.03*math.sin(a)), .013, 'redpaint', 5)
        s.tube((x, .2, z), (x, .4, z), .022, 'steel', 8); s.box(x, .41, z, .1, .02, .05, 'steel', rotY=r)
    # the creeper, a floor jack, an air hose
    s.box(4.55, .1, -4.55, .56, .045, 1.15, 'redpaint', rotY=28); s.box(4.33, .135, -4.97, .4, .06, .2, 'black', rotY=28)
    for dx, dz in ((-.2, -.5), (.2, -.5), (-.2, .5), (.2, .5)): a = math.radians(28); s.tube((4.55+dx*math.cos(a)+dz*math.sin(a), 0, -4.55-dx*math.sin(a)+dz*math.cos(a)), (4.55+dx*math.cos(a)+dz*math.sin(a), .075, -4.55-dx*math.sin(a)+dz*math.cos(a)), .03, 'black', 8)
    hose = [(2.6+.9*math.sin(t*.55)+t*.09, .012, 3.4-t*.36+.25*math.sin(t*.9)) for t in range(24)]
    for a, b in zip(hose, hose[1:]): s.tube(a, b, .011, 'redpaint', 5)
    cord = [(-2.6-.5*math.sin(t*.4), .01, 5.3-t*.28) for t in range(18)]
    for a, b in zip(cord, cord[1:]): s.tube(a, b, .009, 'black', 5)
    # ---- LIGHT. Twin tubes over the car in a hood, two LED stands, the bench tube, neon, the EXIT sign, the street
    WH, LED = '#e4edff', '#f3f7ff'
    for x in (-1.75, 1.75):
        s.box(x, 3.36, .3, .34, .03, 5.0, 'white'); [s.box(x+q*.17, 3.31, .3, .012, .12, 5.0, 'white') for q in (-1, 1)]
        for z in (-1.6, 2.2): s.tube((x, 3.37, z), (x, H, z), .008, 'black', 5)
        for q in (-1, 1): s.lamp(f'tube{x}{q}', x+q*.07, 3.305, .3, .045, .045, 4.9, WH, 62, faces=['-x', '+x', '-y', '-z', '+z'])
    for n, x, z, ry in (('ledA', -5.45, 3.9, 128), ('ledB', 5.0, -5.45, -40)):
        a = math.radians(ry); fx, fz = math.sin(a), math.cos(a)
        s.box(x-fx*.03, 1.45, z-fz*.03, .27, 1.62, .05, 'black', rotY=ry); s.lamp(n, x, 1.45, z, .22, 1.55, .012, LED, 42, rotY=ry, faces=['+z'])
        s.tube((x-fx*.05, 0.3, z-fz*.05), (x-fx*.05, 1.0, z-fz*.05), .016, 'black', 8)
        for k in range(3): b = a+math.radians(60+120*k); s.tube((x-fx*.05, .42, z-fz*.05), (x-fx*.05+.42*math.sin(b), .02, z-fz*.05+.42*math.cos(b)), .012, 'black', 6)
    s.box(1.2, 3.86, 5.62, 1.7, .05, .16, 'black'); [s.tube((x, 3.9, 5.62), (x, 3.9, 6.0), .014, 'black', 6) for x in (.6, 1.8)]; s.lamp('signs', 1.2, 3.825, 5.62, 1.6, .02, .09, '#ffb877', 42, faces=['-y', '+z'])
    s.box(-5.95, 2.42, -1.2, .12, .06, 1.9, 'white'); s.lamp('bench', -5.95, 2.375, -1.2, .05, .03, 1.8, '#fff0d8', 45, faces=['-y', '-x', '+x', '-z', '+z'])
    s.lamp('bayTube', -3.55, 3.95, 7.3, 2.6, .045, .05, '#b8ffe6', 46, faces=['-y', '-z', '+z']); s.lamp('bayTube2', -5.95, 2.6, 9.0, .04, .05, 2.4, '#ff7a3c', 16, faces=['+x', '-y'])
    PK, CY = '#ff1f86', '#12c8ff'
    s.neon('neonP', [(2.55, 3.21, Z1-.06), (2.55, 2.83, Z1-.06), (4.16, 2.83, Z1-.06), (4.16, 3.21, Z1-.06), (2.55, 3.21, Z1-.06)], .014, CY, 30)
    for k, pts in enumerate(NEON_WORD('VICE VERSA', 2.66, 2.925, .19, .15)): s.neon(f'neonW{k}', [(x, y, Z1-.06) for x, y in pts], .010, PK, 30)
    z0, z1 = -.94, 3.64; s.neon('neonDoor', [(X1-.05, .06, z0), (X1-.05, 3.1, z0), (X1-.05, 3.1, z1), (X1-.05, .06, z1)], .016, CY, 24)
    s.lamp('street', 10.2, 4.62, 4.6, .3, .06, .5, '#ff9a4a', 150, faces=['-y', '-z', '+z', '-x', '+x']); s.lamp('sign2', 13.5, 2.9, -3.8, .06, .05, 2.6, '#ff2f8a', 40, faces=['-x', '-y'])
    for k, pts in enumerate(NEON_WORD('MOTEL', 0, 0, .8, .74)): s.neon(f'motel{k}', [(16.5, 3.0+v, 7.2+(3.7-u)) for u, v in pts], .03, '#ff3b6e', 26)
    s.box(16.75, 3.4, 9.0, .2, 1.3, 4.3, 'black', px=.2); [s.box(16.75, 1.4, z, .16, 2.9, .16, 'black', px=.2) for z in (7.8, 10.2)]
    s.lamp('sky', 14, 9, 1, 14, .02, 16, '#4a4cc0', .16, faces=['-y'])
    return s
# single-stroke letters for neon tubing: each letter as lines on a 0-1 grid
L = {'V': [[(0, 1), (.5, 0), (1, 1)]], 'I': [[(.5, 1), (.5, 0)]], 'C': [[(1, .82), (.72, 1), (.28, 1), (0, .75), (0, .25), (.28, 0), (.72, 0), (1, .18)]], 'E': [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, .52), (.8, .52)]],
     'R': [[(0, 0), (0, 1), (.75, 1), (1, .8), (.9, .55), (0, .5)], [(.5, .5), (1, 0)]], 'S': [[(1, .84), (.7, 1), (.25, 1), (0, .78), (.2, .55), (.8, .46), (1, .23), (.74, 0), (.28, 0), (0, .16)]], 'A': [[(0, 0), (.5, 1), (1, 0)], [(.2, .38), (.8, .38)]], ' ': [],
     'M': [[(0, 0), (0, 1), (.5, .35), (1, 1), (1, 0)]], 'O': [[(.3, 0), (0, .3), (0, .7), (.3, 1), (.7, 1), (1, .7), (1, .3), (.7, 0), (.3, 0)]], 'T': [[(0, 1), (1, 1)], [(.5, 1), (.5, 0)]], 'L': [[(0, 1), (0, 0), (1, 0)]]}
def NEON_WORD(t, x, y, h, step):                                                     # mirrored: read from inside the room (looking at +z, x runs to the left)
    out = []; n = len(t)
    for k, c in enumerate(t):
        x0 = x+(n-1-k)*step
        for ln in L[c]: out.append([(x0+(1-u)*step*.68, y+v*h) for u, v in ln])
    return out
def car(s, col='#7a0c12'):                                                           # a stand-in body to judge the light
    m = D.materials.new('paint'); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(col), 1); b.inputs['Metallic'].default_value = .75; b.inputs['Roughness'].default_value = .35; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
    k = D.materials.new('blk'); q = k.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (.01, .01, .012, 1); q.inputs['Roughness'].default_value = .3; out = []
    def blob(w, h, d, x, y, z, mt, lv=4, top=1.0):
        O.mesh.primitive_cube_add(size=1); o = s.VL.objects.active; o.scale = (w, d, h); O.object.transform_apply(scale=True)
        for v in o.data.vertices:
            if v.co.z > 0: v.co.x *= top; v.co.y *= top*.92
        o.location = P(x, y, z); f = o.modifiers.new('b', 'BEVEL'); f.width = .16; f.segments = 6; u = o.modifiers.new('s', 'SUBSURF'); u.levels = u.render_levels = 2; o.data.materials.append(mt); O.object.shade_smooth(); out.append(o)
    blob(1.98, .62, 4.7, 0, .50, 0, m); blob(1.62, .56, 2.4, 0, .96, .25, k, top=.72)
    for x in (-.86, .86):
        for z in (-1.42, 1.38): O.mesh.primitive_cylinder_add(radius=.35, depth=.26, location=P(x, .35, z), rotation=(0, math.pi/2, 0)); s.VL.objects.active.data.materials.append(k); out.append(s.VL.objects.active)
    return out
if __name__ == '__main__':
    A, OUT, PIC, WHAT = sys.argv[1:5]; import time; t = time.time()
    s = build(A, OUT, PIC); o = s.shell(4096); print('built', round(time.time()-t, 1), 's; charts', len(s.charts), 'density', round(s.density), 'props', len(s.props), 'tris', sum(len(p.data.polygons) for p in s.props), flush=True)
    C = car(s)
    shots = dict(hero=((-3.2, 1.70, -3.8), (0, .78, 0)), side=((-5.4, 1.5, .3), (0, .8, .2)), rear=((3.6, 1.6, 5.2), (0, .7, 0)), front=((.4, 1.1, -5.6), (0, .8, 0)), left=((4.9, 1.7, -3.2), (-1, .9, 0)), top=((-4.2, 3.4, -5.2), (.5, .6, .8)))
    W, H, SP = (int(v) for v in (sys.argv[5:8] if len(sys.argv) > 7 else (960, 540, 64)))
    for n in WHAT.split(','):
        t = time.time(); s.shot(n, *shots[n], w=W, h=H, spp=SP); print(n, round(time.time()-t, 1), 's', flush=True)
