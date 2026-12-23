# One piece of the suit: built, bevelled, shaded, and written as plain numbers. bake.py <name>
import sys,json,time,math,numpy as np; import forge as G; from forge import *; from mathutils.bvhtree import BVHTree
name=sys.argv[1]; t0=time.time(); BULGE=.24; fresh()
if name=='helmet': import helmet; helmet.build(); far=.34
elif name=='torso': import body; body.torso(); far=.075
else: import armor; armor.PARTS[name](); far=.036 if name=='hand' else .06
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); raw={}; MAT=dict(titan=0,navy=1,ink=2,light=3,gun=4,mesh=5,text=6); home={}
for o in sorted(ALL,key=lambda o:bool(o.get('host'))):
    e=o.evaluated_get(dg); m=e.to_mesh(); m.calc_loop_triangles(); nv=len(m.vertices); co=np.empty(nv*3,np.float32); m.vertices.foreach_get('co',co); co=co.reshape(-1,3); nl=len(m.loops); cn=np.empty(nl*3,np.float32); m.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3); vi=np.empty(nl,np.int32); m.loops.foreach_get('vertex_index',vi); nt=len(m.loop_triangles); tl=np.empty(nt*3,np.int32); m.loop_triangles.foreach_get('loops',tl)
    if not nt: continue
    q=np.round(cn*40).astype(np.int64)+64; key=vi.astype(np.int64)*(1<<24)+(q[:,0]<<16)+(q[:,1]<<8)+q[:,2]; _,first,inv=np.unique(key,return_index=True,return_inverse=True); v=co[vi[first]]; n=cn[first]; f=inv.reshape(-1)[tl].reshape(-1,3); ar=np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1); f=f[ar>1e-10]; e.to_mesh_clear(); used,f=np.unique(f,return_inverse=True); f=f.reshape(-1,3); v=v[used]; n=n[used]
    if o['set']!='head' and o['mat'] in('titan','navy','gun') and not o.name.startswith(('screw','ring','slat')):      # flat plates shine as if they bulged a little
        _,w=np.unique(np.round(v*2e4).astype(np.int64),axis=0,return_inverse=True); w=w.reshape(-1); own=np.arange(w.max()+1)
        while True:
            lo=own[w[f]].min(1); new=own.copy(); [np.minimum.at(new,w[f[:,i]],lo) for i in range(3)]; new=new[new]
            if (new==own).all(): break
            own=new
        isl=own[w]
        for k_ in np.unique(isl): i=isl==k_; c=(v[i].min(0)+v[i].max(0))/2; d=v[i]-c; size=max(np.linalg.norm(d,axis=1).max(),1e-4); d=d-n[i]*(d*n[i]).sum(1,keepdims=True); m_=n[i]+BULGE*d/size; n[i]=m_/np.maximum(np.linalg.norm(m_,axis=1,keepdims=True),1e-6)
    b=o.name.split('.')[0]; k=b
    for a in('name','bolt','screw','logo','blogo','emt','mark','padt','eart'):
        if b.startswith(a): k=a+o['group']+(b[-1] if b[-1] in '+-' else '')
    k=(o['set'],o['group'],o['mat'],k); i=1
    if k[3]==b:
        while k in raw: i+=1; k=(*k[:3],b+str(i))
    if o.get('host') in home: k=home[o['host']]
    home[o.name]=k; raw.setdefault(k,[]).append((v,n,f,np.full(len(v),MAT[o['mat']],np.uint8)))
parts=[]
for (st,gr,mt,nm),L in raw.items():
    off=0; V=[];N=[];Fs=[];Ms=[]
    for v,n,f,m in L: V.append(v); N.append(n); Fs.append(f+off); Ms.append(m); off+=len(v)
    parts.append(dict(name=nm,set=st,group=gr,mat=mt,v=np.concatenate(V),n=np.concatenate(N),f=np.concatenate(Fs),m=np.concatenate(Ms)))
fam=lambda p: {'seg':'seg','tip':'tip'}.get(p['group'],'x') if p['set']=='glove' else 'x'
rng=np.random.default_rng(3); S=22; i=np.arange(S)+.5; ph=np.arccos(np.sqrt(1-i/S)); th=math.pi*(1+5**.5)*i; hemi=np.stack([np.sin(ph)*np.cos(th),np.sin(ph)*np.sin(th),np.cos(ph)],-1)
for F_ in {fam(p) for p in parts}:
    Q=[p for p in parts if fam(p)==F_]; V=[];T=[];o=0
    for p in Q:
        if p['mat']=='light': continue
        V+=[tuple(map(float,a)) for a in p['v']]; T+=[tuple(int(b)+o for b in a) for a in p['f'][p['m'][p['f'][:,0]]!=3]]; o+=len(p['v'])
    tree=BVHTree.FromPolygons(V,T) if T else None
    for p in Q:
        if p['mat']=='light' or not tree: p['ao']=np.ones(len(p['v']),np.float32); continue
        n=p['n'].copy(); n[np.linalg.norm(n,axis=1)<.5]=(0,0,1); n/=np.linalg.norm(n,axis=1,keepdims=True); up=np.where(np.abs(n[:,:1])<.8,[[1.,0,0]],[[0,1.,0]]); a=np.cross(n,up); a/=np.linalg.norm(a,axis=1,keepdims=True); b=np.cross(n,a); rot=rng.random(len(n))*6.283; c,s=np.cos(rot)[:,None],np.sin(rot)[:,None]; a,b=a*c+b*s,b*c-a*s; ao=np.empty(len(n),np.float32); eps=far*.012; cast=tree.ray_cast; P=p['v']+n*eps
        for j in range(len(n)):
            D=hemi[:,:1]*a[j]+hemi[:,1:2]*b[j]+hemi[:,2:]*n[j]; q=P[j].tolist(); h=0.
            for d in D.tolist():
                r=cast(q,d,far)[3]
                if r is not None: h+=1-(r/far)**.8*.7
            ao[j]=1-h/S
        # even out the grain between neighbours
        for _ in range(3):
            sm=np.zeros(len(ao)); ct=np.zeros(len(ao)); f=p['f']
            for x,y in((0,1),(1,2),(2,0)): np.add.at(sm,f[:,x],ao[f[:,y]]); np.add.at(sm,f[:,y],ao[f[:,x]]); np.add.at(ct,f[:,x],1); np.add.at(ct,f[:,y],1)
            ao=(ao+sm/np.maximum(ct,1))/2
        ao[p['m']==3]=1; p['ao']=ao.astype(np.float32)
if name=='hand':
    for p in parts: p['v']=(p['v']*10).astype(np.float32)
blob=b''; rows=[]
for p in parts: rows.append(dict(name=p['name'],set=p['set'],group=p['group'],mat=p['mat'],v=len(p['v']),f=len(p['f']),at=len(blob))); blob+=p['v'].astype('<f4').tobytes()+p['n'].astype('<f4').tobytes()+p['ao'].astype('<f4').tobytes()+p['f'].astype('<u4').tobytes()+p['m'].tobytes()+b'\0'*(-len(p['m'])%4)
open(f'out/{name}.bin','wb').write(blob); json.dump(rows,open(f'out/{name}.json','w')); print(name,len(rows),'parts',sum(r['v'] for r in rows),'points',sum(r['f'] for r in rows),'triangles',round(time.time()-t0,1),'s')
