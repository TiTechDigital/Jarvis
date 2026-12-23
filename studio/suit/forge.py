# The forge: plates are traced on pictures, laid over a shape, cut, thickened and bevelled with Blender.
import bpy, bmesh, numpy as np, math, sys, json, time
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt as cdt
from shapely.geometry import Polygon, LineString, Point, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity
A=np.asarray
MAT=dict(titan=0,navy=1,ink=2,light=3,gun=4,mesh=5,text=6)
def curve(*yv):                                    # a smooth line through points (y, value), no overshoot
    from scipy.interpolate import PchipInterpolator as P
    q=sorted(yv); f=P([a for a,_ in q],[b for _,b in q],extrapolate=False); lo,hi=q[0],q[-1]
    return lambda y: np.where(y<=lo[0],lo[1],np.where(y>=hi[0],hi[1],np.nan_to_num(f(np.clip(y,lo[0],hi[0])))))
class Loft:
    """A closed shape: for every height a width w, how far it goes to the front f and to the back b, the middle c, and how square it is."""
    def __init__(s,w,f,b,c=None,n=None,nb=None,flat=0,top=None,bot=None,cx=None): s.w,s.f,s.b,s.c,s.n,s.nb,s.flat,s.top,s.bot,s.cx=w,f,b,c or (lambda y:0*y),n or (lambda y:0*y+2.2),nb or n or (lambda y:0*y+2.2),flat,top,bot,cx or (lambda y:0*y)
    def __call__(s,p):
        x,y,z=p[...,0],p[...,1],p[...,2]; w,c=np.maximum(s.w(y),1e-3),s.c(y); x=np.abs(x-s.cx(y)); fr=z>c; r=np.maximum(np.where(fr,s.f(y)+s.flat-c,c-s.b(y)),1e-3); n=np.where(fr,s.n(y),s.nb(y)); q=((x/w)**n+(np.abs(z-c)/r)**n)**(1/n); d=(q-1)*np.minimum(w,r)
        if s.flat: d=np.maximum(d,z-s.f(y))
        if s.top is not None: d=np.maximum(d,y-s.top)
        if s.bot is not None: d=np.maximum(d,s.bot-y)
        return d
def march(fn,o,d,far=4.,steps=240,first=True):     # where a ray meets the shape: first from outside, or last from inside
    o,d=A(o,float),A(d,float)
    if first and getattr(fn,'soft',None):          # a smooth shape knows how far away it is: walk there in big steps
        d=d/np.linalg.norm(d,axis=1,keepdims=True); t=np.zeros(len(o)); best=np.full(len(o),9.); bt=t.copy()
        for _ in range(46): v=fn(o+d*t[:,None]); m=np.abs(v)<best; best=np.where(m,np.abs(v),best); bt=np.where(m,t,bt); t=np.minimum(t+np.where(best<1e-4,0,v*.72),far)
        return o+d*bt[:,None]
    t=np.linspace(0,far,steps); v=fn(o[:,None]+d[:,None]*t[None,:,None])
    s=(v[:,:-1]>0)&(v[:,1:]<=0) if first else (v[:,:-1]<=0)&(v[:,1:]>0); hit=s.any(1); i=np.where(hit,s.argmax(1),np.abs(v[:,:-1]).argmin(1)); lo,hi=t[i],t[i+1]
    for _ in range(26):
        m=(lo+hi)/2; f=fn(o+d*m[:,None]); g=(f>0) if first else (f<=0); lo=np.where(g,m,lo); hi=np.where(g,hi,m)
    return o+d*((lo+hi)/2)[:,None]
