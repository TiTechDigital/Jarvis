"""The sounds while his eyes are switched on. Made here from scratch, in the key of the intro (studio/music.py).

  python eyes.py app/ui/music      bed, lock, online, tick, ask, skip, and open and suit for TiTech Man

bed: what lies under everything, 36 seconds, its ends are meant to overlap by 4 seconds.
lock: one second of drawing in, then the hit when something is built. Needs ffmpeg."""
import sys, subprocess, numpy as np
R=48000; rng=np.random.default_rng(9); N=lambda m:440*2**((m-69)/12)
sm=lambda a,b,x:(lambda y:y*y*(3-2*y))(np.clip((x-a)/(b-a),0,1))
def band(x,lo,hi):
    n=len(x); F=np.fft.rfft(x,2*n); f=np.fft.rfftfreq(2*n,1/R); return np.fft.irfft(F/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4))[:n]
def bell(f,d,b=1): t=np.arange(int(d*R))/R; return sum(g*np.sin(2*np.pi*f*r*t)*np.exp(-t*k/d) for r,g,k in ((1,1,5),(2.01,.35*b,8),(3.02,.16*b,12),(5.4,.06*b,18)))*np.minimum(1,t*300)
def boom(d,f0,f1,dec): t=np.arange(int(d*R))/R; return np.sin(2*np.pi*(f1*t+(f0-f1)*(1-np.exp(-t*9))/9))*np.exp(-t*dec)*np.minimum(1,t*400)
class Take:
    def __init__(s,secs): s.L=int(secs*R); s.T=np.arange(s.L)/R; s.dry=np.zeros((2,s.L)); s.wet=np.zeros((2,s.L))
    def put(s,x,at,g=1,pan=0,send=.5):
        i=int(at*R); n=min(len(x),s.L-i); a=(pan+1)*np.pi/4
        for c,k in ((0,np.cos(a)),(1,np.sin(a))): s.dry[c,i:i+n]+=x[:n]*g*k; s.wet[c,i:i+n]+=x[:n]*g*k*send
    def pad(s,fs,t0,t1,up,dn,g):
        e=sm(t0,t0+up,s.T)*(1-sm(t1-dn,t1,s.T))
        for f in fs:
            for c in (0,1): x=sum(np.sin(2*np.pi*f*h*(1+d)*s.T+rng.random()*6.28)/h**1.8 for h in (1,2,3) for d in rng.normal(0,.0016,3)); x*=e*g/len(fs)*(1+.2*np.sin(2*np.pi*.11*s.T+f+c)); s.dry[c]+=x*.6; s.wet[c]+=x*.7
    def save(s,name,top,out=.02):
        n=int(2.8*R); t=np.arange(n)/R; F=2**int(np.ceil(np.log2(s.L+n))); d=s.dry.copy()
        for c in (0,1): ir=band(rng.normal(0,1,n),180,5600)*np.exp(-t*2.3)*np.minimum(1,t*60); ir/=np.sqrt((ir**2).sum()); d[c]+=np.fft.irfft(np.fft.rfft(s.wet[c],F)*np.fft.rfft(ir,F),F)[:s.L]*.55
        d*=1-sm(s.L/R-out,s.L/R-.002,s.T); d=np.tanh(d/np.abs(d).max()*top*1.05)/1.05
        subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(R),'-ac','2','-i','-','-c:a','libopus','-b:a','96k',f'{sys.argv[1]}/{name}.ogg'],input=(d.T*32767).astype(np.int16).tobytes(),check=True); print(name,round(s.L/R,1),'s, peak',round(float(np.abs(d).max()),2))
