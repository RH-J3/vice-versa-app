# fetches the free parts (Poly Haven CC0 models and surfaces, ambientCG CC0 surfaces) for our rooms
import json, os, sys, urllib.request, concurrent.futures as cf, zipfile, io
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'room-bake/1.0'}
def get(u, tries=3):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e: err = e
    raise err
MODELS = '''covered_car modular_airduct_circular_01 steel_frame_shelves_03 steel_frame_shelves_01 metal_tool_chest tool_cart metal_toolbox
portable_welding_cart Barrel_01 Barrel_02 old_tyre rusted_wheel_rim_01 bench_vice_01 old_drill_press boombox spray_paint_bottles spray_paint_bottles_02 lubricant_spray
oil_tin Drill_01 ratchet_wrench adjustable_wrench combination_wrench pliers screwdrivers_02 pipe_wrench plastic_crate_02 plastic_crate_03 industrial_pastic_container cardboard_box_01
metal_jerrycan_green metal_stool_02 mounted_fluorescent_lights industrial_wall_lamp modular_electric_cables power_box_01 utility_box_02
korean_fire_extinguisher_01 security_camera_01 ladder_sectioned_01 garden_hose_wall_mounted_01 hand_truck WetFloorSign_01 wooden_crate_02 street_lamp_01
wall_clock worn_metal_rack propane_tank portable_generator modular_industrial_pipes_01 trashbag plastic_monobloc_chair_01 exterior_aircon_unit hanging_industrial_lamp
cement_bag tire_pump fire_alarm sledgehammer_01 crowbar_01 bolt_cutters_01 plastic_broom metal_trash_can rollershutter_door television_02 security_light'''.split()
MODELS += '''mid_century_lounge_chair modern_arm_chair_01 side_table_01 ClassicNightstand_01 modern_wooden_cabinet ornate_mirror_01 throw_pillows_01 desk_lamp_arm_01
potted_plant_04 calathea_orbifolia_01 pachira_aquatica_01 vintage_suitcase wicker_basket_01 hanging_picture_frame_01 hanging_picture_frame_02 hanging_picture_frame_03 standing_picture_frame_01
fishermans_hat rubber_boots digital_wrist_watch round_spectacles Ukulele_01 american_football baseball_bat alarm_clock_01 wine_bottles_01 bronze_shark_statue lambis_shell gamepad gaming_console
postcard_set_01 ceiling_fan lifebuoy baseball_01'''.split()                    # the dressing room
TEX = 'concrete_floor_worn_001 painted_metal_shutter rubber_tiles'.split()
TEX += '''white_planks_clean painted_plaster_wall plank_flooring_03 wood_floor_worn dirty_carpet denim_fabric denim_fabric_03 cotton_jersey jersey_melange rough_linen floral_jacquard
gingham_check knitted_fleece velour_velvet fabric_leather_01 brown_leather crepe_satin wool_boucle quatrefoil_jacquard_fabric poly_wool_herringbone wood_table_001'''.split()
ACG = 'PaintedBricks004 CorrugatedSteel005 PaintedMetal004 Wood066 DiamondPlate008C Leaking004 Concrete034'.split()
def model(i):
    d = f'{OUT}/{i}'; f = f'{d}/{i}.gltf'
    if os.path.exists(f + '.ok'): return i
    j = json.loads(get('https://api.polyhaven.com/files/' + i))['gltf']['1k']['gltf']
    os.makedirs(d, exist_ok=True); open(f, 'wb').write(get(j['url']))
    for k, v in j['include'].items():
        p = f'{d}/{k}'; os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(get(v['url']))
    open(f + '.ok', 'w').close(); return i
def tex(i):
    d = f'{OUT}/tex_{i}'; os.makedirs(d, exist_ok=True)
    j = json.loads(get('https://api.polyhaven.com/files/' + i))
    if os.path.exists(f'{d}/col.jpg'): return i
    for k, n in (('Diffuse', 'col'), ('Rough', 'rough'), ('nor_gl', 'nor')):
        if k in j: open(f'{d}/{n}.jpg', 'wb').write(get(j[k]['2k']['jpg']['url']))
    return i
def acg(i):
    d = f'{OUT}/tex_{i}'; os.makedirs(d, exist_ok=True)
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={i}_1K-JPG.zip')))
    for n in z.namelist():
        for k, o in (('_Color.', 'col'), ('_Roughness.', 'rough'), ('_NormalGL.', 'nor'), ('_Opacity.', 'alpha')):
            if k in n: open(f'{d}/{o}.jpg', 'wb').write(z.read(n))
    return i
FONTS = dict(BebasNeue='bebasneue/BebasNeue-Regular', Bungee='bungee/Bungee-Regular', AlfaSlabOne='alfaslabone/AlfaSlabOne-Regular', BowlbyOne='bowlbyone/BowlbyOne-Regular')   # OFL, for the signs
def ttf(i):
    os.makedirs(f'{OUT}/fonts', exist_ok=True); open(f'{OUT}/fonts/{i}.ttf', 'wb').write(get(f'https://raw.githubusercontent.com/google/fonts/main/ofl/{FONTS[i]}.ttf')); return i
with cf.ThreadPoolExecutor(12) as ex:
    for fu, n in [(ex.submit(model, m), m) for m in MODELS] + [(ex.submit(tex, m), m) for m in TEX] + [(ex.submit(acg, m), m) for m in ACG] + [(ex.submit(ttf, m), m) for m in FONTS]:
        try: fu.result()
        except Exception as e: print('MISSING', n, e)
print('ok', len(os.listdir(OUT)))
