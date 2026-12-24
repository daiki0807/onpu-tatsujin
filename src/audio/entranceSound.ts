import type { Cue } from '../game/entrance';
import { sfxBank } from './SfxBank';

/** 登場シーンの効果音を合成＋CC0実録音源のハイブリッドで鳴らす。戻り値を呼ぶと、ぷつっと鳴らさずに止まる。 */
export function playEntrance(ctx:AudioContext,out:AudioNode,cues:Cue[],stamps:number[],from:number) {
  // 少し先から鳴らす。音の頭がわずかに早い効果音でも、過去の時刻にならない
  const start=ctx.currentTime+.06-from, playing:AudioScheduledSourceNode[]=[];
  const length=Math.floor(ctx.sampleRate*1.6), noise=ctx.createBuffer(1,length,ctx.sampleRate), data=noise.getChannelData(0);
  for(let i=0;i<length;i++) data[i]=Math.random()*2-1;

  function sample(at:number, id: Parameters<typeof sfxBank.play>[2], volume:number, rate=1, maxDuration?:number) {
    return sfxBank.play(ctx, out, id, { atTime: start + at, volume, rate, maxDuration, track: playing });
  }

  function voice(src:AudioScheduledSourceNode,tail:AudioNode,at:number,long:number,volume:number,attack:number) {
    const gain=ctx.createGain(), t=start+at;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(volume,t+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,t+long);
    tail.connect(gain).connect(out);
    src.start(t); src.stop(t+long+.02);
    playing.push(src);
  }
  function tone(at:number,type:OscillatorType,a:number,b:number,long:number,volume:number,attack=.005,glide=.5) {
    const osc=ctx.createOscillator();
    osc.type=type;
    osc.frequency.setValueAtTime(a,start+at);
    osc.frequency.exponentialRampToValueAtTime(b,start+at+long*glide);
    voice(osc,osc,at,long,volume,attack);
  }
  function hiss(at:number,kind:BiquadFilterType,a:number,b:number,long:number,volume:number,attack=.005,q=.8) {
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    src.buffer=noise; src.loop=true;
    filter.type=kind; filter.Q.value=q;
    filter.frequency.setValueAtTime(a,start+at);
    filter.frequency.exponentialRampToValueAtTime(b,start+at+long*.8);
    src.connect(filter);
    voice(src,filter,at,long,volume,attack);
  }
  function roar(at:number,pitch:number,long:number,power:number) {
    // のこぎり波を2本ずらし、ゆっくりうならせて、低い所だけ通す
    const filter=ctx.createBiquadFilter(), t=start+at;
    filter.type='lowpass'; filter.Q.value=5;
    filter.frequency.setValueAtTime(260*pitch,t);
    filter.frequency.linearRampToValueAtTime(1250*pitch,t+long*.3);
    filter.frequency.exponentialRampToValueAtTime(190*pitch,t+long);
    for(const detune of [0,17]) {
      const osc=ctx.createOscillator(), wobble=ctx.createOscillator(), depth=ctx.createGain();
      osc.type='sawtooth'; osc.detune.value=detune;
      osc.frequency.setValueAtTime(78*pitch,t);
      osc.frequency.linearRampToValueAtTime(124*pitch,t+long*.28);
      osc.frequency.exponentialRampToValueAtTime(58*pitch,t+long);
      wobble.frequency.value=27; depth.gain.value=13*pitch;
      wobble.connect(depth).connect(osc.frequency);
      wobble.start(t); wobble.stop(t+long);
      playing.push(wobble);
      osc.connect(filter);
      if(detune) { osc.start(t); osc.stop(t+long); playing.push(osc); } else voice(osc,filter,at,long,.3*power,.07);
    }
    hiss(at,'bandpass',420*pitch,900*pitch,long*.9,.2*power,.09,.9);
  }

  for(const {at,kind,power=1,pitch=1,long=1} of cues) {
    if(at<from-.02) continue;
    switch(kind) {
      case 'boom':
        sample(at,'boom',.92*power,Math.max(.75,Math.min(1.25,pitch)));
        tone(at,'sine',135*pitch,30,1.25,.66*power,.004,.4);
        hiss(at,'lowpass',1900,110,.72,.42*power);
        break;
      case 'drum':
        tone(at,'sine',200*pitch,58*pitch,.58,.72*power,.003,.35);
        hiss(at,'bandpass',1500*pitch,380,.095,.34*power,.002);
        break;
      case 'whoosh':
        if (long < .35) sample(at,'swish',.52*power,Math.max(.8,Math.min(1.4,pitch*.8)));
        hiss(at,'bandpass',420*pitch,2300*pitch,long,.3*power,long*.6,1.1);
        break;
      case 'thunder':
        sample(at,'thunder',.95*power,Math.max(.85,Math.min(1.2,pitch)),Math.max(.8,long*1.4));
        hiss(at,'highpass',2600,900,.18,.32*power,.002);
        tone(at+.02,'sine',88,30,1.15,.44*power,.01);
        break;
      case 'light':
        tone(at,'triangle',620*pitch,640*pitch,.38,.15*power);
        tone(at,'sine',1240*pitch,1250*pitch,.22,.06*power);
        hiss(at,'bandpass',900,2600,.12,.1*power,.02);
        break;
      case 'out':
        tone(at,'sine',420,90,.4,.2*power);
        hiss(at,'lowpass',1600,140,.35,.22*power,.02);
        break;
      case 'slash':
        // タタ丸の竹斬り：実録の大太刀一閃＋金属の抜刀きらめき＋芯のある低音
        sample(at-.02,'sword_slash_heavy',1.05*power,1.02);
        sample(at+.01,'parry',.42*power,1.45,.65);
        hiss(at-.03,'bandpass',1500,8200,.22,.32*power,.05,1.4);
        tone(at,'sine',165,52,.24,.45*power,.004);
        break;
      case 'wave':
        sample(at,'wave',.85*power,Math.max(.8,Math.min(1.25,pitch)),Math.max(.7,long));
        hiss(at,'lowpass',260,1500*pitch,long,.34*power,long*.55,.5);
        hiss(at+long*.4,'highpass',3200,1900,long*.6,.07*power,long*.2);
        break;
      case 'puff':
        hiss(at,'lowpass',2100*pitch,260,.42,.36*power,.012);
        tone(at,'sine',170*pitch,62,.25,.24*power);
        break;
      case 'roar':
        sample(at,'roar',.95*power,Math.max(.68,Math.min(1.45,pitch)),Math.max(.7,long));
        roar(at,pitch,long,.72*power);
        break;
    }
  }
  // 名前は1文字ごとに重厚な太鼓、最後に拍子木＋銅鑼の余韻。名前が出そろった所から始まる版は、太鼓を1つだけ
  const beats=stamps[0]<from-.02 ? [from+.05] : stamps;
  beats.forEach((at,i)=>{
    const last=i===beats.length-1;
    tone(at,'sine',(last?158:210)+i*8,last?40:74,last?.95:.32,last?.76:.48,.003,.35);
    hiss(at,'bandpass',1900,520,.075,.28,.002);
    if (last) sample(at,'gong',.52,.92);
  });
  for(const at of [.46,.62]) {
    const t=beats[beats.length-1]+at;
    tone(t,'triangle',1780,1690,.13,.24,.002); tone(t,'sine',2960,2900,.07,.1,.002);
  }
  return ()=>{ for(const node of playing) try { node.stop(ctx.currentTime+.05); } catch { /* もう止まっている */ } };
}
