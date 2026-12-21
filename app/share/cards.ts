import { siteName } from "../content/site";
import type { Article } from "../content/articles";
import { media, picks, visit } from "../content/study";
import { profile } from "../content/profile";

export type Card = {
  type: "brand" | "article" | "creative" | "practice";
  title: string;
  summary: string;
  category: string;
  path: string;
  cover?: string;
  date?: string;
  breakAfter?: string;
};

// A preview origin must never appear in a share link or in the image itself.
export function publicUrl(card: Card) {
  const url = new URL(card.path, "https://xiaoshicheng.cn/");
  if (url.origin !== "https://xiaoshicheng.cn" || url.username || url.password || url.search || url.hash)
    throw new Error("Invalid public route");
  return url.href;
}

export function articleCard(article: Article): Card {
  const { slug, title, category, summary, date, cover } = article;
  return { type: "article", title, category, summary, date,
    path: `/articles/${encodeURIComponent(slug)}/`,
    breakAfter: picks.find(p => p.slug === slug)?.breakAfter,
    cover: cover || picks.find(p => p.slug === slug)?.art };
}

export const brand: Card = {
  type: "brand", title: siteName, category: "个人书房", path: "/",
  summary: "读一点世界，玩一点创意，做一点改变。", cover: profile.portraits.illustration,
};
export const practice: Card = {
  type: "practice", title: visit.title, category: "医药商业",
  summary: visit.prompt, path: "/practice/visit-review/", cover: "/assets/ink-mountains.svg",
};

export const works = [
  { id: "bull", slug: "bullwhip", category: "商业图解", summary: media.bull.summary, cover: media.bull.art },
  { id: "trial", slug: "ruler", category: "互动实验", summary: media.trial.summary, cover: "/assets/digital-mountains.svg" },
  { id: "film", slug: "tail-weight", category: "创意短片", summary: "一部关于长尾效应的 51 秒短片。", cover: "/assets/ink-mountains.svg" },
] as const;
export function workCard(work: typeof works[number]): Card {
  return { type: "creative", title: media[work.id].title, category: work.category,
    path: `/works/${work.slug}/`, summary: work.summary, cover: work.cover };
}
