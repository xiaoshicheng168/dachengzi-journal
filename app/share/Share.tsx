"use client";
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { publicUrl, type Card } from "./cards";
import "./share.css";

type Format = "code" | "poster";

// Bound memory to one card. Never persist content or generated images.
let recent: { key: string; pictures: Partial<Record<Format,string>> } | undefined;
async function picture(card: Card, kind: Format) {
  const key = JSON.stringify(card);
  if (!recent || recent.key !== key) recent = { key, pictures:{} };
  const cache = recent.pictures;
  if (cache[kind]) return cache[kind];
  const {codeImage, posterImage} = await import("./render");
  const data = kind === "code" ? codeImage(card) : await posterImage(card);
  cache[kind] = data;
  return data;
}

function nativeFile(image: string, name: string) {
  if (typeof navigator.canShare !== "function" || typeof navigator.share !== "function") return;
  try {
    const bytes = Uint8Array.from(atob(image.split(",")[1]), c => c.charCodeAt(0));
    const file = new File([bytes], name, { type:"image/png" });
    if (navigator.canShare({files:[file]})) return file;
  } catch { /* Download and long press remain available. */ }
}

function Panel({card, onClose}: {card:Card; onClose:()=>void}) {
  const [kind, setKind]=useState<Format>("code");
  const [file, setFile]=useState<File>();
  const [image, setImage]=useState("");
  const [status, setStatus]=useState("");
  const [busy, setBusy]=useState(false);
  const address=useRef<HTMLInputElement>(null);
  const url=publicUrl(card);
  const label=kind==="code"?"二维码":"分享海报";
  function filename(format: Format) {
    return card.title.slice(0,64).replace(/[\\/:*?"<>|]/g,"-")+"-"+(format==="code"?"二维码":"分享海报")+".png";
  }
  async function send() {
    if (!file) return;
    try { await navigator.share({files:[file],title:card.title}); }
    catch (error) {
      if ((error as Error).name !== "AbortError") setStatus("当前浏览器无法调用系统分享，请长按图片保存。");
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("已复制正式链接");
    } catch {
      address.current?.focus();
      address.current?.select();
      setStatus("请长按或手动复制已选中的链接");
    }
  }
  async function generate(next:typeof kind) {
    setBusy(true);setKind(next);setImage("");setFile(undefined);setStatus("");
    try {
      const data = await picture(card,next);
      setImage(data);
      setFile(nativeFile(data,filename(next)));
    } catch {
      setStatus("图片生成失败，可重试或直接复制链接。");
    } finally {setBusy(false)}
  }
  return <dialog className="share-panel" aria-label="分享内容" ref={node=>{
    if(node && !node.open)node.showModal();
  }} onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close()}}>
    <div className="share-inner">
      <div className="share-head"><strong>分享给朋友</strong>
        <button onClick={e=>e.currentTarget.closest("dialog")?.close()}>关闭 ×</button>
      </div>
      <h2>{card.title}</h2>
      <div className="share-url"><input aria-label="正式链接" ref={address} readOnly value={url} onFocus={e=>e.currentTarget.select()}/>
        <button onClick={copy}>复制链接</button></div>
      {process.env.NEXT_PUBLIC_SHARE_PREVIEW==="1" &&
        <p className="preview-note">{card.type==="creative" || card.type==="practice"
          ? "候选预览 · 此正式链接将在发布后生效，请暂勿转发。"
          : "候选预览 · 链接与二维码均对应正式站。"}</p>}
      <div className="share-options">
        <button disabled={busy} aria-pressed={!!image && kind==="code"} onClick={()=>generate("code")}>查看二维码</button>
        <button disabled={busy} aria-pressed={!!image && kind==="poster"} onClick={()=>generate("poster")}>生成分享海报</button>
      </div>
      <p role="status">{busy?"正在本机生成…":status}</p>
      {image && <>
        <img key={kind} className={"share-"+kind} src={image} alt={card.title+" · "+label} />
        <div className="image-actions">
          <a className="share-save" href={image} download={filename(kind)}>保存图片</a>
          {file && <button onClick={send}>系统分享</button>}
        </div>
        <p>微信内可长按上方图片，选择保存到相册</p>
      </>}
    </div>
  </dialog>;
}

export default function Share({card,label="分享"}:{card:Card;label?:string}) {
  const [shown,show]=useState(false);
  return <>
    <button className="share-launch" aria-haspopup="dialog" onClick={()=>show(true)}>
      <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2" />
      </svg>{label}
    </button>
    {shown && createPortal(<Panel card={card} onClose={()=>show(false)}/>,document.body)}
  </>;
}
