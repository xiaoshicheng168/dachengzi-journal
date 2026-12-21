import fs from "node:fs";
import path from "node:path";
import { modules, contentTypes, fallbackFor, type ContentTypeKey } from "./modules";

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

/** 内置文章没有 frontmatter，module/type 由 category 兜底补全 */
type BuiltInArticle = Omit<Article, "module" | "type" | "tags"> & Partial<Pick<Article, "module" | "type" | "tags">>;

const builtInArticles: BuiltInArticle[] = [
  {
    slug: "why-a-pharma-person-started-using-ai",
    title: "一个医药人，为什么开始认真用 AI",
    category: "AI 共创",
    date: "2026.07.01",
    readingTime: "4 MIN READ",
    summary: "我开始认真用 AI，不是因为追风口，而是第一次看到它能把一个模糊想法变成可以持续运行的工作方式。",
    blocks: [
      { paragraphs: ["我一个做医药的，真正开始认真用 AI，居然不是因为工作，而是因为每天学一个英语单词。", "那时候，我想搭一个 AI 智能体，让它每天生成一条英语单词内容。我原来以为，AI 就是查资料、写文字。"] },
      { heading: "从一个念头，到一条流程", paragraphs: ["后来才发现，当我把目标、结构和反馈交代清楚，AI 能把一个模糊的念头，变成可以重复使用的流程。", "从那以后，我开始把 AI 用到工作复盘和演讲表达里。"] },
      { heading: "AI 不替我判断", paragraphs: ["它不是替我判断，而是让我看见，自己哪里还没想清楚。这也是我想做“懂 AI 的医药人”的原因：不追工具，只记录 AI 怎么真正进入工作。"], quote: "你也可以从一件每天重复的小事开始。" },
    ],
  },
  {
    slug: "what-i-learned-at-cpu",
    title: "我在药大读的，其实不是纯药学",
    category: "个人故事",
    date: "2026.07.01",
    readingTime: "4 MIN READ",
    summary: "专业不是背住更多名词，而是知道如何建立地图、核对证据和承认未知。",
    blocks: [
      { paragraphs: ["我在中国药科大学读的，其实不是纯药学，而是国际经济与贸易医药方向。", "这个背景有点特别：一边接触医药，一边学经济和市场。刚进行业时，非纯药学背景的人很容易焦虑：是不是我背的专业名词还不够多？"] },
      { heading: "我越来越在意的三件事", paragraphs: ["后来长期在医药行业工作，我越来越在意的，反而是三件事：我有没有看懂这个问题的结构？证据靠不靠谱？还有哪里其实我并不懂？"] },
      { heading: "先看地图，再一路校正", paragraphs: ["现在遇到一个新领域，我会先让 AI 画第一版知识地图，再回到证据、同行讨论和自己的复盘里校正。"], quote: "AI 可以让你更快看到地图，但不能替你确认，地图上的路是不是真的。" },
    ],
  },
  {
    slug: "pharma-review-with-ai",
    title: "医药人最该复盘的，不是今天拜访了谁",
    category: "医药实践",
    date: "2026.07.01",
    readingTime: "4 MIN READ",
    summary: "复盘不是重写一遍行程，而是留下观察、判断和下一次验证。",
    blocks: [
      { paragraphs: ["很多时候，一天结束，我们记下了时间、对象和做过的事。看起来很完整，第二天再看，却还是不知道下一步做什么。", "因为那只是记录，还不是复盘。"] },
      { heading: "复盘时，我只让 AI 追问三件事", paragraphs: ["第一，我今天真正观察到了什么？", "第二，哪些是事实，哪些只是我的解释？", "第三，下一次我要验证哪个判断？"] },
      { heading: "不把猜测当成事实", paragraphs: ["AI 不能替你理解客户，但它可以防止你把猜测当成事实。今天结束后，不用写完整报告。拿一条已脱敏的记录，让 AI 追问这三个问题就够了。"] },
    ],
  },
  {
    slug: "learning-to-become-a-learner",
    title: "我正在学习成为一个学习者",
    category: "表达成长",
    date: "2026.06.30",
    readingTime: "4 MIN READ",
    summary: "真正的成长，可能从停止急着证明自己已经懂了开始。",
    blocks: [
      { paragraphs: ["以前，我很容易进入“我知道”的状态。在会议里、对话里，甚至刚接触一件新事情时，我都想快点理解、快点给答案。", "但最近，我注意到一件有点不舒服的事：有时候，我越想快点给答案，其实越没有真正在听。"] },
      { heading: "给“不知道”留一点空间", paragraphs: ["也许，终身学习不是收集更多知识，而是保持足够长时间的开放，让自己真的能被听到的东西改变。", "所以现在，我在练习一件很简单的事：在解释之前，再问一个问题。在说“我知道”之前，留一点空间。"], quote: "Real growth may begin when I stop rushing to prove that I already know." },
    ],
  },
  {
    slug: "a-day-without-my-phone",
    title: "不带手机出门的一天",
    category: "生活手记",
    date: "2026.06.30",
    readingTime: "4 MIN READ",
    summary: "当我暂时离开手机，我重新看见了附近真实的人、店、价格和生活。",
    blocks: [
      { paragraphs: ["有一天早上，我故意把手机留在家里。只带了十块钱现金，就出门走走。没有手机，没有手表，也没有地图。", "一开始很不方便。不能查消息，不能手机支付，也不能导航。"] },
      { heading: "我开始注意到那些平时忽略的东西", paragraphs: ["墙上的招聘广告、一份旧报纸、一家小早餐店，还有一顿简单饭菜的价格。", "我甚至还迷了一点路，最后只好借别人的手机看看怎么回家。有一点尴尬，但也很好笑。"] },
      { heading: "方便的工具，也会改变我们看世界的宽度", paragraphs: ["这个小实验不是为了批判手机。只是当我暂时移除一个便利工具，才重新注意到真实生活中的许多细节。"], quote: "Sometimes removing one convenient tool helps me notice real life again." },
    ],
  },
];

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
