"use client";

import { profile, icons, socials } from "../content/profile";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type HomeArticleRef = {
  slug: string;
  title: string;
  summary: string;
  label: string;
  date: string;
};

export type HomeModuleRef = {
  key: string;
  name: string;
  en: string;
  copy: string;
};

export type HomePageProps = {
  storySlug: string;
  featured: HomeArticleRef;
  modules: HomeModuleRef[];
  email: string;
  wechat: string;
};

type DialogKey = "film" | "bull" | "trial" | "contact" | "qr" | null;

// 长尾动画的竖条（对应原版 tail 23 根柱子）
const TAIL_BARS = Array.from({ length: 23 }, (_, i) => {
  const x = 15 + i * 3.6;
  const y = 75 - 66 * Math.exp(-i / 5.3);
  return { x: x.toFixed(1), y: y.toFixed(1) };
});

// 牛鞭效应曲线（对应原版 whip 23 条渐隐曲线）
const WHIP_LINES = Array.from({ length: 23 }, (_, i) => ({
  d: `M4 ${(42 + i / 3).toFixed(1)}C27 40 29 ${(63 - i).toFixed(1)} 49 ${(39 + i / 3).toFixed(1)}S73 ${(119 - i * 3).toFixed(1)} 99 ${(7 + i * 2.7).toFixed(1)}`,
  opacity: (1 - i / 28).toFixed(2),
}));

