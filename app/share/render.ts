import { creatorNickname, realName, siteName } from "../content/site";
import qrcode from "qrcode-generator";
import { publicUrl, type Card } from "./cards";

const ink = "#252820", paper = "#f8f4e9", red = "#9e2f17";
const song = '"Songti SC", "STSong", "Noto Serif CJK SC", SimSun, serif';
const kai = '"Kaiti SC", STKaiti, KaiTi, '+song;
const captions = {
  brand: ["心", "个人书房", "扫码走进书房"],
  article: ["读", "文章思想卡", "扫码阅读全文"],
  creative: ["玩", "创意作品卡", "扫码体验作品"],
  practice: ["做", "实践产品卡", "扫码试一试"],
};

function canvas(w: number, h: number) {
  const image = document.createElement("canvas");
  image.width=w; image.height=h;
  const ctx=image.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  return ctx;
}

function drawCode(ctx: CanvasRenderingContext2D, card: Card, x:number, y:number, size:number) {
  const qr = qrcode(0,"Q");
  qr.addData(publicUrl(card),"Byte");
  qr.make();
  const n = qr.getModuleCount();
  // Integral modules, a clean quiet zone of at least four modules, and no logo overlay.
  const unit = Math.floor((size-32)/(n+8));
  const offset = Math.floor((size-unit*n)/2);
  if (unit < 1) throw new Error("URL too long");
  ctx.fillStyle="#fff"; ctx.fillRect(x,y,size,size);
  ctx.strokeStyle=red;
  for(const inset of [2,10]) {
    ctx.lineWidth=inset===2 ? 4 : 1;
    ctx.strokeRect(x+inset,y+inset,size-2*inset,size-2*inset);
  }
  ctx.fillStyle=red;
  for(let row=0; row<n; row++) for(let col=0; col<n; col++)
    if(qr.isDark(row,col)) ctx.fillRect(x+offset+col*unit,y+offset+row*unit,unit,unit);
}

export function codeImage(card: Card) {
  const ctx=canvas(720,720);
  drawCode(ctx,card,0,0,720);
  return ctx.canvas.toDataURL("image/png");
}

function wrap(ctx:CanvasRenderingContext2D, text:string, width:number) {
  let line="";
  const rows:string[]=[];
  for(const ch of Array.from(text.replace(/\s+/g," ").trim())) {
    if (line && ctx.measureText(line+ch).width>width && !/[，。！？、：；”）》]/.test(ch)) {
      rows.push(line.trim()); line="";
    }
    line+=ch;
  }
  if(line)rows.push(line.trim());
  return rows;
}

// Prefer a complete clause to an orphan character on the second line.
function balanced(ctx:CanvasRenderingContext2D,value:string,width:number) {
  const rows=wrap(ctx,value,width);
  if(rows.length!==2)return rows;
  const chars=Array.from(value);
  let best=rows,score=Infinity;
  for(let i=2;i<chars.length-1;i++){
    const left=chars.slice(0,i).join("").trim();
    const right=chars.slice(i).join("").trim();
    if(!right || /^[，、。？！：；”）》]/.test(right) || /[“（《]$/.test(left) ||
      (/[a-zA-Z0-9]$/.test(left) && /^[a-zA-Z0-9]/.test(right))) continue;
    const a=ctx.measureText(left).width,b=ctx.measureText(right).width;
    if(Math.max(a,b)>width+10)continue;
    const cost=Math.abs(a-b) - (/[，；。、？！：”]$/.test(left)?width*.6:0);
    if(cost<score){best=[left,right];score=cost}
  }
  return best;
}

async function paintCover(ctx:CanvasRenderingContext2D, src:string, brand:boolean) {
  if (!/^\/(assets|images)\//.test(src)) return false;
  const img = new Image();
  img.src=(process.env.NEXT_PUBLIC_BASE_PATH||"")+src;
  try { await img.decode(); } catch { return false; }
  const [x,y,w,h]=brand?[555,236,445,677]:[80,190,920,365];
  const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
  ctx.save(); ctx.beginPath();
  if(brand) {
    ctx.arc(x+w/2,y+w/2,w/2,Math.PI,2*Math.PI);
    ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();
    ctx.strokeStyle="#b69064";ctx.lineWidth=8;ctx.stroke();
  } else ctx.rect(x,y,w,h);
  ctx.clip();
  const iw=img.naturalWidth*scale, ih=img.naturalHeight*scale;
  ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)*.38,iw,ih);
  ctx.restore();return true;
}