class Round:
    """The same shape, but smooth: how far it reaches in every direction, evened out like clay under a thumb."""
    def __init__(s,fn,mid,soft=.055,n=9000,limit=None):
        from scipy.spatial import cKDTree
        i=np.arange(n)+.5; f=np.arccos(1-2*i/n); t=math.pi*(1+5**.5)*i; s.d=np.stack([np.sin(f)*np.cos(t),np.cos(f),np.sin(f)*np.sin(t)],-1); s.mid,s.soft=A(mid,float),soft; X=march(fn,np.broadcast_to(s.mid,s.d.shape),s.d,2.,120,first=False); s.r=np.linalg.norm(X-s.mid,axis=1); s.tree=cKDTree(s.d); s.k=min(110,int(n*(2.6*soft)**2/4))
        s.r=s.at(s.d)
    def at(s,d):
        sh=d.shape[:-1]; D,i=s.tree.query(d.reshape(-1,3),k=s.k,workers=4); w=np.exp(-.5*(D/s.soft)**2); return ((s.r[i]*w).sum(1)/w.sum(1)).reshape(sh)
    def __call__(s,p): q=p-s.mid; r=np.maximum(np.linalg.norm(q,axis=-1),1e-6); return r-s.at(q/r[...,None])
class Tube:
    """A smooth shape round an upright axis: how far it reaches at every angle and height."""
    def __init__(s,fn,lo,hi,mid=(0,0),soft=.02,na=240,ny=160,reach=1.2):
        from scipy.ndimage import gaussian_filter1d as gf, spline_filter
        s.lo,s.hi,s.mid,s.na,s.ny,s.soft=lo,hi,mid,na,ny,soft; a=np.arange(na)*2*math.pi/na; y=np.linspace(lo,hi,ny); Y,T=np.meshgrid(y,a,indexing='ij'); d=np.stack([np.sin(T),0*T,np.cos(T)],-1).reshape(-1,3); o=np.stack([0*Y+mid[0],Y,0*Y+mid[1]],-1).reshape(-1,3); r=np.linalg.norm(march(fn,o,d,reach,160,first=False)-o,axis=1).reshape(ny,na); r=gf(gf(r,soft/(hi-lo)*ny,axis=0,mode='nearest'),soft/max(r.mean(),1e-3)*na/6.283,axis=1,mode='wrap'); r=np.concatenate([r[:,-6:],r,r[:,:6]],1); s.g=spline_filter(r,order=3)
    def at(s,a,y):
        from scipy.ndimage import map_coordinates as mc
        a=np.asarray(a); return mc(s.g,[np.clip((np.asarray(y)-s.lo)/(s.hi-s.lo),0,1).ravel()*(s.ny-1),(a.ravel()%(2*math.pi))/(2*math.pi)*s.na+6],order=3,prefilter=False,mode='nearest').reshape(a.shape)
    def __call__(s,p): x,z=p[...,0]-s.mid[0],p[...,2]-s.mid[1]; return np.hypot(x,z)-s.at(np.arctan2(x,z),p[...,1])
class Ground:
    """A shape with a map. kind 'ball': the right half of a head as one flat, angle-true map. kind 'tube': unrolled round the y axis."""
    def __init__(s,fn,kind='tube',mid=(0,0,0),R=1.,half=True,back=False): s.fn,s.kind,s.mid,s.R,s.half,s.s=fn,kind,A(mid,float),R,half,-1. if back else 1.
    def map(s,p):
        q=A(p,float)-s.mid
        if s.kind=='ball': q=q/np.linalg.norm(q,axis=-1,keepdims=True); a=np.arccos(np.clip(q[...,0],-1,1)); r=2*np.tan(a/2)*s.R; f=np.arctan2(q[...,1],q[...,2]); return np.stack([r*np.cos(f),r*np.sin(f)],-1)
        return np.stack([np.arctan2(s.s*q[...,0],s.s*q[...,2])*s.R,q[...,1]],-1)
    def lay(s,uv):
        uv=A(uv,float)
        if s.kind=='ball':
            r=np.hypot(uv[:,0],uv[:,1])/s.R; a=2*np.arctan(r/2); f=np.arctan2(uv[:,1],uv[:,0]); d=np.stack([np.cos(a),np.sin(a)*np.sin(f),np.sin(a)*np.cos(f)],-1)
            return s.mid+d*s.fn.at(d)[:,None] if isinstance(s.fn,Round) else march(s.fn,np.broadcast_to(s.mid,d.shape),d,2.,first=False)
        a=uv[:,0]/s.R; d=s.s*np.stack([np.sin(a),0*a,np.cos(a)],-1)
        if isinstance(s.fn,Tube): return np.stack([0*a+s.mid[0],s.mid[1]+uv[:,1],0*a+s.mid[2]],-1)+d*s.fn.at(np.arctan2(d[:,0],d[:,2]),s.mid[1]+uv[:,1])[:,None]
        o=s.mid+np.stack([0*a,uv[:,1],0*a],-1); return march(s.fn,o,d,1.2,first=False)
    def size(s,uv):                                # how long one step on the map really is
        if s.kind=='ball': r=np.hypot(*uv)/s.R; return (.92 if s.R==1 else 1.)*math.cos(math.atan(r/2))**2
        return 1.
    def normal(s,p,e=None):
        e=e or getattr(s,'e',.012)
        return s.normal_(p,e)
    def normal_(s,p,e): g=np.stack([s.fn(p+np.eye(3)[i]*e)-s.fn(p-np.eye(3)[i]*e) for i in range(3)],-1); return g/np.maximum(np.linalg.norm(g,axis=-1,keepdims=True),1e-9)
