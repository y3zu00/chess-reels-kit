# Builds a player for the promos with MakeHuman (MPFB in Blender, CC0 assets) and exports it as public/opponents/<name>.glb.
# blender --background --python scripts/make-opponent.py -- vince          (a recipe from scripts/opponents.json)
# blender --background --python scripts/make-opponent.py -- '<json>'      (a new one)
#   json: {"name": "vince", "macro": {...MakeHuman macros...}, "skin": "...", "hair": "...", "clothes": ["..."],
#          "eyebrows": "eyebrow001", "eyelashes": "eyelashes01", "eyes": "brown"}
# Needs the MPFB add-on and MakeHuman's CC0 asset pack loaded into it once (see the README).
import bpy, importlib, json, os, sys

base = "bl_ext.user_default.mpfb"
HumanService = importlib.import_module(base + ".services.humanservice").HumanService
LocationService = importlib.import_module(base + ".services.locationservice").LocationService
arg = sys.argv[sys.argv.index("--") + 1]
if arg.lstrip().startswith("{"):
    spec = json.loads(arg)
else:  # a name from the recipe book
    spec = dict(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "opponents.json")))[arg], name=arg)
data = LocationService.get_user_data()
out = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "opponents", spec["name"] + ".glb"))

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

macro = {"gender": 0.5, "age": 0.5, "muscle": 0.5, "weight": 0.5, "proportions": 0.5, "height": 0.5, "cupsize": 0.5, "firmness": 0.5,
         "race": {"asian": 0.33, "caucasian": 0.34, "african": 0.33}}
macro.update(spec.get("macro", {}))
body = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
body.name = spec["name"]
HumanService.set_character_skin(os.path.join(data, "skins", spec["skin"], spec["skin"] + ".mhmat"), body, skin_type="GAMEENGINE", material_instances=False)
HumanService.add_builtin_rig(body, "game_engine")  # before the clothes, hair and eyes, so they get skinned to it too

def add(kind, folder, name):
    f = os.path.join(data, folder, name, name + ".mhclo")
    if not os.path.exists(f):
        raise SystemExit(f"missing {f}")
    HumanService.add_mhclo_asset(f, body, asset_type=kind, subdiv_levels=0, material_type="MAKESKIN")

add("Eyes", "eyes", "high-poly")
add("Eyebrows", "eyebrows", spec.get("eyebrows", "eyebrow001"))
add("Eyelashes", "eyelashes", spec.get("eyelashes", "eyelashes01"))
if spec.get("hair"):
    add("Hair", "hair", spec["hair"])
for c in spec.get("clothes", []):
    add("Clothes", "clothes", c)

# eye colour: swap the eye material's iris texture
if spec.get("eyes"):
    iris = os.path.join(data, "eyes", "materials", spec["eyes"] + "_eye.png")
    for o in bpy.data.objects:
        if o.type == "MESH" and "high-poly" in o.name.lower():
            for slot in o.material_slots:
                for n in (slot.material.node_tree.nodes if slot.material and slot.material.use_nodes else []):
                    if n.type == "TEX_IMAGE" and n.image and "eye" in n.image.name.lower():
                        n.image = bpy.data.images.load(iris, check_existing=True)

os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in bpy.data.objects:
    o.hide_set(False)
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_apply=True, export_animations=False,
                          export_morph=False, export_skins=True, export_yup=True, export_image_format="JPEG", export_jpeg_quality=88)
print("EXPORTED", out, os.path.getsize(out))
for o in bpy.data.objects:
    print("OBJ", o.type, o.name, len(o.data.vertices) if o.type == "MESH" else "", [s.material.name for s in o.material_slots if s.material] if o.type == "MESH" else "")
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
print("BONES", [b.name for b in arm.data.bones])
