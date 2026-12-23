# Cut slabs: armour plates with flat faces, ridges between them, real thickness and a chamfer on every edge.
import forge as G; from forge import *
from shapely.ops import polygonize, snap
from shapely.geometry import MultiPoint
from mathutils.bvhtree import BVHTree
SKIN={}
def skin():                                        # everything built so far, to lay small things on
    L=[o for o in G.ALL if not o.get('detail')]; key=(len(L),L[-1].name if L else '')
    if SKIN.get('key')!=key:
        bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); V=[];T=[];W=[]
        for o in L: e=o.evaluated_get(dg); m=e.to_mesh(); k=len(V); V+=[tuple(v.co) for v in m.vertices]; T+=[tuple(i+k for i in p.vertices) for p in m.polygons]; W+=[o.name]*len(m.polygons); e.to_mesh_clear()
        SKIN.update(key=key,own=W,tree=BVHTree.FromPolygons(V,T))
    return SKIN['tree']
def rest(X,n,far=.09):                             # how high the armour is there, seen from outside; and which way it looks
    t=skin(); out=[]; N=[]; own={}
    for p,d in zip(X,n):
        c,q,i,l=t.ray_cast(Vector(p+d*far),Vector(-d),far*1.5); out.append(far-l if l is not None else np.nan); N.append(q if l is not None else d)
        if l is not None: w=SKIN['own'][i]; own[w]=own.get(w,0)+1
    SKIN['host']=max(own,key=own.get) if own else ''; out=A(out); bad=np.isnan(out); out[bad]=np.nanmedian(out) if (~bad).any() else 0.; return out,A([tuple(q) for q in N])
def corners(ground,pts):                           # only the corners, on the map
    out=[]
    for v,a,b in pts: out.append([(a-v.x0)/v.k,(v.y0-b)/v.k] if isinstance(v,Flat) else ground.map(v.cast(A([a]),A([b])))[0])
    return A(out,float)
