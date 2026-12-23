"""The music of the intro. Every sound is made here from scratch, nothing is taken from anywhere.

  python music.py full app/ui/music/awaken.ogg      the whole awakening, 26 seconds
  python music.py short app/ui/music/short.ogg      the few seconds you hear every day

The times are those of TIMES in app/ui/wake.js, and for the short one those of SHORT in app/ui/awaken.js. Needs ffmpeg."""
import sys, subprocess, numpy as np
SHORT=sys.argv[1]=='short'; R=48000; END=5.6 if SHORT else 26; L=int(END*R); rng=np.random.default_rng(5); T=np.arange(L)/R
SAY=dict(v1=6.1,v2=7.25,v3=8.4,v4=9.55); at=lambda t:(t-13)/1.6
DIVE,FLASH,HIT,WEAVE=(-1.3,at(13.6),at(15.35),at(16.5)) if SHORT else (10.9,13.6,15.35,18.9)
dry=np.zeros((2,L)); wet=np.zeros((2,L))
def put(x,at,g=1,pan=0,send=.4):
    i=int(at*R); n=min(len(x),L-i); a=(pan+1)*np.pi/4
    for c,k in ((0,np.cos(a)),(1,np.sin(a))): dry[c,i:i+n]+=x[:n]*g*k; wet[c,i:i+n]+=x[:n]*g*k*send
def band(x,lo,hi):
    n=len(x); F=np.fft.rfft(x,2*n); f=np.fft.rfftfreq(2*n,1/R); return np.fft.irfft(F/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4))[:n]
sm=lambda a,b,x:(lambda y:y*y*(3-2*y))(np.clip((x-a)/(b-a),0,1))
def bell(f,d,b=1): t=np.arange(int(d*R))/R; return sum(g*np.sin(2*np.pi*f*r*t)*np.exp(-t*k/d) for r,g,k in ((1,1,5),(2.01,.35*b,8),(3.02,.16*b,12),(5.4,.06*b,18)))*np.minimum(1,t*300)
def boom(d,f0,f1,dec): t=np.arange(int(d*R))/R; return np.sin(2*np.pi*(f1*t+(f0-f1)*(1-np.exp(-t*9))/9))*np.exp(-t*dec)*np.minimum(1,t*400)
def pad(fs,t0,t1,up,dn,g):
    e=sm(t0,t0+up,T)*(1-sm(t1-dn,t1,T))
    for f in fs:
        for c in (0,1):
            x=sum(np.sin(2*np.pi*f*h*(1+d)*T+rng.random()*6.28)/h**1.7 for h in (1,2,3,4) for d in rng.normal(0,.0016,3))
            x*=e*g/len(fs)*(1+.18*np.sin(2*np.pi*.13*T+f+c)); dry[c]+=x*.6; wet[c]+=x*.7
N=lambda m:440*2**((m-69)/12)
sc=[62,64,66,69,71,74,76,78,81,83,86]
if not SHORT:
    pad([N(26),N(38),N(45)],0,13.7,3.5,.25,.13); pad([N(57),N(62),N(64)],2.3,13.7,4,.25,.05); pad([N(69),N(74)],6,13.7,4,.25,.022)
UP,DN=(.5,2.4) if SHORT else (1.2,3)
pad([N(26),N(38),N(45),N(54),N(57)],HIT-.05,END,.12,DN,.15); pad([N(62),N(64),N(69)],HIT+.05,END,UP,DN,.055); pad([N(74),N(78),N(81)],WEAVE-.2,END,UP+.4,DN,.026)
if not SHORT:
    for b in (.55,1.45,2.3): put(boom(.9,95,46,6),b,.5,0,.25); put(boom(.5,80,44,9),b+.17,.26,0,.2)
    for i,t in enumerate((.9,1.25,1.7,2.0,2.5,2.9,3.2,3.6)):   # the rings click into place
        k=band(rng.normal(0,1,int(.05*R)),1800,7000)*np.exp(-np.arange(int(.05*R))/R*110); put(k,t,.11,(-1)**i*.5,.5); w=band(rng.normal(0,1,int(1.3*R)),500,2600)*np.sin(np.pi*np.linspace(0,1,int(1.3*R)))**2; put(w,t,.02,(-1)**i*.6,.6)
    for _ in range(150): t=2.4+rng.beta(2,2.4)*4.2; put(bell(N(sc[rng.integers(3,11)]+12),.5+.5*rng.random(),.5),t,.010+.012*rng.random(),rng.uniform(-.9,.9),.9)
    for _ in range(60): t=6.6+rng.random()*4.4; put(bell(N(sc[rng.integers(2,11)]+12),.6,.4),t,.008,rng.uniform(-.9,.9),1)
    for k,m,p in (('v1',74,-.45),('v2',69,-.45),('v3',78,.45),('v4',81,.45)): put(bell(N(m),1.8),SAY[k]-.07,.085,p,.8); put(bell(N(m-12),1.4),SAY[k]-.07,.05,p,.5)
