// 登場シーンの時間割。テンポや構図の調整は、このファイルだけで済むようにしている。
// 秒はすべてシーンの先頭から。hit はボス名の1文字目が打ちつけられる瞬間。
export type SoundKind =
  | 'boom' | 'drum' | 'whoosh' | 'thunder' | 'light' | 'slash' | 'wave' | 'roar' | 'puff' | 'out';
export interface Cue { at:number; kind:SoundKind; power?:number; pitch?:number; long?:number }
type V3 = [number,number,number];
export interface Shot {
  t:number; p:V3; l:V3; f:number;
  s?:number;        // ボスを横へ寄せ、名前の場所をあける量（画面半幅に対する割合）
  cut?:boolean;     // 直前から補間せず、ここで切り替える
  follow?:boolean;  // 動いている相手（竜の頭・忍者の影）を見続ける
}
export interface Entrance {
  length:number; hit:number; flashes:number[];
  shakes:{at:number;amp:number}[]; shots:Shot[]; cues:Cue[];
}

const finale=(hit:number,end:number,y=1.95,far=8.9):Shot[]=>[
  {t:hit,p:[-.5,.75,far],l:[0,y,0],f:37,s:.42},
  {t:end,p:[.45,1.1,far-1.05],l:[0,y,0],f:37,s:.42},
];