export async function posterImage(card:Card) {
  const ctx=canvas(1080,1440);
  const [mark, kind, action]=captions[card.type];
  ctx.fillStyle=paper;ctx.fillRect(0,0,1080,1440);
  // Repeatable paper texture. A second export should not change the artwork.
  let seed=117;
  const grain=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<64000;i++){
    ctx.fillStyle=i%2?"#95764412":"#6b54340b";
    ctx.fillRect(grain()*1080,grain()*1440,1.5,1.5);
  }
  function text(value:string,x:number,y:number,font:string,color=ink,max=920) {
    ctx.font=font;ctx.fillStyle=color;ctx.fillText(value,x,y,max);
  }
  function rule(y:number) {
    ctx.fillStyle="#918871";ctx.fillRect(80,y,920,1.3);
  }
  ctx.save();ctx.translate(118,102);ctx.rotate(-.07);
  ctx.fillStyle=red;ctx.fillRect(-36,-36,72,72);ctx.strokeStyle=paper;ctx.lineWidth=2;
  ctx.strokeRect(-30,-30,60,60);
  ctx.textAlign="center";text(mark,0,17,"bold 48px "+kai,paper);ctx.restore();
  text(siteName,181,119,"bold 48px "+kai);
  ctx.textAlign="right";text(card.category+"　·　"+kind,1000,113,"30px "+kai,red,540);ctx.textAlign="left";
  rule(157);
  const brand=card.type==="brand";
  const covered=card.cover && await paintCover(ctx,card.cover,brand);
  if(brand){
    text("你好，我是"+realName+"。",80,320,"41px "+kai);
    ["读一点世界，","玩一点创意，","做一点改变。"].forEach((line,i)=>{
      const y=505+122*i;
      text(line[0],80,y,"bold 77px "+song,red);
      text(line.slice(1),158,y,"bold 77px "+song);
    });
  }else{
    const top=covered?590:224;
    let size=88, titles:string[]=[], body:string[]=[];
    for(;size>=48;size-=4){
      ctx.font="bold "+size+"px "+song;
      titles=balanced(ctx,card.title,845);
      if (titles.length>1 && card.breakAfter && card.title.includes(card.breakAfter)) {
        const i=card.title.indexOf(card.breakAfter)+card.breakAfter.length;
        const split=[card.title.slice(0,i),card.title.slice(i)];
        if (split.every(line=>line && ctx.measureText(line).width<=900)) titles=split;
      }
      ctx.font="42px "+song;
      body=balanced(ctx,card.summary,864);
      if(titles.length*size*1.27+body.length*62+36<=1040-top)break;
    }
    size=Math.max(size,48);
    const titleLimit=Math.max(1,Math.floor((1040-top-160)/(size*1.27)));
    const shown=titles.slice(0,titleLimit);
    if(titles.length>shown.length)shown[shown.length-1]+="…";
    const count=Math.max(1,Math.floor((1040-top-shown.length*size*1.27-36)/62));
    const lines=body.slice(0,count);
    if(body.length>count)lines[count-1]+="…";
    let y=top+Math.max(0,(1040-top-shown.length*size*1.27-lines.length*62-36)/2);
    shown.forEach((s,i)=>{
      text(s,82,y+size,"bold "+size+"px "+song,i===1?red:ink,912);y+=size*1.27;
    });
    y+=36;
    lines.forEach(s=>{text(s,84,y+42,"42px "+song,"#4f5146",902);y+=62});
  }
  rule(1060);
  text(creatorNickname,80,1163,"bold 46px "+kai);
  if(card.date)text(card.date,273,1160,"italic 28px Georgia","#645d50");
  text(action,80,1266,"37px "+kai,red);
  text("xiaoshicheng.cn",80,1347,"italic 33px Georgia","#605b4d");
  drawCode(ctx,card,700,1096,300);
  return ctx.canvas.toDataURL("image/png");
}