def puff(fn,off):
    def g(p): return fn(p)-off
    g.soft=getattr(fn,'soft',None); return g
class View:
    """A picture: turns pixels into places on the shape."""
    def __init__(s,ground,way,k,x0,y0,skew=0,kz=None,ky=None,off=.045): s.g,s.way,s.k,s.x0,s.y0,s.skew,s.kz,s.ky,s.off=ground,way,k,x0,y0,skew,kz or k,ky or k,off; s.out=puff(ground.fn,off)
    def __call__(s,*pts): return [(s,float(a),float(b)) for a,b in pts]
    def cast(s,a,b):
        y=(s.y0-b)/s.ky; n=len(a)
        if s.way=='F': return march(s.out,np.stack([np.abs(a-s.x0)/s.k if s.g.half else (a-s.x0)/s.k,y,0*a+2],-1),np.tile([0,0,-1.],(n,1)))
        if s.way=='B': return march(s.out,np.stack([np.abs(a-s.x0)/s.k if s.g.half else (s.x0-a)/s.k,y,0*a-2],-1),np.tile([0,0,1.],(n,1)))
        if s.way=='T': return march(s.out,np.stack([a,0*a+2,b],-1),np.tile([0,-1.,0],(n,1)))
        z=(a-s.x0)/s.kz; d=A([-1,0,-s.skew]); return march(s.out,np.stack([0*a+2,y,z+2*s.skew],-1),np.tile(d,(n,1)))
class Flat:
    """Points taken straight from the pattern sheet (map.png)."""
    def __init__(s,x0=700,y0=700,k=330): s.x0,s.y0,s.k=x0,y0,k
    def __call__(s,*p): return [(s,a,b) for a,b in p]
def trace(ground,pts,n=7,closed=True):             # straight lines in the picture, then onto the map
    out=[]; m=len(pts)
    for i in range(m if closed else m-1):
        (v,a,b),(w,c,d)=pts[i],pts[(i+1)%m]
        if v is w and isinstance(v,Flat): t=(np.arange(n)/n)[:,None]; q=(A([[a-v.x0,v.y0-b]])*(1-t)+A([[c-v.x0,v.y0-d]])*t)/v.k
        elif v is w: t=np.arange(n)/n; q=ground.map(v.cast(a+(c-a)*t,b+(d-b)*t))
        else:
            p,r=[A([(e-u.x0)/u.k,(u.y0-g)/u.k]) if isinstance(u,Flat) else ground.map(u.cast(A([e]),A([g])))[0] for u,e,g in((v,a,b),(w,c,d))]; t=(np.arange(n)/n)[:,None]; q=p+(r-p)*t
        out.append(q)
    if not closed: v,a,b=pts[-1]; out.append(A([[(a-v.x0)/v.k,(v.y0-b)/v.k]]) if isinstance(v,Flat) else ground.map(v.cast(A([a]),A([b]))))
    return np.concatenate(out)