export const entrances:Record<string,Entrance>={
  dondon:{length:4.2,hit:2.6,flashes:[.85,2.6],
    shakes:[{at:.85,amp:.34},{at:1.62,amp:.1},{at:1.98,amp:.14},{at:2.6,amp:.16}],
    shots:[
      {t:0,p:[.7,.5,7.6],l:[0,11,0],f:54},
      {t:.45,p:[.7,.5,7.6],l:[0,8,0],f:54},
      {t:.85,p:[.5,.6,7.8],l:[0,1.7,0],f:50},
      {t:1.33,p:[.2,.8,7.3],l:[0,1.8,0],f:46},
      {t:1.34,p:[-2.2,1.25,3.9],l:[0,1.5,.3],f:46,cut:true},
      {t:2.2,p:[-1.1,1,3.5],l:[0,1.6,.3],f:44},
      {t:2.21,p:[0,.4,5],l:[0,2.35,0],f:52,cut:true},
      ...finale(2.6,4.2),
    ],
    cues:[
      {at:.02,kind:'whoosh',long:.85,power:.8},{at:.85,kind:'boom',power:1},
      {at:1.62,kind:'drum',power:1},{at:1.98,kind:'drum',power:1.15,pitch:.86},
      {at:2.22,kind:'roar',pitch:1,long:1.1},
    ]},
  nobiru:{length:4.4,hit:2.85,flashes:[2.12,2.85],
    shakes:[{at:2.85,amp:.12}],
    shots:[
      {t:0,p:[0,1.5,27],l:[0,2.5,0],f:50},
      {t:1.72,p:[0,1.9,10.5],l:[0,2.5,0],f:46},
      {t:1.73,p:[.5,2.3,4.6],l:[0,2.3,0],f:34,cut:true},
      {t:2.44,p:[.2,2.3,3.9],l:[0,2.3,0],f:34},
      {t:2.45,p:[-1.5,.7,6.2],l:[0,2.3,0],f:50,cut:true},
      ...finale(2.85,4.4,2.15,9.4),
    ],
    cues:[
      ...Array.from({length:10},(_,i):Cue=>({at:.1+i*.145,kind:'light',pitch:1+i*.09,power:.6+.03*i})),
      {at:1.7,kind:'out'},{at:2.12,kind:'light',pitch:.5,power:1.1},
      {at:2.42,kind:'whoosh',long:.5,power:.9},{at:2.5,kind:'roar',pitch:1.7,long:.9,power:.7},
    ]},
  tatamaru:{length:4.1,hit:2.55,flashes:[1.42,2.55],
    shakes:[{at:1.42,amp:.12},{at:2.55,amp:.13}],
    shots:[
      {t:0,p:[-13.5,1.5,7.5],l:[-15,1.6,-1],f:44,follow:true},
      {t:1.02,p:[.8,1.5,7.5],l:[-1,1.6,-1],f:44,follow:true},
      {t:1.3,p:[.2,1.7,8.3],l:[0,3.4,-1],f:48},
      {t:2.28,p:[0,1.5,9.6],l:[0,2.2,0],f:49},
      ...finale(2.55,4.1,1.85,8.5),
    ],
    cues:[
      ...[.12,.3,.48,.66,.84,1.02].map((at,i):Cue=>({at,kind:'whoosh',long:.17,power:.34+.05*i,pitch:1.7})),
      {at:1.12,kind:'whoosh',long:.3,power:.6,pitch:2},{at:1.42,kind:'slash',power:1},
      {at:1.78,kind:'drum',power:.5,pitch:1.5},{at:1.92,kind:'drum',power:.5,pitch:1.6},{at:2.06,kind:'drum',power:.5,pitch:1.7},
      {at:2.5,kind:'puff',power:.9},
    ]},
  takoking:{length:4.4,hit:2.8,flashes:[1.75,2.8],
    shakes:[{at:.12,amp:.05},{at:.7,amp:.07},{at:1.75,amp:.13},{at:2.8,amp:.2}],
    shots:[
      {t:0,p:[1.6,.55,12.5],l:[0,1.1,-2],f:50},
      {t:1.15,p:[.7,.6,10.8],l:[0,2.1,-2],f:52},
      {t:1.7,p:[0,2.9,10.4],l:[0,2.3,-1],f:52},
      {t:2.35,p:[0,.8,7.1],l:[0,2.2,0],f:50},
      ...finale(2.8,4.4,1.85,9),
    ],
    cues:[
      {at:0,kind:'wave',long:1.7,power:.7},{at:.12,kind:'puff',pitch:.7},{at:.4,kind:'puff',pitch:.8},
      {at:.7,kind:'puff',pitch:.65},{at:.96,kind:'puff',pitch:.75},
      {at:1.2,kind:'wave',long:1.5,power:1.1},{at:1.75,kind:'boom',power:.8},
      {at:2.3,kind:'roar',pitch:.82,long:1},{at:2.8,kind:'wave',long:1.2,power:.9},
    ]},
  goro:{length:4.3,hit:2.75,flashes:[.4,1.15,1.95,2.75],
    shakes:[{at:.4,amp:.05},{at:1.15,amp:.1},{at:1.95,amp:.26},{at:2.75,amp:.17}],
    shots:[
      {t:0,p:[3.5,3.6,15],l:[-2,3.4,-8],f:50},
      {t:1.09,p:[2.2,3.2,13],l:[-2,3.6,-8],f:50},
      {t:1.1,p:[2.5,1.2,-5.4],l:[0,2.3,0],f:50,cut:true},
      {t:1.88,p:[1.2,1,-5],l:[0,2.4,0],f:50},
      {t:1.89,p:[-.7,.5,5.9],l:[0,2.3,0],f:54,cut:true},
      {t:2.5,p:[-.2,.9,5.1],l:[0,2.2,0],f:50},
      ...finale(2.75,4.3,1.95,9),
    ],
    cues:[
      {at:.4,kind:'thunder',power:.55},{at:1.15,kind:'thunder',power:.75},{at:1.95,kind:'thunder',power:1.15},
      {at:2.2,kind:'drum',pitch:1.15},{at:2.36,kind:'drum',pitch:.95},{at:2.52,kind:'drum',pitch:1.15},
      {at:2.75,kind:'thunder',power:.8},{at:2.75,kind:'roar',pitch:1.25,long:.9,power:.8},
    ]},
  kaguraou:{length:4.6,hit:2.95,flashes:[2.95],
    shakes:[{at:.87,amp:.055},{at:1.54,amp:.075},{at:2.95,amp:.14}],
    shots:[
      {t:0,p:[3.7,1.1,6.5],l:[1,1.6,-.3],f:39},
      {t:.91,p:[2.45,1.5,6.0],l:[.6,1.8,-.15],f:38},
      {t:1.65,p:[1.1,2.2,5.2],l:[0,2.45,.3],f:36},
      {t:2.26,p:[.38,2.45,4.55],l:[0,2.65,.35],f:36},
      ...finale(2.95,4.6,1.87,10.8),
    ],
    cues:[{at:.1,kind:'whoosh',power:.32,pitch:.75,long:.7},
      {at:.87,kind:'drum',power:.72,pitch:.76},{at:1.54,kind:'drum',power:.96,pitch:.72},
      {at:2.42,kind:'roar',power:.77,pitch:.77,long:.75},{at:2.95,kind:'boom',power:.82,pitch:.8}]},
  tsukikage:{length:4.6,hit:3,flashes:[1.5,3],
    shakes:[{at:1.5,amp:.12},{at:3,amp:.21}],
    shots:[
      {t:0,p:[-3,1,12],l:[0,5,-6],f:49},
      {t:1.5,p:[1,1.4,8],l:[0,2,0],f:44},
      {t:2.4,p:[0,2,4.6],l:[0,2.36,.55],f:40},
      ...finale(3,4.6,1.9,11.8),
    ],
    cues:[{at:0,kind:'light'},{at:.55,kind:'whoosh',long:1},
      {at:1.5,kind:'boom'},{at:2.15,kind:'slash'},{at:2.44,kind:'slash',pitch:1.3},
      {at:3,kind:'boom',pitch:.75},{at:3.1,kind:'light'}]},
  ryuga:{length:4.6,hit:3.1,flashes:[2.25,3.1],
    shakes:[{at:1.62,amp:.16},{at:2.25,amp:.17},{at:2.55,amp:.14},{at:3.1,amp:.2}],
    shots:[
      {t:0,p:[0,2.4,10],l:[-8,5,-20],f:48,follow:true},
      {t:1.78,p:[-.6,2,11],l:[0,3,0],f:56,follow:true},
      {t:1.79,p:[-1.1,2,4.7],l:[0,2.5,.6],f:42,cut:true},
      {t:2.2,p:[-.5,1.9,4],l:[0,2.4,.6],f:42},
      {t:2.78,p:[0,1.6,4.6],l:[0,2.4,.4],f:48},
      ...finale(3.1,4.6,1.9,9),
    ],
    cues:[
      {at:0,kind:'whoosh',long:1.1,power:.5,pitch:.6},{at:.75,kind:'whoosh',long:.95,power:1.1,pitch:.8},
      {at:1.62,kind:'boom',power:.5},{at:2.2,kind:'roar',pitch:.68,long:1.7,power:1.25},
      {at:2.3,kind:'whoosh',long:.9,power:.9,pitch:.7},{at:3.1,kind:'boom',power:1},
    ]},
};

