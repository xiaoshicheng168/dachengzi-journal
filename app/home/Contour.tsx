"use client";

import { useEffect, useRef } from "react";

// The contours illustrate the two annotated positions in the 78-example exercise.
export default function Contour({ matched }: { matched: boolean }) {
 const chart = useRef<HTMLCanvasElement>(null);
 const label = useRef<HTMLSpanElement>(null);
 const progress = useRef(0);
 useEffect(() => {
 const canvas = chart.current!;
 const pin = label.current!;
 const ctx = canvas.getContext('2d')!;
 if (!ctx) return;
 const mode = Number(matched);
 let frame=0, t=progress.current;
 const bell=(x:number,y:number,w:number,h:number)=>Math.exp(-Math.pow(x/w,2)-Math.pow(y/h,2));
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
  if(!w||!h)return;
  canvas.width=w*d;canvas.height=h*d;ctx.scale(d,d);
  const xPin=.785-t*.549;
  function point(x:number,z:number){
    const s=x+.12*(z-.5);
    const a=bell(s-.245,z-.38,.143,.41)*(.25+t*.41);
    const b=bell(s-.647,z-.43,.14,.435)*(.612-t*.306);
    const c=bell(s-.823,z-.71,.15,.44)*.254;
    const grain=.024*Math.sin(28*s+7*z)+.021*Math.sin(16*s-10*z);
    const pad=Math.max(50,h*.19);
    return pad+(h-pad-6)*(.55+z*.42-a-b-c-grain);
  }
  ctx.lineWidth=.7;ctx.strokeStyle='#59685033';ctx.setLineDash([2,5]);
  for(let j=1;j<6;j++){
   ctx.beginPath();ctx.moveTo(0,h*j/6);ctx.lineTo(w,h*j/6);ctx.stroke();
  }
  ctx.setLineDash([]);
  const n=w>460?62:48,m=160;
  for(let j=0;j<n;j++){
   const z=j/n,shape=new Path2D();
   for(let i=0;i<=m;i++){
     const x=i/m,y=point(x,z);
     if(i)shape.lineTo(w*x,y);else shape.moveTo(0,y);
   }
   ctx.fillStyle='rgba(241,236,219,.94)';
   ctx.beginPath();const fill=new Path2D(shape);fill.lineTo(w,h);fill.lineTo(0,h);ctx.fill(fill);
   const gradient=ctx.createLinearGradient(0,0,w,0);
   for(const [pos,col] of [[0,'#3a665a22'],[.175,'#27514a'],[.38,'#63857a'],[.63,'#183c35'],[.86,'#346152'],[1,'#466e6122']] as const)gradient.addColorStop(pos,col);
   ctx.globalAlpha=.88-.43*z;ctx.strokeStyle=gradient;ctx.lineWidth=w>480?1.12:.9;ctx.stroke(shape);
   if(j<n-1){
    ctx.lineWidth=.55;ctx.globalAlpha=.37;
    ctx.beginPath();
    for(let i=0;i<=m;i+=2){const x=i/m;ctx.moveTo(w*x,point(x,z));ctx.lineTo(w*x,point(x,(j+1)/n));}
    ctx.stroke();
   }
   ctx.globalAlpha=1;
  }
  const x=w*xPin,y=point(xPin,.39),top=Math.max(39,Math.min(y-37,52));
  ctx.strokeStyle='#703c28';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(x,top+5);ctx.lineTo(x,y+26);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#bb381d';ctx.strokeStyle='#b5432e';
  for(const r of [5,10,16]){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);if(r===5)ctx.fill();else{ctx.globalAlpha=11/r;ctx.stroke()}}
  ctx.globalAlpha=1;
  pin.style.top=top+'px';pin.style.left=x+'px';
 }

 const observer = new ResizeObserver(draw);
 observer.observe(canvas);
 if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || t === mode) {
   t=progress.current=mode;
   draw();
 } else {
   const now=performance.now(), start=t;
   function tick(ms:number){
     const p=Math.max(0,Math.min(1,(ms-now)/530));
     t=progress.current=start+(mode-start)*p*p*(3-2*p);
     draw();
     if(p<1) frame=requestAnimationFrame(tick);
   }
   frame=requestAnimationFrame(tick);
 }
 return () => { observer.disconnect(); cancelAnimationFrame(frame); };
 },[matched]);
 return <div className="plot"><canvas ref={chart} aria-hidden="true" />
   <span className="pin" ref={label} aria-live="polite">{matched?'匹配度':'热度'} 第 <b>{matched?'01':'63'}</b> 名</span>
 </div>;
}
