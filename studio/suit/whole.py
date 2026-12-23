# The whole figure, or one part of it, photographed in Blender. whole.py out.png W H samples "turn,tilt,dist,lookx,looky,lookz" [sets] [dark]
import sys,json,math,numpy as np,bpy,time; from forge import *; import forge as G
out,W,H,sm=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); cam=[float(v) for v in sys.argv[5].split(',')]; mods=(sys.argv[6] if len(sys.argv)>6 and sys.argv[6] else 'helmet,torso,hips,thigh,shin,foot,pad,arm,fore,hand').split(','); t0=time.time(); fresh(); at=json.load(open('out/bones.json'))
BONE=dict(pad='pad',upper='arm',upperplates='arm',fore='fore',foreplates='fore',thigh='thigh',thighplates='thigh',shin='shin',knee='shin',shinplates='shin',foot='foot',footplates='foot',pelvis='hips',hipplates='hips'); GL=dict(back='palm',heart='palm'); alone=mods==['helmet']
from mathutils import Matrix
for mod in mods:
    raw=open(f'out/{mod}.bin','rb').read()
    for p in json.load(open(f'out/{mod}.json')):
        n,f,a=p['v'],p['f'],p['at']; v=np.frombuffer(raw,np.float32,n*3,a).reshape(-1,3); a+=n*12; nn=np.frombuffer(raw,np.float32,n*3,a).reshape(-1,3); a+=n*12+n*4; ix=np.frombuffer(raw,np.uint32,f*3,a).reshape(-1,3); mv=np.frombuffer(raw,np.uint8,n,a+f*12)
        if mod=='helmet' and not alone and p['group']=='collar': continue
        L=[dict(m=[1,0,0,0,1,0,0,0,1],at=[0,0,0])] if alone else at['head' if p['set']=='head' else GL.get(p['group'],p['group']) if p['set']=='glove' else BONE.get(p['group'],'torso')]
        for i,b in enumerate(L):
            side=b.get('i',i)
            if p['name'][-1:] in '+-' and len(L)>1 and (p['name'][-1]=='+')!=(side==0): continue
            m=np.array(b['m']).reshape(3,3); X=v@m+np.array(b['at']); N=nn@np.linalg.inv(m).T; fx=ix if np.linalg.det(m)>0 else ix[:,::-1]; me=bpy.data.meshes.new(p['name']); me.from_pydata(X.tolist(),[],fx.tolist()); me.shade_smooth(); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); me.normals_split_custom_set_from_vertices(N.tolist()); o=bpy.data.objects.new(p['name'],me); bpy.context.collection.objects.link(o); NM=['titan','navy','ink','light','gun','mesh','text']; us=np.unique(mv).tolist(); [me.materials.append(material(NM[q])) for q in us]; me.polygons.foreach_set('material_index',[us.index(q) for q in mv[fx[:,0]].tolist()])
tex=.128 if not alone else 1
for nm in('titan','navy','gun','mesh'):
    for nd in material(nm).node_tree.nodes:
        if nd.type=='TEX_NOISE': nd.inputs['Scale'].default_value=260/tex
        if nd.type=='TEX_VORONOI': nd.inputs['Scale'].default_value=44/tex
        if nd.type=='BUMP': nd.inputs['Distance'].default_value*=tex
DARK=len(sys.argv)>7 and sys.argv[7]=='dark'
studio((W,H),samples=sm); z=1. if alone else .62; oy=0 if alone else cam[4]
if DARK:                                           # a dark hall: big soft lamps above and beside, thin ones behind for the edges
    for o in [o for o in bpy.data.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
    w=bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.10,.13,.19,1); w.inputs[1].default_value=.35; Q0=1. if not alone else 1.35; yy=.97 if not alone else 0; c0,s0=math.cos(cam[0]),math.sin(cam[0])
    def soft(at,to,sz,power,col=(1,1,1)):
        l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=sz; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); f=lambda p:Vector((p[0]*c0+p[2]*s0,p[1]+yy,-p[0]*s0+p[2]*c0)); a,b=f(at),f(to); o.location=a; o.rotation_mode='QUATERNION'; o.rotation_quaternion=(b-a).to_track_quat('-Z','Y'); o.visible_camera=False
    soft((-1.5,1.9,2.0),(0,.25,0),(1.3,1.0),62); soft((1.9,.9,1.5),(0,0,0),(.5,2.0),26,(.90,.95,1)); soft((0,2.5,.1),(0,0,0),(1.6,.9),46,(.95,.97,1)); soft((-1.8,.3,-1.3),(0,0,0),(.35,2.4),60,(.62,.80,1)); soft((1.8,.3,-1.3),(0,0,0),(.35,2.4),60,(.62,.80,1)); soft((0,-.55,2.3),(0,-.4,0),(2.2,.5),9,(.85,.92,1))
else:
    for o in bpy.data.objects:
        if o.type=='LIGHT': o.location=o.location*z; o.data.size*=z; o.data.size_y*=z; o.data.energy*=z*z; o.location.y+=oy
for q in material('light').node_tree.nodes:
    if q.type=='BSDF_PRINCIPLED': q.inputs['Emission Strength'].default_value=6. if DARK else 9.
y0=-.003 if not alone else -1.36; Q=1. if not alone else .75; prof=[(9*Q,y0),(0,y0),(-3.*Q,y0)]+[(-3.*Q-2.5*Q*math.sin(a),y0+2.5*Q*(1-math.cos(a))) for a in np.linspace(.1,math.pi/2,14)]+[(-5.5*Q,y0+12)]; V=[];Fc=[]; c_,s_=math.cos(cam[0]),math.sin(cam[0])
for z_,y_ in prof:
    for x_ in(-14,14): V.append((x_*c_+z_*s_,y_,-x_*s_+z_*c_))
for i in range(len(prof)-1): Fc.append((2*i,2*i+1,2*i+3,2*i+2))
me=bpy.data.meshes.new('cyc'); me.from_pydata(V,[],Fc); me.shade_smooth(); fl=bpy.data.objects.new('cyc',me); bpy.context.collection.objects.link(fl); m=bpy.data.materials.new('floor'); I=m.node_tree.nodes['Principled BSDF'].inputs; I['Base Color'].default_value=(.80,.81,.85,1); I['Roughness'].default_value=.30; I['Emission Color'].default_value=(.80,.82,.88,1); I['Emission Strength'].default_value=.22; me.materials.append(m)
if DARK: I['Base Color'].default_value=(.030,.036,.050,1); I['Roughness'].default_value=.24; I['Emission Color'].default_value=(.05,.09,.17,1); I['Emission Strength'].default_value=.10
shoot(out,cam[0],cam[1],dist=cam[2],look=cam[3:6]); print(round(time.time()-t0,1),'s')
# glow round the lights
from PIL import Image,ImageFilter
im=Image.open(out).convert('RGB'); a=np.asarray(im,np.float32)/255; b=a[...,2]; k=np.clip((b-.80)/.2,0,1)*np.clip((b-a[...,0]+.02)/.06,0,1); k=k[...,None]; src=Image.fromarray((np.clip(k*[.05,.5,1.],0,1)*255).astype(np.uint8)); g=sum(np.asarray(src.filter(ImageFilter.GaussianBlur(H*r)),np.float32)/255*w for r,w in(((.003,.55),(.009,.4),(.028,.28)) if DARK else ((.004,.8),(.012,.7),(.035,.5)))); a=1-(1-a)*(1-np.clip(g,0,1)); Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(out)
