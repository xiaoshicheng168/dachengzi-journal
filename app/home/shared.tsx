import type { Article } from "../content/articles";
import { media } from "../content/study";

export type Entry = Pick<Article, "slug" | "title" | "summary" | "category">;
export const articleUrl = (slug: string) => `/articles/${slug}/`;
export const asset = (path: string) => path.startsWith("/")
  ? (process.env.NEXT_PUBLIC_BASE_PATH || "") + path : path;

export const labels = {
  menu: "目录", about: "关于我", contact: "商务合作", all: "全部作品",
  bull: media.bull.title, film: media.film.title, trial: media.trial.title,
  wechat: "微信公众号", channels: "微信视频号",
};
export type View = keyof typeof labels;
export type Open = (view: View) => void;

export function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  const icon = <svg className="arr" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55">
    <path d="M2 12H21M13 4L21 12L13 20" />
  </svg>;
  return diagonal ? <span className="diag">{icon}</span> : icon;
}
