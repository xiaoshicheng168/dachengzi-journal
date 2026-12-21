/* eslint-disable @next/next/no-img-element */
import { siteName } from "../../content/site";
import Link from "next/link";
import { notFound } from "next/navigation";
import Share from "../../share/Share";
import { works, workCard } from "../../share/cards";
import { asset } from "../../home/shared";
import { media } from "../../content/study";

type Props = { params: Promise<{slug:string}> };
export function generateStaticParams() {
  return works.map(({slug})=>({slug}));
}
async function lookup({params}:Props) {
  const {slug}=await params;
  const work=works.find(item=>item.slug===slug);
  if(!work)notFound();
  return {work,card:workCard(work),src:asset(media[work.id].src)};
}
export async function generateMetadata(props:Props) {
  const {card}=await lookup(props);
  return {title:card.title,description:card.summary,alternates:{canonical:card.path}};
}
export default async function Work(props:Props) {
  const {work,card,src}=await lookup(props);
  return <div className="study"><main className="work-detail">
    <header><Link href="/">{siteName} · 回到书房</Link><Share card={card}/></header>
    <div className="detail-intro">
      <span className="kicker">创意作品　·　{card.category}</span>
      <h1>{card.title}</h1><p>{card.summary}</p>
    </div>
    {work.id==="trial"?<iframe src={src} sandbox="allow-scripts" title={card.title}/>
      :work.id==="film"?<video controls playsInline src={src} aria-label={card.title}/>
      :<a href={src}><img alt={card.title+"图解，点按看原图"} src={src}/></a>}
    <Link href={work.id==="bull"?"/#read":"/#play"} className="detail-more">继续探索书房精选　↗</Link>
  </main></div>;
}
