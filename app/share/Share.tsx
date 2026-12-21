"use client";
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { publicUrl, type Card } from "./cards";
import "./share.css";

function Panel({card, onClose}: {card:Card; onClose:()=>void}) {
  const [kind, setKind]=useState<"code"|"poster">("code");
  const [image, setImage]=useState("");
  const [status, setStatus]=useState("");
  const [busy, setBusy]=useState(false);
  const address=useRef<HTMLInputElement>(null);
  const url=publicUrl(card);
  const label=kind==="code"?"二维码":"分享海报";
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
    setBusy(true);setKind(next);setImage("");setStatus("");
    try {
      const {codeImage,posterImage}=await import("./render");
      setImage(next==="code"?codeImage(card):await posterImage(card));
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
      <div className="share-options">
        <button disabled={busy} aria-pressed={!!image && kind==="code"} onClick={()=>generate("code")}>查看二维码</button>
        <button disabled={busy} aria-pressed={!!image && kind==="poster"} onClick={()=>generate("poster")}>生成分享海报</button>
      </div>
      <p role="status">{busy?"正在本机生成…":status}</p>
      {image && <>
        <img key={kind} className={"share-"+kind} src={image} alt={card.title+" · "+label} />
        <a className="share-save" href={image} download={card.title+"-"+label+".png"}>保存图片</a>
        <p>微信内可长按图片保存到相册</p>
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
