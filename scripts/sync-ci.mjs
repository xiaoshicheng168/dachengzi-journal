#!/usr/bin/env node
// CI 全库同步（S2+S3+S4 接线）：
// 1. 读全库（readAllPages）+ 快照 → auditPages 状态机（审核绑定版本）→ next 快照 + 回写计划。
// 2. 有内容变化：提交前构建/导出校验；失败不提交、不覆盖线上快照。
// 3. 输出 JSON：changed/unchanged + 回写计划（sync 阶段回写 + 部署后回写 publishSlugs）。
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { readAllPages } from './notion.mjs'
import { auditPages, applyEvents, digest, build, verify } from './publication.mjs'

const file = 'content/publications.json'
const dir = 'outputs/publication'
const pending = dir + '/pending.json'
const json = data => JSON.stringify(data, null, 2) + '\n'

// 可注入依赖（build/verify/writeback/file/request），便于 mock 测试。
export async function syncAll({env = process.env, request = fetch, buildFn = build,
  verifyFn = verify, writebackFn = null, file: filePath = file} = {}) {
  const current = JSON.parse(readFileSync(filePath, 'utf8'))
  const pages = await readAllPages(env, request)
  const {events, writebacks, rechecks} = auditPages(current, pages)
  const next = applyEvents(current, events)
  const before = digest(current)
  const after = digest(next)
  const publishSlugs = events.filter(e => e.action === 'publish').map(e => e.slug)
  const withdrawSlugs = events.filter(e => e.action === 'withdraw').map(e => e.slug)
  const publishes = events.filter(e => e.action === 'publish').map(e => {
    const last = (e.article.sections && e.article.sections.slice(-1)[0]?.text) || ''
    return {
      slug: e.slug, pageId: e.pageId, title: e.article.title, summary: e.article.summary,
      bodyMarker: last.slice(0, 120)
    }
  })
  const withdraws = events.filter(e => e.action === 'withdraw').map(e => ({slug: e.slug, pageId: e.pageId}))

  const result = {changed: false, before, after, publishes, publishSlugs, withdrawSlugs, withdraws, rechecks, writebacks, writebackErrors: []}

  // sync 阶段回写（held→审核状态待审核+同步状态待同步；withdraw→审核状态待审核）。
  // 回写失败（如只读集成）记录警告，不阻塞只读同步，也不污染快照。
  if (writebackFn) {
    for (const wb of writebacks) {
      try { await writebackFn(wb.pageId, wb.properties) }
      catch (err) { result.writebackErrors.push({slug: wb.slug, error: err.message}) }
    }
  }

  if (before !== after) {
    mkdirSync(dir, {recursive: true, mode: 0o700})
    writeFileSync(pending, json(next), {mode: 0o600})
    try {
      buildFn(next)      // 提交前构建校验；失败抛错，不写快照
      verifyFn(next)     // 导出校验（文章路由/RSS/sitemap/withdrawal）
    } catch (err) {
      rmSync(pending, {force: true})
      result.changed = false
      result.buildFailed = true
      result.error = err.message
      // 构建/校验失败：向本次受影响页面（待发布/待撤下）回写 同步状态=失败 + 阶段原因。
      // 不覆盖线上快照（上面未写 filePath）；回写失败仅记录警告，不阻塞失败即停。
      if (writebackFn) {
        const props = {同步状态: {select: {name: '失败'}},
          同步说明: {rich_text: [{type: 'text', text: {content: 'build/verify: ' + err.message}}]}}
        for (const item of [...publishes, ...withdraws]) {
          try { await writebackFn(item.pageId, props) }
          catch (e) { result.writebackErrors.push({slug: item.slug, error: e.message}) }
        }
      }
      return result
    }
    writeFileSync(filePath, json(next), {mode: 0o644})  // 校验通过才写快照
    rmSync(pending, {force: true})
    result.changed = true
  }
  return result
}

// 直接运行：结果只写显式文件 outputs/publication/sync-result.json（JSON），stdout 只输出一行状态。
// build 日志已转 stderr，不污染结果文件；构建校验失败时以非零退出（失败即停，工作流不提交）。
// 写回开关：只要 NOTION_TOKEN 存在即默认启用 sync 阶段写回（held→待审核/待同步），
// SYNC_WRITEBACK='0' 可显式禁用；避免依赖另一个易漏的开关导致真实 Actions 不写回。
export function shouldWriteback(env = process.env) {
  return !!env.NOTION_TOKEN && env.SYNC_WRITEBACK !== '0'
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const {writePageProperties} = await import('./notion.mjs')
  const canWrite = shouldWriteback(process.env)
  syncAll({writebackFn: canWrite ? (id, props) => writePageProperties(process.env, id, props) : null})
    .then(result => {
      mkdirSync(dir, {recursive: true, mode: 0o700})
      writeFileSync(dir + '/sync-result.json', json(result), {mode: 0o644})
      console.log(result.changed ? 'changed' : 'unchanged')
      if (result.buildFailed) process.exitCode = 1
    })
    .catch(err => {
      mkdirSync(dir, {recursive: true, mode: 0o700})
      writeFileSync(dir + '/sync-result.json', json({changed: false, error: err.message}), {mode: 0o644})
      console.log('failed')
      process.exitCode = 1
    })
}