def material(name):
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; I=b.inputs; new=t.nodes.new
    col=dict(titan=(.30,.30,.31),navy=(.012,.024,.066),ink=(.006,.007,.009),light=(.02,.3,.9),gun=(.036,.038,.044),mesh=(.012,.013,.015),text=(.8,.85,.9))[name]; I['Base Color'].default_value=(*col,1); I['Metallic'].default_value=dict(titan=1.,navy=.75,gun=.8,ink=.0,mesh=.2,light=0,text=0)[name]; I['Roughness'].default_value=dict(titan=.36,navy=.34,gun=.42,ink=.55,mesh=.5,light=.4,text=.5)[name]
    if name in('titan','navy','gun'): I['Coat Weight'].default_value=.25; I['Coat Roughness'].default_value=.18; nz=new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=260; bp=new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.10; bp.inputs['Distance'].default_value=.004; co=new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'],nz.inputs['Vector']); t.links.new(nz.outputs[0],bp.inputs['Height']); t.links.new(bp.outputs[0],I['Normal'])
    if name=='mesh': vo=new('ShaderNodeTexVoronoi'); vo.feature='DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value=26; bp=new('ShaderNodeBump'); bp.inputs['Strength'].default_value=1; bp.inputs['Distance'].default_value=.02; bp.invert=True; co=new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'],vo.inputs['Vector']); t.links.new(vo.outputs[0],bp.inputs['Height']); t.links.new(bp.outputs[0],I['Normal'])
    if name=='light': I['Emission Color'].default_value=(.05,.42,1,1); I['Emission Strength'].default_value=9.
    return m
ALL=[]; MAPS=[]
def keep(ob,mat,group,name=None):
    ob.data.materials.clear(); ob.data.materials.append(material(mat)); ob['mat']=mat; ob['group']=group; ob['set']=SET; 
    for p in ob.data.polygons: p.use_smooth=True
    ALL.append(ob); return ob
SET='head'
def polys(g): return [] if g.is_empty else [g] if isinstance(g,Polygon) else [q for q in g.geoms if isinstance(q,Polygon) and q.area>1e-5]
def mirrored(ob):
    m=ob.modifiers.new('mirror','MIRROR'); m.use_axis=(True,False,False); m.use_clip=True; m.merge_threshold=.0008; return ob