sc=[62,64,66,69,71,74,76,78,81,83,86]
b=Take(36); b.pad([N(38),N(45)],-9,45,1,1,.15); b.pad([N(57),N(62)],-9,45,1,1,.045)
for t0,ch in ((0,(66,69)),(9,(64,71)),(18,(62,69)),(27,(64,69))): b.pad([N(m) for m in ch],t0-2.5,t0+11.5,3.4,3.4,.036)
for k in range(24): b.put(boom(.6,72,46,7),k*1.5,.10,0,.3)
for _ in range(84): b.put(bell(N(sc[rng.integers(3,11)]+12),.9,.4),rng.random()*34,.006+.006*rng.random(),rng.uniform(-.9,.9),1)
b.save('eyes-bed',.3)
l=Take(4.6); u=np.clip(l.T/1,0,1); on=l.T<1; n=rng.normal(0,1,(2,l.L)); g=on*u**2.4; ph=2*np.pi*np.cumsum(np.where(on,90*2**(u*2.4),0))/R; rise=(np.sin(ph)+.4*np.sin(2.005*ph))*g*.1
for c in (0,1): x=band(n[c],300,6500)*g*.2; l.dry[c]+=x+rise; l.wet[c]+=x*.7+rise*.6
l.put(boom(2.6,135,36,2),1,.6,0,.35); c=band(rng.normal(0,1,int(1.3*R)),500,9000)*np.exp(-np.arange(int(1.3*R))/R*6); l.put(c,1,.12,-.3,.8); l.put(np.roll(c,1500),1,.1,.3,.8)
for i,m in enumerate((62,69,74,81)): l.put(bell(N(m),2.8,.7),1.02+i*.03,.075,(-1)**i*.4,.9)
l.save('eyes-lock',.62,1.2)
o=Take(4.2)
for i,(m,t) in enumerate(((74,0),(78,.09),(81,.18),(86,.3),(90,.42))): o.put(bell(N(m),3.2,.6),t,.1-.008*i,(-1)**i*.45,.9)
o.put(boom(1.6,80,41,3),0,.3,0,.3); o.pad([N(50),N(57),N(62),N(66)],0,4,.15,2.8,.1); o.save('eyes-online',.5,1.4)
k=Take(1.6); k.put(bell(N(86),1.2,.5),0,.1,-.2,.7); k.put(bell(N(93),.9,.4),.05,.05,.3,.8); w=band(rng.normal(0,1,int(.05*R)),1800,8000)*np.exp(-np.arange(int(.05*R))/R*120); k.put(w,0,.12,0,.4); k.save('eyes-tick',.34,.6)
a=Take(2.2); a.put(bell(N(69),1.7,.5),0,.09,-.25,.8); a.put(bell(N(74),1.7,.5),.14,.09,.25,.8); a.save('eyes-ask',.3,.8)
z=Take(1.8); z.put(bell(N(62),1.2,.3),0,.09,.2,.7); z.put(bell(N(57),1.4,.3),.12,.09,-.2,.7); z.save('eyes-skip',.26,.7)
# plates of metal: a click with a little body, and the small motors that move them
def plate(size=1.): t=np.arange(int(.22*R))/R; x=sum(np.sin(2*np.pi*f*(1+rng.normal(0,.03))/size*t+rng.random()*6)*np.exp(-t*k)*g for f,k,g in ((410,38,.5),(1130,52,.4),(2270,70,.32),(3650,95,.22),(5900,130,.12))); return (x+band(rng.normal(0,1,len(t)),900,9000)*np.exp(-t*150)*.9)*np.minimum(1,t*4000)
def motor(d,f0,f1): t=np.arange(int(d*R))/R; f=f0+(f1-f0)*sm(0,d,t); p=2*np.pi*np.cumsum(f)/R; return (np.sin(p)+.5*np.sin(2*p+1)+.3*np.sin(5.02*p))*(.8+.2*np.sin(2*np.pi*31*t))*np.sin(np.pi*np.clip(t/d,0,1))**.7
q=Take(2.2); h=band(rng.normal(0,1,int(.9*R)),1400,9000)*np.exp(-np.arange(int(.9*R))/R*4.5)*np.minimum(1,np.arange(int(.9*R))/R*40); q.put(h,0,.16,-.2,.6); q.put(motor(.9,190,420),.04,.035,.25,.5)
for i,t in enumerate((0,.05,.13,.19,.3,.38,.52,.7)): q.put(plate(1.1-.05*i),t,.17-.012*i,(-1)**i*.6,.5)
q.put(boom(.8,90,48,6),0,.35,0,.3); q.save('eyes-open',.42,.8)
y=Take(3.4)
for i in range(22): t=1.62*(i/22)**.8; y.put(plate(1.25-.6*rng.random()),t+rng.normal(0,.012)*(i>0),.10+.05*rng.random()+.003*i,rng.uniform(-.8,.8),.45)
for a,b,c,p in ((0,520,240,-.5),(.45,260,560,.5),(.95,300,640,0)): y.put(motor(.62,b,c),a,.03,p,.5)
y.put(plate(1.9),1.74,.42,0,.7); y.put(boom(1.4,120,40,3.4),1.74,.6,0,.35); y.put(bell(N(74),1.5,.4),1.8,.05,-.3,.9); y.put(bell(N(81),1.5,.4),1.84,.045,.3,.9); y.save('eyes-suit',.52,1.)
