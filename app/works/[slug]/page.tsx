/* eslint-disable @next/next/no-img-element */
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
  return <main className="work-detail">
    <header><Link href="/">心想世程 · 回到书房</Link><Share card={card}/></header>
    <h1>{card.title}</h1><p>{card.summary}</p>
    {work.id==="trial"?<iframe src={src} sandbox="allow-scripts" title={card.title}/>
      :work.id==="film"?<video controls playsInline src={src} aria-label={card.title}/>
      :<a href={src}><img alt={card.title+"图解，点按看原图"} src={src}/></a>}
  </main>;
}
