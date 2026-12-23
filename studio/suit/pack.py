# out/*.bin -> one file the app can load: 12 bytes a point, whole numbers only
import json,base64,numpy as np,sys
MAT=dict(titan=0,navy=1,ink=2,light=3,gun=4,mesh=5,text=6); out=[]; blob=b''
for mod in sys.argv[2:]:
    raw=open(f'out/{mod}.bin','rb').read()
    for p in json.load(open(f'out/{mod}.json')):
        n,f,a=p['v'],p['f'],p['at']; v=np.frombuffer(raw,np.float32,n*3,a).reshape(-1,3); a+=n*12; nn=np.frombuffer(raw,np.float32,n*3,a).reshape(-1,3); a+=n*12; ao=np.frombuffer(raw,np.float32,n,a); a+=n*4; ix=np.frombuffer(raw,np.uint32,f*3,a); assert n<65536,p['name']
        for k in np.where(np.linalg.norm(nn,axis=1)<.5)[0]:      # a point without a direction takes the one of its triangle
            nn=nn.copy(); t=ix.reshape(-1,3); t=v[t[(t==k).any(1)][0]].astype(float); e=np.cross(t[1]-t[0],t[2]-t[0]); nn[k]=e/np.linalg.norm(e) if np.linalg.norm(e)>1e-12 else (0,0,1)
        lo,hi=v.min(0),v.max(0); c=(lo+hi)/2; s=float((hi-lo).max()/2)*1.0001; b=np.zeros(n,dtype=[('p','<i2',3),('m','u1'),('o','u1'),('n','i1',3),('x','u1')]); b['p']=np.round((v-c)/s*32767); b['m']=np.frombuffer(raw,np.uint8,n,a+f*12); b['o']=np.round(np.clip(ao,0,1)*255); b['n']=np.round(nn/np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-6)*127)
        out.append([p['name'],p['set'],p['group'],MAT[p['mat']],n,f*3,*[round(float(q),5) for q in c],round(s,5),len(blob)]); blob+=b.tobytes()+ix.astype('<u2').tobytes(); blob+=b'\0'*((-len(blob))%4)
open(sys.argv[1],'w').write('// The suit: made by studio/suit, do not edit by hand.\nexport const PARTS = '+json.dumps(out,separators=(',',':'))+';\nexport const DATA = "'+base64.b64encode(blob).decode()+'";\n'); print(len(out),'parts',len(blob)//1024,'KB')