def slab(ground,name,mat,group,pts,ridges=(),h=.018,thick=.014,cham=.0035,edge=.0009,gap=.003,mid=False,holes=(),mirror=True,soft=False,sink=0.,snapto=.006,tilt=None,fall=0.,on=None,flat_=False):
    """pts: the corners. ridges: (points, up) with up one number or one for every point: how much higher the plate is there.
    mid: a plate over the middle: give one half. soft: follows the round shape instead of being flat. fall: the outline lies this much lower than the ridges."""
    P=Polygon(corners(ground,pts)); P=P if P.is_valid else P.buffer(0); R=[(corners(ground,p),up) for p,up in ridges]; H=[Polygon(corners(ground,q)) for q in holes]; flipx=lambda g: affinity.scale(g,-1,1,origin=(0,0))
    if mid is True: P=unary_union([P,flipx(P),]).buffer(2e-4,join_style='mitre').buffer(-2e-4,join_style='mitre'); R=R+[(p*[-1,1],up) for p,up in R]; H=[unary_union([q,flipx(q)]).buffer(1e-4,join_style='mitre') for q in H]
    G.MAPS.append((name,mat,P)); P=P.buffer(-gap/2,join_style='mitre',mitre_limit=2.)
    for q in H: P=P.difference(q)
    bm=bmesh.new(); lay=bm.edges.layers.float.new('bevel_weight_edge'); parts=0; host=''
    for q in polys(P):
        q=q.simplify(.0006); 
        if q.area<4e-6: continue
        rings=[A(r.coords)[:-1] for r in [q.exterior,*q.interiors]]; bound=q.boundary; C=np.concatenate(rings); lines=[]; ups=[]
        for p,up in R:
            up=np.full(len(p),up,float) if np.isscalar(up) else A(up,float); p=p.copy()
            for i in range(len(p)):                # ends and corners that lie on the rim go to the nearest corner, or onto the rim
                d=np.linalg.norm(C-p[i],axis=1); w=Point(p[i])
                if d.min()<snapto: p[i]=C[d.argmin()]
                elif bound.distance(w)<snapto*.8 or not q.contains(w): e=bound.interpolate(bound.project(w)); p[i]=(e.x,e.y)
                ups.append((p[i],up[i]))
            lines.append(LineString(p))
        net=unary_union([bound,*lines]) if lines else bound; net=snap(net,MultiPoint([tuple(u[0]) for u in ups]+[tuple(c) for c in C]),1e-5) if ups else net
        faces=[f for f in polygonize(net if not lines else unary_union([net])) if q.contains(f.representative_point()) and f.area>1e-7] or [q]
        V=[]; idx={}
        def vid(p):
            k=(round(p[0],5),round(p[1],5))
            for a in(0,1e-5,-1e-5):
                for b in(0,1e-5,-1e-5):
                    kk=(round(k[0]+a,5),round(k[1]+b,5))
                    if kk in idx: return idx[kk]
            idx[k]=len(V); V.append(p); return idx[k]
        def fill(f):                               # flat: one face. soft, or with a hole: many small ones
            if not soft and not f.interiors: return [[vid(c) for c in list(f.exterior.coords)[:-1]]]
            st=soft if soft else .05; g=f.segmentize(st) if soft else f; p2=[];ed=[];fc=[]
            for ring in [g.exterior,*g.interiors]:
                c=list(ring.coords)[:-1]; i0=len(p2); p2+=c; ids=list(range(i0,i0+len(c))); ed+=[(ids[i],ids[(i+1)%len(ids)]) for i in range(len(ids))]
                if ring is g.exterior: fc.append(ids if ring.is_ccw else ids[::-1])
            if soft:
                x0,y0,x1,y1=g.bounds; inn=g.buffer(-st*.45)
                p2+=[(x,y) for r,y in enumerate(np.arange(y0+st*.3,y1,st*.87)) for x in np.arange(x0+(r%2)*st/2,x1,st) if inn.contains(Point(x,y))]
            W,E,F,*_=weld(p2,ed,fc); return [[vid(tuple(W[i])) for i in t] for t in F if f.buffer(1e-6).contains(Point(A([tuple(W[i]) for i in t]).mean(0)))]
        F=[]
        for f in faces: f=f if f.exterior.is_ccw else Polygon(list(f.exterior.coords)[::-1],[r.coords for r in f.interiors]); F+=fill(f)
        W=A(V,float); X=ground.lay(W); n=ground.normal(X); hh=np.full(len(W),h-fall)
        L_=[(l,u) for l,u in zip(lines,[u for _,u in R])]
        for i,p in enumerate(W):
            for l,u in L_:
                if l.distance(Point(p))<2e-4:
                    if np.isscalar(u): hh[i]=h+u
                    else: s=[l.project(Point(c)) for c in l.coords]; hh[i]=h+np.interp(l.project(Point(p)),s,u)
        if on is not None: hh=rest(X,n)[0]; host=SKIN['host']; md=np.median(hh); hh=np.clip(hh,md-(.003 if mat=='light' or flat_ else .03),md+(.006 if mat=='light' or flat_ else .03))+on
        rim=np.zeros(len(W),bool)
        if mid=='rim': rim=np.abs(X[:,0])<.0045; X[rim,0]=0; n[rim,0]=0; n[rim]/=np.maximum(np.linalg.norm(n[rim],axis=1,keepdims=True),1e-9)
        elif mid: 
            c=np.abs(W[:,0])<1e-4; n[c,0]=0; n[c]/=np.linalg.norm(n[c],axis=1,keepdims=True)
        top=X+n*hh[:,None]; low=X+n*((np.minimum(hh,h) if on is None else hh)-thick)[:,None]
        T=[bm.verts.new(p) for p in top]; border={}; k0=len(bm.faces); way=0.
        for f in F:
            f=[a for i,a in enumerate(f) if a!=f[i-1]]
            if len(f)<3: continue
            try: q_=bm.faces.new([T[i] for i in f])
            except ValueError: continue
            q_.normal_update(); way+=q_.calc_area()*q_.normal.dot(Vector(n[f].mean(0)))
            for i in range(len(f)): a,b=f[i],f[(i+1)%len(f)]; border.setdefault((min(a,b),max(a,b)),[]).append((a,b))
        Lw={}
        for (a0,b0),u in border.items():
            if len(u)==1:
                a,b=u[0]
                if rim[a] and rim[b]: continue
                for i in(a,b):
                    if i not in Lw: Lw[i]=bm.verts.new(low[i])
                bm.faces.new([T[b],T[a],Lw[a],Lw[b]]); bm.edges.get((T[a],T[b]))[lay]=1.
        if way<0: bm.faces.ensure_lookup_table(); bmesh.ops.reverse_faces(bm,faces=bm.faces[k0:])
        parts+=1
    if not parts: print('!! nothing left of',name); bm.free(); return None
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    if mirror and mid is not True: m=ob.modifiers.new('mirror','MIRROR'); m.use_axis=(mirror!='z',False,mirror=='z'); m.use_clip=False; m.use_mirror_merge=mid=='rim'; m.merge_threshold=.0004
    if cham: b=ob.modifiers.new('chamfer','BEVEL'); b.width=cham; b.segments=1; b.limit_method='WEIGHT'; b.use_clamp_overlap=True; b.miter_outer='MITER_SHARP'
    if edge: b=ob.modifiers.new('edge','BEVEL'); b.width=edge; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=math.radians(9 if not soft else 24); b.use_clamp_overlap=True; b.miter_outer='MITER_ARC'
    w=ob.modifiers.new('normals','WEIGHTED_NORMAL'); w.keep_sharp=False; w.weight=100; w.mode='FACE_AREA_WITH_ANGLE'; ob['detail']=on is not None; ob['host']=host if name[-1] not in '+-' else ''; return keep(ob,mat,group)
