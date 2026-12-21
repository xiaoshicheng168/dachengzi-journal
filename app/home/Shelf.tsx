/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState, type KeyboardEvent } from "react";
import { media, picks, methodSlug, visit } from "../content/study";
import { Arrow, articleUrl, asset, type Entry, type Open } from "./shared";
import Share from "../share/Share";
import { practice } from "../share/cards";
import Contour from "./Contour";

const sections = [
  ["read", "读", "阅读思想"],
  ["play", "玩", "探索世界"],
  ["do", "做", "解决问题"],
];

function Reading({ catalog, open }: { catalog: Entry[]; open: Open }) {
  const [index, setIndex] = useState(0);
  const stories = picks.flatMap(({slug, art, breakAfter}) => {
    const article = catalog.find(a => a.slug === slug);
    return article ? [{ ...article, art, breakAfter }] : [];
  });
  const count = stories.length + 1;
  const entry = stories[index];
  const { art, title, summary } = entry || media.bull;
  const cut = entry && title.includes(entry.breakAfter)
    ? title.indexOf(entry.breakAfter) + entry.breakAfter.length : 0;
  const cover = <img src={asset(art)} width="600" height="400" alt="" />;
  function turn(delta: number) {
    setIndex((index + delta + count) % count);
    if (document.getElementById("read")!.getBoundingClientRect().top < 0)
      document.getElementById("works")?.scrollIntoView();
  }
  return <>
    <div className="stories" aria-live="polite">
      <div className="spread" key={index}>
        {entry ? <Link href={articleUrl(entry.slug)} className="art" aria-label={title}>{cover}</Link>
          : <button className="art" aria-label={title} onClick={() => open("bull")}>{cover}</button>}
        <div className="editor">
          <span className="kicker">卷首选读　·　{entry?.category ?? "商业图解"}</span>
          <h2>{cut ? <>{title.slice(0,cut)}<br />{title.slice(cut)}</> : title}</h2><p>{summary}</p>
          {entry ? <Link className="text-link" href={articleUrl(entry.slug)}>阅读全文<Arrow /></Link>
            : <button className="text-link" onClick={() => open("bull")}>展开图解<Arrow /></button>}
        </div>
      </div>
    </div>
    <div className="leaf">
      {count > 1 && <div className="pager">
        <button aria-label="上一篇" onClick={() => turn(-1)}><Arrow /></button>
        <span className="folio">{String(index+1).padStart(2,"0")} / {String(count).padStart(2,"0")}</span>
        <button aria-label="下一篇" onClick={() => turn(1)}><Arrow /></button>
      </div>}
      <Link className="minor" href="/articles/">更多选读<Arrow diagonal /></Link>
    </div>
  </>;
}

function Experiment({open}: {open: Open}) {
  const [matched, setMatched] = useState(false);
  return <>
    <div className="spread">
      <div className="experiment">
        <Contour matched={matched} />
        <div className="metric" role="group" aria-label="切换排名方式">
          <button aria-pressed={!matched} onClick={() => setMatched(false)}>按热度</button>
          <button aria-pressed={matched} onClick={() => setMatched(true)}>按匹配度</button>
        </div>
      </div>
      <div className="editor">
        <span className="kicker">创意实验室　·　互动作品</span>
        <h2>{media.trial.title}</h2><p>{media.trial.summary}</p>
        <p>{matched ? "同一个点子，在这 78 个示例里，按匹配度排名第一。" : "按热度，它在 78 个示例里排第 63。切到匹配度再看。"}</p>
        <button className="text-link" onClick={() => open("trial")}>进入完整实验<Arrow /></button>
      </div>
    </div>
    <div className="leaf"><span>再看一部短片</span>
      <button className="minor" onClick={() => open("film")}>{media.film.title}　·　51 秒<Arrow diagonal /></button>
    </div>
  </>;
}

function Practice({ open, catalog }: { open: Open; catalog: Entry[] }) {
  const [step, select] = useState(0);
  const related = catalog.find(a => a.slug === "why-a-pharma-person-started-using-ai");
  return <>
    <div className="spread">
      <div className="notepad">
        <div className="case"><span>拜访片段 · 示例</span><p>{visit.quote}</p></div>
        <div className="steps" role="group" aria-label="查看复盘示例">
          {visit.steps.map(([label],i) => <button key={label} aria-pressed={step===i} onClick={() => select(i)}>0{i+1}　{label}</button>)}
        </div>
        <div className="response" aria-live="polite"><h3>{visit.steps[step][1]}</h3><p>{visit.steps[step][2]}</p></div>
      </div>
      <div className="editor">
        <span className="kicker">实践工作室　·　医药商业</span>
        <h2>{visit.title}</h2><p>{visit.prompt}</p>
        <Share card={practice} label="分享这份练习" />
        {catalog.some(a => a.slug === methodSlug) && <Link className="text-link" href={articleUrl(methodSlug)}>阅读复盘方法<Arrow /></Link>}
      </div>
    </div>
    <div className="leaf">
      {related && <Link className="minor" href={articleUrl(related.slug)}>{related.title}<Arrow diagonal /></Link>}
      <button className="minor" onClick={() => open("contact")}>聊聊合作<Arrow diagonal /></button>
    </div>
  </>;
}

export default function Shelf({open, catalog}: {open: Open; catalog: Entry[]}) {
  const [active, select] = useState(0);
  useEffect(() => {
    const follow = () => {
      const hash = location.hash.slice(1);
      const i = hash === "lab" ? 1 : sections.findIndex(([id]) => id === hash);
      if (i >= 0) {
        select(i);
        document.getElementById("works")?.scrollIntoView();
      }
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  function navigate(event: KeyboardEvent, i: number) {
    const next = { ArrowLeft: (i+2)%3, ArrowRight: (i+1)%3, Home: 0, End: 2 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    document.getElementById("tab-"+sections[next][0])?.focus();
  }
  return <section id="works" className="wrap book" aria-label="书房精选">
    <div className="binding">
      <h2>书房精选</h2>
      <div className="tabs" role="tablist" aria-label="选择书房内容">
        {sections.map(([id, mark, label],i) => <button key={id} id={"tab-"+id} role="tab"
          aria-controls={id} aria-selected={active===i} tabIndex={active===i ? 0 : -1}
          onKeyDown={e => navigate(e,i)} onClick={e => {
            select(i);
            if (e.currentTarget.getBoundingClientRect().top > innerHeight*.26)
              document.getElementById("works")?.scrollIntoView();
          }}><span className="mark">{mark}</span><span>{label}</span></button>)}
      </div>
      <button className="text-link" onClick={() => open("all")}>全部作品<Arrow /></button>
    </div>
    <div role="tabpanel" id="read" aria-labelledby="tab-read" hidden={active!==0} tabIndex={0}>
      <Reading catalog={catalog} open={open} />
    </div>
    <div role="tabpanel" id="play" aria-labelledby="tab-play" hidden={active!==1} tabIndex={0}>
      <div id="lab"><Experiment open={open} /></div>
    </div>
    <div role="tabpanel" id="do" aria-labelledby="tab-do" hidden={active!==2} tabIndex={0}>
      <Practice catalog={catalog} open={open} />
    </div>
  </section>;
}
