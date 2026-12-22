// 内置公开文章（纯数据，单一来源）。
// 2026-12-22：6 篇已全部迁入 content/publications.json 快照统一承载，
// 内置文章清空以免撤下（withdraw）时「Withdrawn article resurfaced」。
// articles.ts 与迁移脚本 scripts/migrate-notion.mjs 都从这里 import，勿手工复制正文。
export const builtInArticles = [];
