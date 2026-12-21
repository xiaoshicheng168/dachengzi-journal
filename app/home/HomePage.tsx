"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRef, useState } from "react";
import { siteName, creatorNickname, realName } from "../content/site";
import { profile, socials, icons } from "../content/profile";
import { fieldNotes, media, storySlug } from "../content/study";
import { articleUrl, asset, Arrow, labels, type Entry, type Open, type View } from "./shared";
import Share from "../share/Share";
import { brand, practice, works, workCard } from "../share/cards";
import Shelf from "./Shelf";

type Props = {
  catalog: Entry[];
  fields: {key: string; name: string; copy: string}[];
};

function Contacts({open, codesOnly = false}: {open: Open; codesOnly?: boolean}) {
  return <div className={codesOnly ? "contact-qr" : "social"} id={codesOnly ? undefined : "social"} aria-label="联系与关注">
    {socials.filter(item => item.enabled).map(item => {
      const label = <><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none"
        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={icons[item.icon]} /></svg>{item.label}</>;
      if ("qr" in item) return <button key={item.icon} onClick={() => open(item.icon === "wechat" ? "wechat" : "channels")}>{label}</button>;
      return codesOnly ? null : <a href={item.href} key={item.icon} rel="noopener noreferrer"
        target={item.icon === "mail" ? undefined : "_blank"}>{label}</a>;
    })}
  </div>;
}

function Viewer({view, open, catalog}: {view: View; open: Open; catalog: Entry[]}) {
  const [large, zoom] = useState(false);
  if (view === "trial") return <iframe title={labels.trial} sandbox="allow-scripts" src={asset(media.trial.src)} />;
  if (view === "film") return <div className="cinema">
    <video controls playsInline preload="metadata" aria-label={media.film.title} src={asset(media.film.src)} />
  </div>;
  if (view === "bull" || view === "wechat" || view === "channels") {
    const code = socials.find(s => s.enabled && s.icon === view);
    const src = view === "bull" ? media.bull.src : code && "qr" in code && code.qr;
    if (!src) return <p>图片暂不可用，可通过邮箱联系我。</p>;
    return <div className={"picture" + (view === "bull" ? "" : " qr") + (large ? " large" : "")}>
      <div className="controls">
        <button aria-pressed={large} onClick={() => zoom(!large)}>{large ? "还原" : "放大"}</button>
        <a href={asset(src)} download>保存图片</a>
      </div>
      <div className="image-area" tabIndex={0}>
        <img src={asset(src)} alt={labels[view] + (view === "bull" ? "图解" : "二维码")} />
      </div>
      {view !== "bull" && <p>微信内可长按识别或保存二维码</p>}
    </div>;
  }
  if (view === "all") return <div className="paper">
    <Link href="/articles/" className="row">按领域与类型浏览文章<Arrow /></Link>
    {[...works.map(workCard), practice].map(item =>
      <Link key={item.path} className="row" href={item.path}>
        <small>{item.type === "practice" ? "实践案例" : item.category}</small><span>{item.title}</span><Arrow diagonal />
      </Link>)}
    {catalog.map(item => <Link key={item.slug} href={articleUrl(item.slug)} className="row">
      <small>{item.category}</small><span>{item.title}</span><Arrow diagonal />
    </Link>)}
  </div>;
  const about = view === "about";
  return <article>
    <img className="seaside" src={asset(profile.portraits.photo)} width="480" height="360" alt={realName+"在海边的背影"} />
    <small>{labels[view]}{!about && " · " + realName}</small>
    <h2>{about ? "你好，我是" + realName + "。" : "你想一起解决什么问题？"}</h2>
    {about ? <>
      <p>{profile.intro[0]}朋友们也叫我{creatorNickname}。</p>
      <p>读，是思想与知识。玩，是创意与探索。做，是将知识转化为实际的产品与服务。</p>
      {catalog.some(a => a.slug === storySlug) && <Link href={articleUrl(storySlug)} className="text-link">从药大的故事读起<Arrow /></Link>}
      <button className="text-link" onClick={() => open("contact")}>聊聊合作<Arrow diagonal /></button>
    </> : <>
      <p>如果你正在梳理医药渠道、策划一场主题分享，或想把一个难讲的概念做成互动作品，可以从一个具体场景聊起。</p>
      <blockquote>想让谁看懂？现在卡在哪里？希望对方看完能做什么？</blockquote>
      <a className="text-link" href={"mailto:"+profile.email}>{profile.email}<Arrow diagonal /></a>
      <p>微信公众号 · {profile.wechat}</p>
      <Contacts open={open} codesOnly />
    </>}
  </article>;
}