def weld(p2,edges,faces,eps=1e-5): return cdt([Vector(q) for q in p2],edges,faces,1,eps)
def plate(ground,name,mat,group,pts,h=.05,thick=.05,gap=.016,bevel=.010,creases=(),step=.055,holes=(),shape=None,mirror=True,seg=2,tilt=None,round_=0,cb=.35):
    """pts: the outline. creases: (points, side, slope): from this line on, to that side of it, the plate falls away. holes: outlines that stay open."""
    R=ground.R; P=shape if shape is not None else Polygon(trace(ground,pts)); P=P if P.is_valid else P.buffer(0); k=1/ground.size(np.array(P.centroid.coords[0])); half=ground.half
    if half:                                       # let it run over the middle, so that no gap opens there
        if ground.kind=='ball':
            C=Point(0,0).buffer(2*R,quad_segs=96); rim=Point(99,99).buffer(1e-6); w=P.intersection(LineString(1.985*R*np.stack([np.cos(np.linspace(-math.pi,math.pi,721)),np.sin(np.linspace(-math.pi,math.pi,721))],-1)))
            for l in ([w] if w.geom_type=='LineString' else [q for q in getattr(w,'geoms',[]) if q.geom_type=='LineString' and q.length>1e-4]):
                if not l.is_empty: c=A(l.coords); rim=unary_union([rim,Polygon(np.concatenate([c*.999,(c*1.08)[::-1]])).buffer(0)])
        else:
            W=math.pi*R; C=Polygon([(0,-9),(W,-9),(W,9),(0,9)]); rim=unary_union([affinity.translate(P.intersection(Polygon([(-.001*R,-9),(.01*R,-9),(.01*R,9),(-.001*R,9)])),-.03*R*(i+1)/1.,0) for i in range(1)]) if P.bounds[0]<.004*R else Point(99,99).buffer(1e-6)
            if P.bounds[0]<.004*R: s=P.intersection(LineString([(.004*R,-9),(.004*R,9)])); b=s.bounds; rim=Polygon([(-.1*R,b[1]),(.006*R,b[1]),(.006*R,b[3]),(-.1*R,b[3])]) if not s.is_empty else rim
            if P.bounds[2]>W-.004*R:
                s=P.intersection(LineString([(W-.004*R,-9),(W-.004*R,9)])); b=s.bounds
                if not s.is_empty: rim=unary_union([rim,Polygon([(W-.006*R,b[1]),(W+.1*R,b[1]),(W+.1*R,b[3]),(W-.006*R,b[3])])])
        P=unary_union([P,rim.buffer(1e-4)]).buffer(0) if not rim.is_empty else P
    MAPS.append((name,mat,P)); P=P.buffer(-gap*k/2,join_style='mitre',mitre_limit=2.5)
    if round_: P=P.buffer(-round_*k,join_style='mitre').buffer(round_*k,quad_segs=3)
    for q in holes:
        q=(q if isinstance(q,Polygon) else Polygon(trace(ground,q))).buffer(0); e=ground.kind=='tube' and half and q.bounds[0]<.004*R
        if e: b=q.intersection(LineString([(.005*R,-9),(.005*R,9)])).bounds; q=q.union(Polygon([(-.3*R,b[1]),(.006*R,b[1]),(.006*R,b[3]),(-.3*R,b[3])]))
        P=P.difference(q)
    if half: P=P.intersection(C)
    lines=[(LineString(trace(ground,c[0],closed=False)),c[1],c[2]) for c in creases]; verts=[]; tops=[]; bm=bmesh.new(); e_top=[]; crease_e=[]
    for q in polys(P):
        q=q.simplify(1e-4); q=q.segmentize(step*k*1.0); p2=[]; ed=[]; fc=[]
        for ring in [q.exterior,*q.interiors]:
            c=list(ring.coords)[:-1]; i0=len(p2); p2+=c; ids=list(range(i0,i0+len(c))); ed+=[(ids[i],ids[(i+1)%len(ids)]) for i in range(len(ids))]
            if ring is q.exterior: fc.append(ids if ring.is_ccw else ids[::-1])
        ncut=0; inner=q.buffer(-step*k*.42)
        for l,_,_ in lines:
            w=l.intersection(q)
            for part in ([w] if w.geom_type=='LineString' else list(getattr(w,'geoms',[]))):
                if part.geom_type!='LineString' or part.length<1e-3: continue
                c=list(part.segmentize(step*k).coords); i0=len(p2); p2+=c; ed+=[(i0+i,i0+i+1) for i in range(len(c)-1)]; ncut+=1
        x0,y0,x1,y1=q.bounds; s=step*k; near=unary_union([l for l,_,_ in lines]).buffer(s*.4) if lines else None
        for r,y in enumerate(np.arange(y0,y1,s*.87)):
            for x in np.arange(x0+(r%2)*s/2,x1,s):
                w=Point(x,y)
                if inner.contains(w) and not (near is not None and near.contains(w)): p2.append((x,y))
        V,E,F,ov,oe,of=weld(p2,ed,fc); V=A([tuple(v) for v in V])
        if q.interiors: keepf=[f for f in F if q.contains(Point(V[list(f)].mean(0)))]; F=keepf
        verts.append((V,F))
    if not verts: print('!! nothing left of',name); return None
    for V,F in verts:
        if ground.half and ground.kind=='ball': pass
        X=ground.lay(V); n=ground.normal(X); hh=np.full(len(V),h)
        for l,side,slope in lines:
            c=A(l.coords); d=np.array([l.distance(Point(v)) for v in V]); t=np.zeros(len(V))
            for i,v in enumerate(V):
                j=np.argmin([LineString(c[a:a+2]).distance(Point(v)) for a in range(len(c)-1)]); a,b=c[j],c[j+1]; t[i]=np.sign((b[0]-a[0])*(v[1]-a[1])-(b[1]-a[1])*(v[0]-a[0]))
            hh-=np.where(t*side>0,d,0)/k*slope
        if tilt: hh=hh+tilt(X)
        hh=np.maximum(hh,min(h,.2*h))
        mid=np.abs(X[:,0])<2e-3 if ground.half else np.zeros(len(V),bool); n=n.copy(); n[mid,0]=0; top=X+n*hh[:,None]; top[mid,0]=0; low=X-n*thick*.0+n*(np.minimum(hh,h)-thick)[:,None]; low[mid,0]=0
        T=[bm.verts.new(p) for p in top]; border={}
        for f in F:
            if len(set(f))<3: continue
            try: fa=bm.faces.new([T[i] for i in f])
            except ValueError: continue
            if fa.calc_area()<1e-9: pass
            for i in range(len(f)): a,b=f[i],f[(i+1)%len(f)]; key=(min(a,b),max(a,b)); border[key]=border.get(key,[])+[(a,b)]
        L={}
        for key,u in border.items():
            if len(u)!=1: continue
            a,b=u[0]
            if mid[a] and mid[b]: continue
            for i in(a,b):
                if i not in L: L[i]=bm.verts.new(low[i])
            bm.faces.new([T[b],T[a],L[a],L[b]]); e_top.append((T[a],T[b]))
        if lines:
            U=unary_union([l for l,_,_ in lines]).buffer(1e-4*k)
            for key,u in border.items():
                if len(u)==2 and U.contains(Point(V[key[0]])) and U.contains(Point(V[key[1]])): crease_e.append((T[key[0]],T[key[1]]))
    lay=bm.edges.layers.float.new('bevel_weight_edge')
    for a,b in e_top: bm.edges.get((a,b))[lay]=1.
    for a,b in crease_e:
        e=bm.edges.get((a,b))
        if e: e[lay]=cb
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    # faces must look outwards
    c=A([v.co[:] for v in me.vertices]).mean(0); 
    if bevel: b=ob.modifiers.new('bevel','BEVEL'); b.width=bevel; b.segments=seg; b.limit_method='WEIGHT'; b.use_clamp_overlap=True; b.miter_outer='MITER_SHARP'; b.harden_normals=False
    if mirror and ground.half: mirrored(ob)
    w=ob.modifiers.new('normals','WEIGHTED_NORMAL'); w.keep_sharp=False; w.weight=80; return keep(ob,mat,group)
