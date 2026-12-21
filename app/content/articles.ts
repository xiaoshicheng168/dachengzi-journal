import fs from "node:fs";
import path from "node:path";
import { modules, contentTypes, fallbackFor, type ContentTypeKey } from "./modules";
import { builtInArticles as builtInRaw } from "./builtin-articles.mjs";

export type ArticleImage = { src: string; alt: string };

export type ArticleBlock = {
  heading?: string;
  /** 已转义并含行内标签（strong/em/code/a）的 HTML 片段 */
  paragraphs: string[];
  quote?: string;
  list?: string[];
  image?: ArticleImage;
};

export type Article = {
  slug: string;
  title: string;
  category: string;
  /** 一级模块，对应 modules.ts 的 key */
  module: string;
  /** 内容类型：design / thinking / method / review */
  type: ContentTypeKey;
  /** 封面图（设计作品必填），站内路径以 / 开头 */
  cover?: string;
  tags: string[];
  date: string;
  readingTime: string;
  summary: string;
  blocks: ArticleBlock[];
};

/** 转义 HTML 特殊字符（在加行内标签之前执行） */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** 行内 Markdown：**粗体**、*斜体*、`代码`、[链接](https://…) */
export function formatInline(text: string): string {
  let s = escapeHtml(text);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer">$1</a>',
  );
  return s;
}