def band(ground,name,mat,group,pts,width,on,thick,mirror,mid,cham=0,step=.009,flat_=False,h=.02):
    l=LineString(corners(ground,pts)); q=l.buffer(width/2,cap_style='flat',join_style='mitre')
    if mid: q=unary_union([q,affinity.scale(q,-1,1,origin=(0,0))]).buffer(1e-4,join_style='mitre')
    for w in polys(q) if q.geom_type!='Polygon' else [q]: slab(ground,name,mat,group,Flat(0,0,1)(*[(x,-y) for x,y in list(w.exterior.coords)[:-1]]),on=on,thick=thick,cham=cham,edge=0,gap=0,mirror=False if mid else mirror,soft=step,flat_=flat_,h=h)
def line(ground,name,pts,width,group,h=None,mat='light',mirror=True,mid=False,dark=.0042,at=None):       # a thin light in a dark groove. at: its height, where it runs between two plates
    if at:
        for nm,mt,w,up in((name+'g','ink',width+dark,-.0010),(name,mat,width,0)): band(ground,nm,mt,group,pts,w,None,.007,mirror,mid,h=at+up,cham=.0006 if not up else 0)
        return
    band(ground,name+'g','ink',group,pts,width+dark,.0008,.004,mirror,mid,flat_=True); band(ground,name,mat,group,pts,width,.0021,.005,mirror,mid,cham=.0006)
def groove(ground,name,group,*lines,width=.0017,mirror=True,mid=False):       # panel lines
    for i,p in enumerate(lines): band(ground,f'{name}{i}','ink',group,p,width,.0006,.002,mirror,mid)
def panel(ground,name,mat,group,pts,up=.0022,cham=.0012,mirror=True,mid=False,soft=.02,**k):     # a smaller plate on a plate
    return slab(ground,name,mat,group,pts,on=up,thick=up+.003,cham=cham,edge=0,gap=0,mirror=mirror,mid=mid,soft=soft,**k)
def screw(ground,at,group,r=.0042,h=0,mat='gun'):
    p=ground.lay(ground.map(at[0][0].cast(A([at[0][1]]),A([at[0][2]])) if not isinstance(at[0][0],Flat) else ground.lay(corners(ground,at)))); n=ground.normal(p); up,N=rest(p,n); q=p[0]+n[0]*(up[0]+.0004); m=ground.half and abs(q[0])>.004
    o=lathe('screw',mat,group,[(0,.10*r),(r*.42,.10*r),(r*.5,.32*r),(r*.78,.32*r),(r*.92,.05*r),(r,-.3*r),(r,-1.*r)],q,axis=tuple(N[0]),n=12,mirror=bool(m),bevel=0); o['detail']=True; o['host']=SKIN['host']; return o
def dome(ground,name,mat,group,off=-.004,cut=None,nu=48,nv=30):
    shell(ground,name,mat,group,off=off,nu=nu,nv=nv); o=ALL[-1] if not isinstance(ALL[-1],tuple) else ALL[-1][0]
    if cut is not None: bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y<cut],context='VERTS'); bm.to_mesh(o.data); bm.free()
