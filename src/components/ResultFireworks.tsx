import { useEffect, useRef } from 'react';

// One short, time-based display, confined to the award banner.
export function ResultFireworks({grand}: {grand:boolean}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bursts = [
      {x:.14,y:.36,start:0,color:'#ffab42'},
      {x:.86,y:.29,start:.18,color:'#56e3ff'},
      {x:.77,y:.61,start:.54,color:'#ff76a0'},
      {x:.24,y:.56,start:.73,color:'#ffe65d'},
      {x:.5,y:.42,start:.98,color:'#fff3a9'},
    ].slice(0,grand ? 5 : 2);
    const start = performance.now();
    let frame = 0;
    function draw(now:number) {
      if (!ctx) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const dpr = Math.min(devicePixelRatio,1.5);
      if(canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
        canvas.width=Math.round(w*dpr);
        canvas.height=Math.round(h*dpr);
        ctx.scale(dpr,dpr);
      }
      ctx.clearRect(0,0,w,h);
      ctx.globalCompositeOperation='lighter';
      ctx.lineCap='round';
      const elapsed = (now-start)/1000;
      for(const b of bursts) {
        const t = elapsed-b.start;
        if(t<0 || t>=1.32) continue;
        const x=w*b.x, y=h*b.y;
        const radius=Math.min(w*.23,h*.54);
        const reach=radius*(1-Math.exp(-3.8*t));
        for(let i=0;i<72;i++){
          const angle=i*2.39996;
          const speed=1-(i%3)*.2;
          const dx=Math.cos(angle)*speed, dy=Math.sin(angle)*speed;
          const fall=t*t*h*.21;
          const trail=reach*(.28*Math.exp(-3*t)+.018);
          ctx.globalAlpha=(1-t/1.32)*(.74+.25*Math.cos(i+t*24));
          ctx.strokeStyle=i%3 ? b.color : '#fffbd7';
          ctx.lineWidth=i%3 ? 2 : 3;
          ctx.beginPath();
          ctx.moveTo(x+dx*(reach-trail),y+dy*(reach-trail)+fall-t*3);
          ctx.lineTo(x+dx*reach,y+dy*reach+fall);
          ctx.stroke();
        }
      }
      if(elapsed<bursts[bursts.length-1].start+1.32) frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return ()=>cancelAnimationFrame(frame);
  },[grand]);
  return <canvas className="result-fireworks" ref={ref} aria-hidden="true"/>;
}
