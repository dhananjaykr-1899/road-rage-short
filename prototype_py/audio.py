import json,numpy as np,wave
SR=44100;D=60.0;N=int(SR*D)
rng=np.random.default_rng(3)
SH=json.load(open("shots.json"))
t=np.arange(N)/SR
def env(a,r,n):
    e=np.ones(n);k=int(a*SR);e[:k]=np.linspace(0,1,k);k2=int(r*SR);e[-k2:]*=np.linspace(1,0,k2);return e
def lp(x,c):
    a=np.exp(-2*np.pi*c/SR);y=np.zeros_like(x);s=0
    from scipy.signal import lfilter
    return lfilter([1-a],[1,-a],x)
mix=np.zeros(N)
# engine: speed rises over tailgate/chase
f0=48+22*np.clip((t-14)/10,0,1)+10*np.clip((t-30)/10,0,1)-18*np.clip((t-44)/6,0,1)
ph=2*np.pi*np.cumsum(f0)/SR
eng=sum(np.sin(ph*k)/k for k in (1,2,3,4,6))*0.18
mix+=eng
road=lp(rng.normal(size=N),400)*0.5
mix+=road*(0.25+0.15*np.clip((t-14)/10,0,1))
def add(x,at,g=1.0):
    i=int(at*SR);j=min(N,i+len(x))
    if i<N: mix[i:j]+=x[:j-i]*g
def whoosh(d=0.6,g=1.0):
    n=int(d*SR);x=rng.normal(size=n);x=lp(x,1800)-lp(x,200);return x*np.sin(np.linspace(0,np.pi,n))**2*g
def thump(f=70,d=0.35,g=1.0):
    n=int(d*SR);tt=np.arange(n)/SR;return np.sin(2*np.pi*(f+80*np.exp(-tt*30))*tt)*np.exp(-tt*10)*g
def squeal(d=1.0):
    n=int(d*SR);tt=np.arange(n)/SR;f=1700+400*np.sin(tt*9);x=np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*0.25+rng.normal(size=n)*0.1
    return lp(x,5000)*env(0.05,0.2,n)
def horn(d=0.8,f=420):
    n=int(d*SR);tt=np.arange(n)/SR;return (np.sign(np.sin(2*np.pi*f*tt))+np.sign(np.sin(2*np.pi*f*1.26*tt)))*0.14*env(0.02,0.1,n)
def zap(d=0.25):
    n=int(d*SR);tt=np.arange(n)/SR;return np.sin(2*np.pi*(2500-6000*tt)*tt)*np.exp(-tt*14)*0.5
def pop(): 
    n=int(.2*SR);return lp(rng.normal(size=n),900)*np.exp(-np.arange(n)/SR*25)*1.4
def siren(d,at):
    n=int(d*SR);tt=np.arange(n)/SR;f=900+350*np.sin(tt*7);x=np.sin(2*np.pi*np.cumsum(f)/SR)*0.22;return x*np.sin(np.linspace(0,np.pi,n))
def beep(): 
    n=int(.12*SR);tt=np.arange(n)/SR;return np.sin(2*np.pi*1800*tt)*np.exp(-tt*25)*0.25
cues=[]
for s in SH:
    sh=s["shot"];a=s["start"];i=s["id"]
    if i>1: add(whoosh(.35,.5),a-0.1)
    if sh=="INSERT_SIGNAL":
        for k in range(int(s["dur"]*3)+1): add(beep(),a+k/3)
    if sh=="INSERT_STALK": add(thump(900,.05,.5)*np.ones(1),a+.1)
    if sh=="INSERT_PEDAL" and i==11: add(squeal(1.0),a,.9);add(thump(60,.4,1.2),a)
    if i==10: add(thump(55,.5,1.3),a+.15)
    if sh=="INSERT_EXHAUST":
        for k in (.25,.45,.6,.85): add(pop(),a+k,.9)
    if i in(24,25): add(zap(),a,.8)
    if i==1 or i==34: add(horn(.6),a+.1,.5)
    if i==8: add(horn(.5,380),a+.8,.6)
    if i==27: add(squeal(1.2),a+.2,.8)
    if i==30: add(siren(s["dur"],a),a,1.0)
    if i==34: add(horn(1.2,170),a+.2,.9)
    if i==35: add(thump(45,.6,1.5),a+.8)
    if i==36: add(whoosh(1.6,1.4),a)
    if i==37: add(thump(50,.8,1.5),a)
    if s["voice"]: cues.append(s["voice"])
# music bed
bed=np.zeros(N)
for k,fr in enumerate((110,138.6,164.8)): bed+=np.sin(2*np.pi*fr*t+k)*0.03
mix+=bed*(0.5+0.5*np.sin(t*.4))
# loudness-ish
mix=np.tanh(mix*1.1)
mix/=np.max(np.abs(mix))*1.02
w=wave.open("sfx.wav","wb");w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR)
w.writeframes((mix*32767*0.95).astype(np.int16).tobytes());w.close()
json.dump(cues,open("voice_cues.json","w"));print(cues)
