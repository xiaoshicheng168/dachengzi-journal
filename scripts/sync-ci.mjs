#!/usr/bin/env node
// CI 全库同步：读 Notion 官方 API 全库 → 生成/比对 publications.json 快照。
// 仅在内容有变化时写回快照；不 build、不 push（提交与触发 Pages 由 GitHub Actions 工作流负责）。
// 回写字段（同步状态/最近同步时间）不进入内容指纹，故不会引发重复循环。
import { readFileSync, writeFileSync } from 'node:fs'
import { readAllPages } from './notion.mjs'
import { plan, digest } from './publication.mjs'

const file = 'content/publications.json'
const current = JSON.parse(readFileSync(file, 'utf8'))
const events = await readAllPages(process.env)
const known = new Set([...current.articles.map(a => a.slug), ...current.withdrawn])
let next = current
for (const event of events) {
  if (event.action === 'withdraw' && !known.has(event.slug)) continue
  next = plan(next, event)
}
const before = digest(current)
const after = digest(next)
if (before !== after) {
  writeFileSync(file, JSON.stringify(next, null, 2) + '\n', {mode: 0o644})
  console.log(`changed ${before.slice(0, 12)} -> ${after.slice(0, 12)}`)
} else {
  console.log('unchanged')
}
