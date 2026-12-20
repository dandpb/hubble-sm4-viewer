"""Reopen the distributable Blender file and evaluate the rig without saving."""
import bpy
from pathlib import Path
import math
scene=bpy.context.scene
control=bpy.data.objects['Hubble | Panel controls']
meshes=[o for o in scene.objects if o.type=='MESH']
images=[im for im in bpy.data.images if im.source=='FILE' and im.users]
assert all(i.packed_file and i.size[0]>0 for i in images)
assert len(meshes)==608
joints=[o for o in scene.objects if o.get('joint')]
assert len(joints)==8
print('Reopened',len(images),'packed textures and',len(joints),'joints')
for a in (0,.5,1):
    for key in control.keys():
        control[key]=a
    control.update_tag()
    bpy.context.view_layer.update()
    for obj in joints:
        j=obj['joint']
        ix={'x':0,'y':2,'z':1}[j['axis']]
        v=obj.location if j['prop']=='position' else obj.rotation_euler
        assert abs(v[ix]-(j['rest']+a*j['travel'])*(-1 if ix==1 else 1))<.00001
for key in control.keys():
    control[key]=float(key.startswith('01'))
control.update_tag()
bpy.context.view_layer.update()
print('Reopened rig passed')
scene.render.resolution_percentage=43
scene.cycles.samples=5
scene.cycles.use_denoising=True
scene.render.filepath=str(Path(__file__).parent.resolve()/'Blender-preview.png')
bpy.ops.render.render(write_still=True)