export default function HomePage({ catalog, fields }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View | null>(null);
  const close = () => dialog.current?.close();
  const open: Open = key => {
    setView(key);
    const el = dialog.current!;
    if (!el.open) el.showModal();
    el.querySelector("button")?.focus({preventScroll:true});
  };
  const navigation = <>
    <a href="#home" onClick={close}>首页</a>
    <a href="#works" onClick={close}>书房精选</a>
    <a href="#fields" onClick={close}>专业领域</a>
    <button onClick={() => open("trial")}>AI 实验室</button>
    <button onClick={() => open("about")}>关于我</button>
  </>;

  return <div className="study" id="home">
    <a href="#main" className="skip">跳到正文</a>
    <header className="top wrap">
      <a className="logo" href="#home" aria-label={siteName+"首页"}>
        <span className="name-seal" aria-hidden="true"><i>世</i><i>心</i><i>程</i><i>想</i></span>
        <span>{siteName}</span>
      </a>
      <nav aria-label="主导航">{navigation}</nav>
      <button className="join" onClick={() => open("contact")}>商务合作 <Arrow diagonal /></button>
      <button className="burger" aria-label="打开目录" aria-haspopup="dialog" aria-expanded={view==="menu"}
        aria-controls="viewer" onClick={() => open("menu")}><span /><span /></button>
    </header>
    <main id="main">
      <section className="garden">
        <div className="wrap intro">
          <div className="hello">
            <p className="greet">你好，我是{realName} <span className="badge">{creatorNickname}</span></p>
            <h1 className="claim">
              <span><b>读</b>一点世界，</span><span><b>玩</b>一点创意，</span><span><b>做</b>一点改变。</span>
            </h1>
            <p className="intro-copy">{profile.intro[0]}<br />{profile.intro[1]}</p>
            <button className="text-link" onClick={() => open("about")}>我的故事 <Arrow diagonal /></button>
          </div>
          <figure>
            <div className="window"><span className="framing">
              <img className="portrait" width="900" height="1200" fetchPriority="high"
                src={asset(profile.portraits[profile.portrait])} alt={"漫画中的"+realName+"站在图书馆书架前，微笑着竖起大拇指"} />
            </span></div>
            <figcaption>在台上练表达，在台下练倾听。<i aria-hidden="true" /></figcaption>
          </figure>
        </div>
        <img className="land" src={asset("/assets/ink-mountains.svg")} alt="" />
      </section>
      <Shelf open={open} catalog={catalog} />
      <section id="fields" className="fields wrap">
        <h2><Link href="/modules/">专业领域</Link></h2>
        {fields.map(field => <Link key={field.key} href={`/modules/${field.key}/`}>
          <b>{field.name} <Arrow diagonal /></b><small>{fieldNotes[field.key] || field.copy}</small>
        </Link>)}
      </section>
    </main>
    <footer className="wrap">
      <div className="endnote"><p>把复杂的事讲清楚，把有趣的事做出来。</p>
        <button className="text-link" onClick={() => open("contact")}>聊聊合作 <Arrow diagonal /></button>
      </div>
      <Contacts open={open} />
      <div className="base"><span>© {siteName} · {realName}</span>
        <Share card={brand} label="分享书房" /><a href={asset("/feed.xml")}>RSS</a><a href="#home">回到顶部<Arrow /></a>
      </div>
    </footer>
    <dialog ref={dialog} id="viewer" data-key={view} aria-labelledby="viewer-title"
      onClose={() => setView(null)} onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className="tools"><span id="viewer-title">{view && labels[view]}</span>
        {works.map(work => view===work.id && <div className="work-actions" key={work.id}>
          <Link href={workCard(work).path}>详情</Link>
          <Share card={workCard(work)} />
        </div>)}
        <button onClick={close}>关闭　×</button>
      </div>
      <div className="reader" key={view}>
        {view === "menu" ? <nav className="menu" aria-label="移动目录">{navigation}
          <button onClick={() => open("contact")}>商务合作</button>
        </nav> : view && <Viewer view={view} open={open} catalog={catalog} />}
      </div>
    </dialog>
  </div>;
}
