"""Original, non-musical ceremonial drum impact and ground rumble."""
import math, random, wave, struct
from pathlib import Path
RATE, DURATION, IMPACT = 44100, 3.10, .480
rng=random.Random(87035)
samples=[]
low=mid=0.0
for n in range(round(RATE*DURATION)):
    t=n/RATE
    noise=rng.uniform(-1,1)
    low += .017*(noise-low)
    mid += .12*(noise-mid)
    # Pulling air and a resonant breath, then a single heavy drum strike.
    if t < IMPACT:
        u=t/IMPACT
        v=(.17*(mid-low)+.09*math.sin(2*math.pi*(47*t+30*t*t)))*math.sin(math.pi*u)**1.35
    else:
        x=t-IMPACT
        a=1-math.exp(-x/.002)
        phase=2*math.pi*(53*x+32*.075*(1-math.exp(-x/.075)))
        membrane=(math.sin(phase)+.33*math.sin(phase*1.62)+.12*math.sin(phase*2.15))*math.exp(-x*2.8)
        skin=(.22*noise+.22*(mid-low))*math.exp(-x*54)
        gong=sum(g*math.sin(2*math.pi*f*x+.18)*math.exp(-x*d) for f,g,d in [(119,.13,2.4),(223,.075,3.5),(357,.043,4.2),(612,.024,5.6)])
        rumble=(low*1.2+.12*math.sin(2*math.pi*36*x))*math.exp(-x*1.55)*(1-math.exp(-x*12))
        v=a*(.94*membrane+skin+gong+rumble)
    v*=min(1,(DURATION-t)/.20)
    samples.append(v)
peak=max(map(abs,samples)); crest=max(range(len(samples)),key=lambda i:abs(samples[i]))/RATE
assert IMPACT<=crest<IMPACT+.080,(crest,peak)
gain=32767*10**(-7/20)/peak
out=Path(__file__).resolve().parent.parent/'public/sfx/kaguraou_finisher.wav'
with wave.open(str(out),'wb') as f:
    f.setparams((1,2,RATE,0,'NONE','not compressed'))
    f.writeframes(b''.join(struct.pack('<h',round(s*gain)) for s in samples))
print(out.name, DURATION, crest)