/** 站内图片（以 / 开头）在部署到子路径时需要加 basePath 前缀 */
export function resolveImageSrc(src: string): string {
  if (!src.startsWith("/")) return src;
  return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${src}`;
}

/** 内置文章没有 frontmatter，module/type 由 category 兜底补全（供迁移脚本复用，勿手工复制正文） */
type BuiltInArticle = Omit<Article, "module" | "type" | "tags"> & Partial<Pick<Article, "module" | "type" | "tags">>;

const builtInArticles = builtInRaw as BuiltInArticle[];

/** 内置文章的纯文本段落统一过一遍行内格式化，并补全 module/type（内置文章没有 frontmatter） */
function normalizeArticle(article: BuiltInArticle): Article {
  const fallback = fallbackFor(article.category);
  return {
    ...article,
    module: article.module || fallback.module,
    type: article.type || fallback.type,
    tags: article.tags ?? [],
    blocks: article.blocks.map((block) => ({
      ...block,
      paragraphs: block.paragraphs.map(formatInline),
      quote: block.quote ? formatInline(block.quote) : undefined,
      list: block.list?.map(formatInline),
    })),
  };
}

function parseFrontmatter(source: string) {
  if (!source.startsWith("---")) return { data: {} as Record<string, string>, body: source };
  const end = source.indexOf("\n---", 3);
  if (end === -1) return { data: {} as Record<string, string>, body: source };
  const data: Record<string, string> = {};
  for (const line of source.slice(3, end).split("\n")) {
    const separator = line.indexOf(":");
    if (separator > 0) {
      data[line.slice(0, separator).trim()] = line
        .slice(separator + 1)
        .trim()
        .replace(/^['\"]|['\"]$/g, "");
    }
  }
  return { data, body: source.slice(end + 4).trim() };
}

function markdownToBlocks(markdown: string): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  let current: ArticleBlock = { paragraphs: [] };
  let paragraph: string[] = [];
  let list: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) current.paragraphs.push(formatInline(paragraph.join(" ")));
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) current.list = [...(current.list ?? []), ...list];
    list = [];
  };
  const flushBlock = () => {
    flushParagraph();
    flushList();
    if (current.heading || current.paragraphs.length || current.quote || current.list?.length || current.image) blocks.push(current);
    current = { paragraphs: [] };
  };
  for (const rawLine of markdown.split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith("# ")) continue;
    if (line.startsWith("## ")) {
      flushBlock();
      current.heading = line.slice(3).trim();
      continue;
    }
    const imageMatch = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imageMatch) {
      flushParagraph();
      flushList();
      current.image = { alt: imageMatch[1], src: imageMatch[2] };
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      flushParagraph();
      list.push(formatInline(line.replace(/^[-*]\s+/, "")));
      continue;
    }
    if (line.startsWith("> ")) {
      flushParagraph();
      flushList();
      current.quote = formatInline(line.slice(2).trim());
      continue;
    }
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    paragraph.push(line);
  }
  flushBlock();
  return blocks;
}

/** 解析 frontmatter 里的 tags：[a, b] / a, b / ["a","b"] 都能吃 */
function parseTags(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((item) => item.trim().replace(/^['"]|['"]$/g, ""))
    .filter(Boolean);
}

const contentTypesKeys: ContentTypeKey[] = ["design", "thinking", "method", "review"];

function loadMarkdownArticles(): Article[] {
  const directory = path.join(process.cwd(), "content", "articles");
  if (!fs.existsSync(directory)) return [];
  return fs
    .readdirSync(directory)
    .filter((name) => name.endsWith(".md") && !name.startsWith("_"))
    .map((name) => {
      const source = fs.readFileSync(path.join(directory, name), "utf8");
      const { data, body } = parseFrontmatter(source);
      const category = data.category || "思考手记";
      const fallback = fallbackFor(category);
      const type = (data.type as ContentTypeKey) || fallback.type;
      return {
        slug: data.slug || name.replace(/\.md$/, ""),
        title: data.title || name.replace(/\.md$/, ""),
        category,
        module: data.module || fallback.module,
        type: contentTypesKeys.includes(type) ? type : fallback.type,
        cover: data.cover || undefined,
        tags: parseTags(data.tags),
        date: data.date || "",
        readingTime: data.readingTime || "5 MIN READ",
        summary:
          data.summary ||
          body.split("\n").find((line) => line.trim() && !line.startsWith("#"))?.trim() ||
          "",
        blocks: markdownToBlocks(body),
      };
    });
}

const merged = new Map(builtInArticles.map((article) => [article.slug, normalizeArticle(article)]));
type Candidate = Omit<Article, "blocks"> & { sections: { kind: string; text: string }[] };
const file = process.env.PUBLICATION_STAGE === "1" ? "outputs/publication/pending.json" : "content/publications.json";
const release: { articles: Candidate[]; withdrawn: string[] } = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), file), "utf8")
);
const withdrawn = new Set(release.withdrawn);
const managed = new Set(release.articles.map(a => a.slug));
if (managed.size !== release.articles.length || withdrawn.size !== release.withdrawn.length ||
    release.articles.some(a => withdrawn.has(a.slug))) throw Error("Conflicting publication records");
for (const article of loadMarkdownArticles()) {
  if (merged.has(article.slug) || managed.has(article.slug) || withdrawn.has(article.slug))
    throw Error("Duplicate Markdown route");
  merged.set(article.slug, article);
}
const candidates: Candidate[] = process.env.CANDIDATE_URL
  ? JSON.parse(process.env.CANDIDATE_ARTICLES || "[]") : [];
// Retain the isolated P2.2 single-page preview without resurrecting a withdrawal.
const preview = process.env.P22_SOURCE === "notion" && candidates.length === 1 &&
  candidates[0].slug === "ai-cognitive-delegation" && managed.has(candidates[0].slug);
const entries = release.articles.filter(a => !preview || a.slug !== candidates[0].slug);
for (const { sections, ...item } of [...entries, ...candidates]) {
  // 公开快照（publications.json）优先覆盖内置文章：6 篇迁入后全由快照承载，迁移前内置文章仍生效。
  if (withdrawn.has(item.slug)) throw Error("Duplicate or withdrawn route");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.slug) || !item.title.trim() || !item.summary.trim() ||
      !sections.length || sections.some(s => !s.text.trim() || !["paragraph","quote","bulleted_list_item","heading_2"].includes(s.kind)) ||
      (item.cover && !/^\/(assets|images)\/[\w-]+\.(jpg|png|webp)$/.test(item.cover))) throw Error("Invalid public article");
  if (!modules.some(m => m.key === item.module) || !contentTypes.some(t => t.key === item.type))
    throw Error("Invalid candidate classification");
  if ((item.type === "design" && !item.cover) || (item.cover && !fs.existsSync(path.join(process.cwd(), "public", item.cover))))
    throw Error("Missing candidate cover");
  const blocks: ArticleBlock[] = sections.map(({kind, text}) => {
    const safe = escapeHtml(text);
    if (kind === "heading_2") return { heading: text, paragraphs: [] };
    if (kind === "quote") return { quote: safe, paragraphs: [] };
    if (kind === "bulleted_list_item") return { list: [safe], paragraphs: [] };
    return { paragraphs: [safe] };
  });
  if (item.cover) blocks.unshift({ image: { src: item.cover, alt: item.title }, paragraphs: [] });
  merged.set(item.slug, { ...item, blocks });
}
// All public surfaces share this catalog, including Markdown overrides.
const titles = new Set<string>(), bodies = new Set<string>();
const compact = (value: string) => value.normalize("NFKC").replace(/\s/g, "").toLowerCase();
for (const article of merged.values()) {
  if (withdrawn.has(article.slug)) throw Error("Withdrawn article resurfaced");
  const title = compact(article.title);
  const body = compact(article.blocks.flatMap(b => [b.heading, ...b.paragraphs, b.quote, ...(b.list || [])]).join(""));
  if (titles.has(title) || (body && bodies.has(body))) throw Error("Duplicate article title or body");
  titles.add(title);
  bodies.add(body);
  if (!modules.some(m => m.key === article.module) ||
      /stock-trading|股票交易|私人量化|量化策略|交易复盘/i.test(JSON.stringify(article))) {
    throw Error("Article outside the public catalog");
  }
}
export const articles = Array.from(merged.values()).sort((a, b) => b.date.localeCompare(a.date));

export function getArticle(slug: string) {
  return articles.find((article) => article.slug === slug);
}

export function getArticlesByModule(moduleKey: string): Article[] {
  return articles.filter((article) => article.module === moduleKey);
}

export function getArticlesByType(type: string): Article[] {
  return articles.filter((article) => article.type === type);
}

/** 模块库存：总数 + 各类型数量，用于模块页与首页卡片 */
export function moduleStats(moduleKey: string) {
  const list = getArticlesByModule(moduleKey);
  const byType: Record<string, number> = {};
  for (const article of list) byType[article.type] = (byType[article.type] ?? 0) + 1;
  return { total: list.length, byType, latest: list[0]?.date ?? "" };
}