def strip(ground,name,pts,width,group,h=.02,mat='light',mirror=True,thick=.02,step=.05): 
    l=LineString(trace(ground,pts,closed=False)); k=1/ground.size(np.array(l.centroid.coords[0])); return plate(ground,name,mat,group,None,h=h,thick=thick,gap=0,bevel=0,step=step,shape=l.buffer(width*k/2,cap_style='flat',join_style='mitre'),mirror=mirror)
def sym(ground,pts,fill=.004):                     # a plate that goes round the side: what you see from the front, and the same behind (or the other way round)
    P=Polygon(trace(ground,pts)).buffer(0); return unary_union([P,affinity.scale(P,-1,1,origin=(0,0))]).buffer(fill,join_style='mitre').buffer(-fill,join_style='mitre')
def flip(ground,pts): P=pts if isinstance(pts,Polygon) else Polygon(trace(ground,pts)).buffer(0); return affinity.scale(P,-1,1,origin=(0,0))
def fine(ground,k): # smaller parts need smaller steps
    ground.e=.012*k; import functools; p=functools.partial(plate,ground,h=.05*k,thick=.055*k,gap=.017*k,bevel=.010*k,step=.062*k); st=lambda *a,**q: strip(ground,*a,**{'h':.05*k,'thick':.02*k,'step':.06*k,**q}); return p,st