export default function HomePage({
  storySlug,
  featured,
  modules,
  email,
  wechat,
}: HomePageProps) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const asset = (p: string) => `${base}${p}`;

  const [menuOpen, setMenuOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState<DialogKey>(null);
  const [code, setCode] = useState<{label:string; qr:string}>();
  const [zoom, setZoom] = useState(false);
  const viewer = useRef<HTMLDialogElement>(null);

  const open = (key: Exclude<DialogKey, null>) => setDialogKey(key);
  const close = () => {
    viewer.current?.close();
    setDialogKey(null);
  };

  useEffect(() => {
    const d = viewer.current;
    if (!d || !dialogKey) return;
    d.classList.toggle("wide", dialogKey === "trial");
    if (!d.open) d.showModal();
  }, [dialogKey]);

  useEffect(() => {
    if (dialogKey) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [dialogKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="d-home" id="home">
      <div className="wrap">
        <header>
          <a className="logo" href="#home" aria-label="心想世程首页">
            <span aria-hidden="true" className="seal">
              <i>世</i>
              <i>心</i>
              <i>程</i>
              <i>想</i>
            </span>
            心想世程
            <small>个人数字世界</small>
          </a>
          <nav id="nav" className={menuOpen ? "open" : ""}>
            <a className="active" href="#home">首页</a>
            <a href="#works">最新作品</a>
            <a href="#fields">专业领域</a>
            <a href="#lab">AI 实验室</a>
          </nav>
          <button className="join" onClick={() => open("contact")}>
            商务合作 <span className="arrow">↗</span>
          </button>
          <button
            className="burger"
            aria-controls="nav"
            aria-expanded={menuOpen}
            aria-label="菜单"
            onClick={() => setMenuOpen((v) => !v)}
          />
        </header>

        <main>
          <div className="spread">
            <section className="bio">
              <div className="line">大家好，我是</div>
              <div className="person">
                <h1>世程</h1>
                <span className="mark">大橙子</span>
              </div>
              <h2 className="slogan" aria-label="读一点世界，玩一点创意，做一点改变">
                <span><i>读</i>一点世界，</span>
                <span><i>玩</i>一点创意，</span>
                <span><i>做</i>一点改变。</span>
              </h2>
              <p>
                {profile.intro[0]}
                <br />
                {profile.intro[1]}
              </p>
              <Link className="link" href={`/articles/${storySlug}`}>
                我的故事 <span className="arrow">↗</span>
              </Link>
              <img className="wash" src={asset("/assets/ink-mountains.svg")} alt="" aria-hidden="true" />
            </section>

            <figure>
              <img
                className="portrait"
                src={asset(profile.portraits[profile.portrait])} data-style={profile.portrait} fetchPriority="high"
                alt="肖世程在图书馆书架前微笑，竖起大拇指"
              />
              <figcaption>在台上练表达，在台下练倾听。</figcaption>
            </figure>

            <section className="index" id="works">
              <div className="bar">
                <h2>最新作品</h2>
                <span>2026 / 12</span>
              </div>

              <button className="row" onClick={() => open("film")}>
                <svg viewBox="0 0 104 88" aria-hidden="true">
                  <rect width="104" height="88" fill="#102c2b" />
                  <path d="M15 9Q21 75 96 75" stroke="#f7c784" fill="none" />
                  <circle cx="74" cy="26" r="13" fill="#fffae9" />
                  <path d="M71 20L80 26L71 32Z" fill="#14302c" />
                  {TAIL_BARS.map((bar, i) => (
                    <path key={i} stroke="#70b6a1" strokeWidth="2.1" d={`M${bar.x} ${bar.y}V77`} />
                  ))}
                </svg>
                <span>
                  <small>动画短片　·　12 月 20 日</small>
                  <b>尾巴的重量</b>
                  <em>一条长尾，藏着多少小众需求？</em>
                </span>
              </button>

              <button className="row" onClick={() => open("bull")}>
                <svg viewBox="0 0 104 88" aria-hidden="true">
                  <rect width="104" height="88" fill="#ede2c9" />
                  {WHIP_LINES.map((line, i) => (
                    <path
                      key={i}
                      stroke="#b13e22"
                      opacity={line.opacity}
                      strokeWidth=".9"
                      fill="none"
                      d={line.d}
                    />
                  ))}
                  <path d="M4 45H101" stroke="#6d6757" strokeDasharray="3 3" />
                </svg>
                <span>
                  <small>商业图解　·　12 月 12 日</small>
                  <b>牛鞭效应</b>
                  <em>顾客多买两包纸尿裤，工厂为什么要多开一条产线？</em>
                </span>
              </button>

              <Link className="row" href={`/articles/${featured.slug}`}>
                <svg viewBox="0 0 104 88" aria-hidden="true">
                  <rect width="104" height="88" fill="#cdd7ca" />
                  <g transform="rotate(-40 52 44)">
                    <circle cx="52" cy="44" r="37" fill="none" stroke="#fff9e3" />
                    <path d="M52 27H30a17 17 0 000 34H52Z" fill="#294c3e" />
                    <path d="M52 27H74a17 17 0 010 34H52Z" fill="#fff9e3" />
                    <path d="M19 42Q19 32 32 32H46" stroke="#a5b6a5" strokeWidth="2" fill="none" />
                  </g>
                </svg>
                <span>
                  <small>{featured.label}　·　{featured.date}</small>
                  <b>{featured.title}</b>
                  <em>{featured.summary}</em>
                </span>
              </Link>

              <Link className="row index-all" href="/articles">
                查看全部作品 <span className="arrow">→</span>
              </Link>
            </section>
          </div>

          <section className="domains" id="fields">
            <h2>专业领域</h2>
            {modules.map((item) => (
              <Link key={item.key} href={`/modules/${item.key}`}>
                {item.name}
                <span>↗</span>
                <small>{item.copy}</small>
              </Link>
            ))}
          </section>

          <section className="lab" id="lab">
            <div className="line">AI 创新实验室　 /　 互动作品</div>
            <h2>换一把尺子</h2>
            <p>
              给老城做一张声音地图，算是个好点子吗？
              <br />
              试着给 78 个示例重新排序，看看热度和匹配度各自告诉你什么。
            </p>
            <button className="link" onClick={() => open("trial")}>
              亲手试一试 <span className="arrow">→</span>
            </button>
            <img
              className="terrain"
              src={asset("/assets/digital-mountains.svg")}
              alt=""
              aria-hidden="true"
            />
          </section>

          <section className="socials" aria-label="联系与关注">
            {socials.filter(item => item.enabled).map(item => {
              const label = <>
                <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icons[item.icon]} /></svg>
                {item.label}
              </>;
              return "qr" in item
                ? <button className="s" key={item.icon} aria-haspopup="dialog" onClick={() => {
                    setCode(item); setZoom(false); open("qr");
                  }}>{label}</button>
                : <a className="s" key={item.icon} href={item.href} target={item.icon === "mail" ? undefined : "_blank"} rel="noopener noreferrer">{label}</a>;
            })}
          </section>
        </main>

        <footer>
          <span>心想世程　·　肖世程的个人数字世界</span>
          <button className="link" onClick={() => open("contact")}>
            聊聊合作 <span className="arrow">↗</span>
          </button>
        </footer>
      </div>

      <dialog
        ref={viewer}
        aria-label={dialogKey === "qr" ? code?.label : "作品阅读与预览"}
        className={dialogKey === "qr" ? "qr-panel" : undefined}
        onClose={() => setDialogKey(null)}
      >
        <div className="bar">
          心想世程
          <button onClick={close}>关闭　×</button>
        </div>
        <div>
          {dialogKey === "qr" && code && (
            <div className="qr-body">
              <h2>{code.label}</h2>
              <p>用微信扫一扫，或长按图片识别</p>
              <div className="qr-actions">
                <button aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "还原" : "放大"}</button>
                <a href={asset(code.qr)} download={code.label + ".jpg"}>保存图片</a>
              </div>
              <img className={zoom ? "large" : ""} src={asset(code.qr)} alt={code.label + "二维码"} />
            </div>
          )}
          {dialogKey === "film" && (
            <div>
              <video controls playsInline preload="metadata" src={asset("/assets/tail-weight.mp4")} />
              <p className="note">《尾巴的重量》　约 51 秒 · 无声动画</p>
            </div>
          )}
          {dialogKey === "bull" && (
            <img
              src={asset("/assets/bullwhip.png")}
              alt="牛鞭效应信息图，说明订单波动沿供应链逐级放大的原因和对策"
            />
          )}
          {dialogKey === "trial" && (
            <iframe
              sandbox="allow-scripts"
              title="换一把尺子互动网页"
              src={asset("/assets/ruler.html")}
            />
          )}
          {dialogKey === "contact" && (
            <article>
              <small>商务合作</small>
              <h2>你想一起解决什么问题？</h2>
              <p>
                如果你正在梳理医药渠道、策划一场主题分享，或想把一个难讲的概念做成互动作品，可以从一个具体场景聊起。
              </p>
              <blockquote>想让谁看懂？现在卡在哪里？希望对方看完能做什么？</blockquote>
              <div className="contact-info">
                <a href={`mailto:${email}`}>{email} <span className="arrow">↗</span></a>
                <p>微信公众号：{wechat}</p>
              </div>
            </article>
          )}
        </div>
      </dialog>
    </div>
  );
}
