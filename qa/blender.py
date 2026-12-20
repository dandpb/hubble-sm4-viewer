"""Convert the exported glTF scene into an editable, packed Blender project.

Run from Blender in background mode with --factory-startup --python-exit-code 1.
Optional arguments following -- are input.glb and output.blend.
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector


BASE = Path(__file__).resolve().parents[1]
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SOURCE = Path(ARGS[0]) if ARGS else BASE / "Hubble-SM4.glb"
OUTPUT = Path(ARGS[1]) if len(ARGS) > 1 else SOURCE.with_suffix(".blend")

# GLTF's Y-up layout becomes X, -Z, Y in Blender.
AXES = {"x": (0, 1), "y": (2, 1), "z": (1, -1)}
PANELS = {
    "aperture": "01 Aperture door",
    "battery": "02 Battery module | Bay 2",
    "data": "03 SI C&DH | Bay 10",
    "wfc3": "04 WFC3 drawer",
    "cos": "05 COS and ACS",
    "stis": "06 STIS and NICMOS",
}


def collection(parent, name):
    child = bpy.data.collections.new(name)
    parent.children.link(child)
    return child


def move(obj, target):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    target.objects.link(obj)


def assemble(scene, imported):
    # Object parenting preserves local coordinates. Collections offer independent
    # viewport visibility for the tube, the optics, the bays, and the appendages.
    roots = [obj for obj in imported if obj.parent is None]
    control = bpy.data.objects.new("Hubble | Panel controls", None)
    scene.collection.objects.link(control)
    control.empty_display_size = 0.3
    for obj in roots:
        obj.parent = control
    for obj in imported:
        if obj.type == "EMPTY":
            obj.empty_display_size = 0.09
    sections = list(roots)
    while len(sections) == 1 and sections[0].type == "EMPTY" and sections[0].children:
        move(sections[0], scene.collection)
        sections = list(sections[0].children)
    assembly = collection(scene.collection, "Hubble | SM4 flight hardware")
    for section in sections:
        target = collection(assembly, section.name)
        for obj in [section, *section.children_recursive]:
            move(obj, target)
    for old in list(bpy.data.collections):
        if not old.children and not old.objects:
            bpy.data.collections.remove(old)
    return control


def rig_panels(control, imported):
    for part, label in PANELS.items():
        value = float(part == "aperture")
        control[label] = value
        control.id_properties_ui(label).update(
            default=value, min=0., max=1., soft_min=0., soft_max=1.,
            description="0 closes the panel. 1 fully opens it for inspection.",
            subtype="FACTOR",
        )
    joints = []
    for obj in imported:
        joint = obj.get("joint")
        if joint is None:
            continue
        label = PANELS[joint["id"]]
        index, sign = AXES[joint["axis"]]
        start = sign * float(joint["rest"])
        delta = sign * float(joint["travel"])
        if joint["prop"] == "rotation":
            obj.rotation_mode = "XYZ"
            channel = "rotation_euler"
        else:
            channel = "location"
        driver = obj.driver_add(channel, index).driver
        driver.type = "SCRIPTED"
        variable = driver.variables.new()
        variable.name = "amount"
        variable.type = "SINGLE_PROP"
        variable.targets[0].id = control
        variable.targets[0].data_path = f'["{label}"]'
        # Simple driver expression. No Python execution is needed to open the file.
        driver.expression = f"{start} + ({delta}) * amount"
        joints.append((obj, channel, index, label, start, delta))
    if {j[3] for j in joints} != set(PANELS.values()):
        raise RuntimeError("The GLB is missing one or more of the six joint definitions")
    # Check the actual evaluated transforms in Blender before saving the scene.
    for amount in [0., .25, .5, .75, 1., None]:
        for part, label in PANELS.items():
            control[label] = amount if amount is not None else float(part == "aperture")
        control.update_tag()
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        for obj, channel, index, label, start, delta in joints:
            current = getattr(obj.evaluated_get(depsgraph), channel)[index]
            if abs(current - (start + delta * control[label])) > 1e-5:
                raise RuntimeError(f"Panel {label} failed at {control[label]}")
    print(f"Verified {len(joints)} joint drivers over five poses and the release pose")


def world_and_lights(scene, studio):
    # A continuous reflection field in world space. The sky remains nearly
    # black to the camera while broad Earth and sunlight bands light the metal.
    scene.world = bpy.data.worlds.new("Orbital reflections")
    if scene.world.node_tree is None:
        scene.world.use_nodes = True
    tree = scene.world.node_tree
    tree.nodes.clear()

    def node(kind, x, y):
        n = tree.nodes.new("ShaderNode" + kind)
        n.location = x, y
        return n

    coords = node("TexCoord", -1050, -220)
    axis = node("VectorMath", -845, -220)
    axis.operation = "DOT_PRODUCT"
    axis.inputs[1].default_value = (0.23, 0.12, 1.)
    tree.links.new(coords.outputs["Normal"], axis.inputs[0])
    span = node("MapRange", -635, -220)
    span.inputs["From Min"].default_value = -1.04
    span.inputs["From Max"].default_value = 1.04
    tree.links.new(axis.outputs["Value"], span.inputs["Value"])
    field = node("ValToRGB", -410, -220)
    field.label = "Earth limb and solar reflection"
    ramp = field.color_ramp
    ramp.elements.remove(ramp.elements[-1])
    ramp.interpolation = "EASE"
    colors = [
        (0.00, (.19, .23, .31)), (.10, (2., 2.04, 2.15)),
        (.23, (.11, .14, .21)), (.39, (.055, .07, .10)),
        (.57, (.09, .11, .16)), (.60, (1.8, 2.35, 3.1)),
        (.68, (.56, .76, 1.13)), (.83, (.24, .31, .48)),
        (1.00, (.75, .64, .47)),
    ]
    for position, rgb in colors:
        step = ramp.elements.new(position) if position else ramp.elements[0]
        step.color = (*rgb, 1.)
    tree.links.new(span.outputs["Result"], field.inputs["Fac"])
    illumination = node("Background", -70, -190)
    tree.links.new(field.outputs["Color"], illumination.inputs["Color"])
    sky = node("Background", -70, -420)
    sky.inputs["Color"].default_value = (.002, .004, .011, 1)
    light_path = node("LightPath", -85, 195)
    mix = node("MixShader", 180, -50)
    tree.links.new(light_path.outputs["Is Camera Ray"], mix.inputs[0])
    tree.links.new(illumination.outputs[0], mix.inputs[1])
    tree.links.new(sky.outputs[0], mix.inputs[2])
    output = node("OutputWorld", 425, -50)
    tree.links.new(mix.outputs[0], output.inputs["Surface"])

    def area(name, position, watts, width, height, color):
        data = bpy.data.lights.new(name, "AREA")
        data.energy, data.color = watts, color
        data.shape, data.size, data.size_y = "RECTANGLE", width, height
        light = bpy.data.objects.new(name, data)
        studio.objects.link(light)
        light.location = position
        light.rotation_euler = (-light.location).to_track_quat("-Z", "Y").to_euler()

    area("Sunward key", (8, -8, 13), 2350, 9, 3.5, (1., .95, .87))
    area("Aft rim", (-9, 7, 6), 2050, 12, 2, (.73, .84, 1.))
    area("Earth fill", (3, 4, -10), 1200, 10, 6, (.64, .78, 1.))


def camera_and_viewport(scene, studio, imported, control):
    data = bpy.data.cameras.new("Release view")
    camera = bpy.data.objects.new("Release view", data)
    studio.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1280
    scene.render.resolution_percentage = 100
    direction = Vector((1., .68, .91)).normalized()
    rotation = (-direction).to_track_quat("-Z", "Y")
    camera.rotation_euler = rotation.to_euler()
    data.type = "ORTHO"
    inverse = rotation.inverted()
    bounds = [inverse @ (o.matrix_world @ Vector(p))
              for o in imported if o.type == "MESH" for p in o.bound_box]
    lo = Vector([min(p[i] for p in bounds) for i in range(3)])
    hi = Vector([max(p[i] for p in bounds) for i in range(3)])
    center = rotation @ ((lo + hi) / 2)
    data.ortho_scale = 1.09 * max((hi - lo).x, 1.5 * (hi - lo).y)
    camera.location = center + direction * 36
    bpy.ops.object.select_all(action="DESELECT")
    control.select_set(True)
    bpy.context.view_layer.objects.active = control
    for area in bpy.context.screen.areas:
        space = area.spaces.active
        if area.type == "PROPERTIES":
            space.context = "OBJECT"
        if area.type == "VIEW_3D":
            space.overlay.show_overlays = False
            space.shading.type = "MATERIAL"
            space.shading.use_scene_world = False
            space.shading.use_scene_lights = False
            space.shading.studiolight_background_alpha = 0.
            space.clip_start = .01
            space.clip_end = 500.
            rv = space.region_3d
            rv.view_perspective = "ORTHO"
            rv.view_rotation = rotation
            rv.view_location = center
            rv.view_distance = data.ortho_scale * .83


def main():
    if SOURCE.suffix.lower() != ".glb" or OUTPUT.suffix.lower() != ".blend":
        raise ValueError("Expected a GLB input and a Blender output")
    if not SOURCE.is_file():
        raise FileNotFoundError(SOURCE)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Hubble | May 2009"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.
    bpy.ops.import_scene.gltf(filepath=str(SOURCE.resolve()))
    imported = list(scene.objects)
    control = assemble(scene, imported)
    rig_panels(control, imported)
    studio = collection(scene.collection, "Studio | Camera and lighting")
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    world_and_lights(scene, studio)
    camera_and_viewport(scene, studio, imported, control)
    bpy.data.texts.new("Read me | Panel controls").write(
        "HUBBLE SPACE TELESCOPE   /   MAY 2009\n\n"
        "Select Hubble | Panel controls in the Outliner.\n"
        "Open Object Properties > Custom Properties to pose each assembly.\n"
        "Zero is closed, one is fully open. The starting pose is aft doors\n"
        "closed with the aperture open. Each slider can be keyframed.\n\n"
        "Hide the other hardware collections to isolate the optical assembly.\n"
        "Press Shift + Alt + Z to toggle viewport overlays.\n"
        "Material Preview uses a studio environment. F12 renders the orbital lighting.\n"
        "One Blender unit is one metre. The telescope points along -Y.\n"
        "This reconstruction uses approximate servicing clearances and hardware.\n"
    )
    bpy.ops.file.pack_all()
    images = [im for im in bpy.data.images if im.source == "FILE" and im.users]
    missing = [im.name for im in images if not im.packed_file]
    if missing:
        raise RuntimeError(f"Unpacked textures {missing}")
    print(f"{len(imported)} imported objects, {len(images)} packed images")
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT.resolve()), compress=True)


if __name__ == "__main__":
    main()
