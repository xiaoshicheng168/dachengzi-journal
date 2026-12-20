export const siteUrl = process.env.CANDIDATE_URL || (process.env.PAGES_TARGET === "root"
  ? "https://xiaoshicheng.cn"
  : "https://xiaoshicheng168.github.io/dachengzi-journal");
export const siteName = "心想世程";
export const siteTitle = "心想世程｜读一点世界，玩一点创意，做一点改变";
export const siteDescription =
  "世程（大橙子🍊）的个人网站：医药商业观察、内容创作与 AI 实践。读一点世界，玩一点创意，做一点改变；把复杂的事讲清楚。";
export const authorName = "大橙子🍊";
export const ogImage = {
  url: `${siteUrl}/og.jpg`,
  width: 1200,
  height: 630,
  alt: "心想世程",
};

/** "2026.07.01" -> "2026-07-01"，无法解析时返回 undefined */
export function toISODate(date: string): string | undefined {
  return /^\d{4}\.\d{2}\.\d{2}$/.test(date) ? date.replaceAll(".", "-") : undefined;
}