def lathe(name,mat,group,prof,at,axis='x',n=64,mirror=True,arcs=None,bevel=.005,deg=0):
    """A turned part. prof: (radius, distance along the axis), from the middle to the outside and back. arcs: pieces of the circle in degrees."""
    bm=bmesh.new(); prof=[tuple(map(float,p)) for p in prof]
    for a0,a1 in (arcs or [(0,360)]):
        full=a1-a0>=360; m=max(3,round(n*(a1-a0)/360)); rows=[]
        for i in range(m if full else m+1):
            t=math.radians(a0+(a1-a0)*i/m+deg); rows.append([bm.verts.new((d,r*math.sin(t),r*math.cos(t))) for r,d in prof])
        for i in range(len(rows) if full else len(rows)-1):
            a,b=rows[i],rows[(i+1)%len(rows)]
            for j in range(len(prof)-1): bm.faces.new([a[j],a[j+1],b[j+1],b[j]])
        if not full:
            for r in(rows[0],rows[-1]): bm.faces.new(r)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); bmesh.ops.dissolve_degenerate(bm,dist=1e-6,edges=bm.edges); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob); R={'x':(0,0,0),'y':(0,0,math.pi/2),'z':(0,-math.pi/2,0)}[axis] if isinstance(axis,str) else None
    if R is None: ob.rotation_mode='QUATERNION'; ob.rotation_quaternion=Vector((1,0,0)).rotation_difference(Vector(axis))
    else: ob.rotation_euler=R
    ob.location=at; bpy.context.view_layer.update(); me.transform(ob.matrix_world); ob.matrix_world.identity()
    if bevel: b=ob.modifiers.new('bevel','BEVEL'); b.width=bevel; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=math.radians(32)
    if mirror: mirrored(ob)
    w=ob.modifiers.new('normals','WEIGHTED_NORMAL'); w.weight=80; return keep(ob,mat,group)
def flat(name,mat,group,P,at,u,v,h,mirror=False,bevel=0):
    """A flat piece: polygon P in the plane through 'at' with the directions u and v, h thick."""
    at,u,v=Vector(at),Vector(u),Vector(v); n=u.cross(v); bm=bmesh.new()
    for q in polys(P if hasattr(P,'geom_type') else Polygon(P)):
        p2=[]; fc=[]; ed=[]
        for ring in [q.exterior,*q.interiors]:
            c=list(ring.coords)[:-1]; i0=len(p2); p2+=c; ids=list(range(i0,i0+len(c))); ed+=[(ids[i],ids[(i+1)%len(ids)]) for i in range(len(ids))]
            if ring is q.exterior: fc.append(ids if ring.is_ccw else ids[::-1])
        V,E,F,*_=weld(p2,ed,fc,1e-7); V=[tuple(w) for w in V]
        if q.interiors: F=[f for f in F if q.contains(Point(A([V[i] for i in f]).mean(0)))]
        a=[bm.verts.new(at+u*x+v*y+n*h) for x,y in V]; b=[bm.verts.new(at+u*x+v*y) for x,y in V]; cnt={}
        for f in F:
            bm.faces.new([a[i] for i in f])
            for i in range(len(f)): e=(f[i],f[(i+1)%len(f)]); cnt[e]=1
        for (i,j) in cnt:
            if (j,i) not in cnt: bm.faces.new([a[j],a[i],b[i],b[j]])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    if bevel: b=ob.modifiers.new('bevel','BEVEL'); b.width=bevel; b.segments=2; b.limit_method='ANGLE'
    if mirror: mirrored(ob)
    keep(ob,mat,group)
    for p in ob.data.polygons: p.use_smooth=False
    return ob
def letters(text,font,size,spacing=1.,steps=3):
    """Words as flat shapes, the middle at 0."""
    c=bpy.data.curves.new('t','FONT'); c.body=text; c.size=size; c.align_x='CENTER'; c.resolution_u=steps; c.space_character=spacing; c.font=bpy.data.fonts.load(font); o=bpy.data.objects.new('t',c); bpy.context.collection.objects.link(o); bpy.context.view_layer.update(); m=o.to_mesh(); q=unary_union([Polygon([m.vertices[i].co[:2] for i in p.vertices]).buffer(1e-6) for p in m.polygons]); bpy.data.objects.remove(o); return q