/** ボスの準備をここまで待つ。学校のタブレットは10秒近くかかることがある（待つ間も「スキップ」は押せる）。 */
export const PATIENCE_MS=15000;
export const STAMP=.11;
export const stampTimes=(model:string,name:string)=>[...name].map((_,i)=>entrances[model].hit+i*STAMP);

const ease=(x:number)=>x*x*(3-2*x);
export function cameraAt(model:string,t:number) {
  const {shots}=entrances[model];
  let i=0;
  while(i<shots.length-1 && shots[i+1].t<=t) i++;
  const a=shots[i], b=shots[i+1];
  const k=b && !b.cut ? ease(Math.min(1,Math.max(0,(t-a.t)/(b.t-a.t)))) : 0;
  const mix=(x:number,y:number)=>x+(y-x)*k;
  const q=b ?? a;
  return {
    p:a.p.map((v,j)=>mix(v,q.p[j])) as V3, l:a.l.map((v,j)=>mix(v,q.l[j])) as V3,
    f:mix(a.f,q.f), s:mix(a.s??0,q.s??0), follow:mix(Number(!!a.follow),Number(!!q.follow)),
  };
}

// 同じボスへの再挑戦では待たせない。記録はアプリを開いている間だけ。
const seen=new Set<string>();
export const markSeen=(model:string)=>void seen.add(model);
export const resetSeen=()=>seen.clear();
export function playRange(model:string,reduced:boolean) {
  const {hit,length}=entrances[model];
  if(reduced) return {from:hit+.8,to:hit+2.3,still:true};
  if(seen.has(model)) return {from:hit-.1,to:hit+1.4,still:false};
  return {from:0,to:length,still:false};
}