u=np.clip((T-DIVE)/(FLASH-DIVE),0,1); on=(T>=DIVE)&(T<FLASH)     # the dive
n=rng.normal(0,1,(2,L)); lo=np.array([band(q,150,900) for q in n]); hi=np.array([band(q,1200,9000) for q in n]); g=on*u**2.6; dry+=(lo*.32*(1-u*.4)+hi*.13*u)*g; wet+=(lo*.2+hi*.12)*g
ph=2*np.pi*np.cumsum(np.where(on,70*2**(u*2.6),0))/R; rs=(np.sin(ph)+.5*np.sin(2.005*ph)+.3*np.sin(3.01*ph))*g*.085; dry+=rs; wet+=rs*.6
for t,d in ((FLASH,1),(HIT,1.25)): put(boom(3,130,34,1.7),t,.52*d,0,.35); c=band(rng.normal(0,1,int(1.6*R)),300,8000)*np.exp(-np.arange(int(1.6*R))/R*4.5); put(c,t,.13*d,-.3,.7); put(c[::1]*np.roll(c,997)*2,t,.05*d,.3,.7)
v=np.clip((T-FLASH-.05)/(HIT-FLASH-.05),0,1); q=(T>FLASH)&(T<HIT); sw=v**2.2*q; ro=np.sin(2*np.pi*(1.2*v+1.6*v*v)); mid=np.array([band(x,400,3600) for x in n]); dry+=mid*sw*.17*np.array([1+.7*ro,1-.7*ro]); wet+=mid*sw*.14
for i,m in enumerate((62,69,74,78,81,86)): put(bell(N(m),4.5,.7),HIT+.02+i*.035,.075-.006*i,(-1)**i*.4,.9)
for _ in range(110): t=WEAVE+rng.beta(1.6,2.6)*(1.6 if SHORT else 3); put(bell(N(sc[rng.integers(4,11)]+12),.8,.4),t,.009,rng.uniform(-.9,.9),1)
w=np.clip((T-WEAVE)/(1.2 if SHORT else 1.9),0,1); dry+=np.array([band(x,500,3000) for x in n])*np.sin(np.pi*w)**2*.05
for m,t in () if SHORT else ((81,23.45),(86,23.62)): put(bell(N(m),2.4,.5),t,.05,0,.9)
# a large, soft room
n=int(3.2*R); t=np.arange(n)/R; F=2**int(np.ceil(np.log2(L+n)))
for c in (0,1):
    ir=band(rng.normal(0,1,n),180,5200)*np.exp(-t*2.1)*np.minimum(1,t*60); ir/=np.sqrt((ir**2).sum()); dry[c]+=np.fft.irfft(np.fft.rfft(wet[c],F)*np.fft.rfft(ir,F),F)[:L]*.55
dry*=1-sm(END-1.7,END-.1,T); dry=np.tanh(dry/np.abs(dry).max()*(.42 if SHORT else .6)*1.05)/1.05
subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(R),'-ac','2','-i','-','-c:a','libopus','-b:a','112k',sys.argv[2]],input=(dry.T*32767).astype(np.int16).tobytes(),check=True); print(sys.argv[1],'peak',round(np.abs(dry).max(),2))