def bolt(ground,pt,group,r=.022,h=.05,mat='gun'):
    p=ground.lay(ground.map(pt[0][0].cast(A([pt[0][1]]),A([pt[0][2]])))); n=ground.normal(p)[0]; q=p[0]+n*h; m=ground.half and abs(q[0])>.02; lathe('bolt',mat,group,[(0,.001),(r*.42,.001),(r*.5,.005),(r*.78,.005),(r*.9,.0),(r,-.004),(r,-.01)],q,axis=tuple(n),n=18,mirror=bool(m),bevel=0)
def shell(ground,name,mat,group,off=-.012,nu=64,nv=40,yr=None):
    """The dark shape under the plates."""
    bm=bmesh.new(); rows=[]; 
    if ground.kind=='ball':
        us=np.linspace(0,2*math.pi,nu,endpoint=False); 
        for j in range(nv+1):
            a=math.pi*j/nv; d=np.stack([np.sin(a)*np.cos(us),0*us+math.cos(a),np.sin(a)*np.sin(us)],-1); X=march(ground.fn,np.broadcast_to(ground.mid,d.shape),d,2.,first=False); rows.append(X+ground.normal(X)*off)
    else:
        us=np.linspace(0,2*math.pi,nu,endpoint=False)
        for y in np.linspace(*yr,nv+1): d=np.stack([np.sin(us),0*us,np.cos(us)],-1); X=ground.lay(np.stack([us*ground.R,0*us+y-ground.mid[1]],-1)); n=ground.normal(X); n[:,1]=0; rows.append(X+n*off)
    V=[[bm.verts.new(p) for p in r] for r in rows]
    for a,b in zip(V[:-1],V[1:]):
        for i in range(nu): bm.faces.new([a[i],a[(i+1)%nu],b[(i+1)%nu],b[i]])
    if ground.kind!='ball': bm.faces.new(V[0]); bm.faces.new(V[-1])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob); return keep(ob,mat,group)
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); ALL.clear()
def studio(size=(1000,1100),bg=(.80,.81,.84),samples=48,exposure=0.):
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=samples; c.use_denoising=True; c.max_bounces=5; c.caustics_reflective=c.caustics_refractive=False; s.render.resolution_x,s.render.resolution_y=size; s.render.threads_mode='FIXED'; s.render.threads=4; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=exposure
    w=bpy.data.worlds.new('w'); s.view_layers[0].cycles.use_denoising=True; s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*bg,1); w.node_tree.nodes['Background'].inputs[1].default_value=.62
    def area(at,to,sz,power,col=(1,1,1)):
        l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=sz; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); o.location=at; o.rotation_mode='QUATERNION'; o.rotation_quaternion=(Vector(to)-Vector(at)).to_track_quat('-Z','Y')
    area((-3.2,3.6,3.4),(0,0,0),(2.4,1.6),190); area((3.8,1.6,2.6),(0,0,0),(1.,3.),110,(.92,.96,1)); area((0,4.6,-1.),(0,0,0),(3,1.4),130); area((-3.6,.2,-2.6),(0,0,0),(1,3),120,(.8,.9,1)); area((3.6,.2,-3.),(0,0,0),(1,3),120,(.8,.9,1)); area((0,-2.4,3),(0,0,0),(3,1),18)
def shoot(path,turn,tilt=.05,dist=5.6,look=(0,-.12,0),lens=75):
    s=bpy.context.scene; c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); at=Vector(look)+Vector((math.sin(turn)*math.cos(tilt),math.sin(tilt),math.cos(turn)*math.cos(tilt)))*dist; o.location=at; f=(Vector(look)-at).normalized(); r=f.cross(Vector((0,1,0))).normalized(); u=r.cross(f); from_=__import__('mathutils').Matrix((r,u,-f)).transposed(); o.rotation_mode='QUATERNION'; o.rotation_quaternion=from_.to_quaternion(); s.camera=o; s.render.filepath=path; bpy.ops.render.render(write_still=True)
