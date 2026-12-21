import test from 'node:test'
import assert from 'node:assert/strict'
import { migrate } from '../scripts/migrate-notion.mjs'

const uuid = '0123456789abcdef0123456789abcdef'
const env = {NOTION_TOKEN: 'x', NOTION_DATA_SOURCE_ID: uuid}
const emptyQuery = async () => ({ok: true, json: async () => ({results: [], has_more: false, next_cursor: null, request_status: {type: 'complete'}})})

const slugs = ['why-a-pharma-person-started-using-ai', 'what-i-learned-at-cpu',
  'pharma-review-with-ai', 'learning-to-become-a-learner', 'a-day-without-my-phone']

test('dry-run：输出 5 篇摘要，不创建，module/type/date 正确', async () => {
  const r = await migrate({env, request: emptyQuery, dryRun: true})
  assert.equal(r.dryRun, true)
  assert.deepEqual(r.created.map(a => a.slug), slugs)
  const first = r.created[0]
  assert.equal(first.category, 'AI 共创')
  assert.equal(first.module, 'ai-brain')
  assert.equal(first.type, 'thinking')
  assert.equal(first.date, '2026-07-01')
  // 医药实践 → pharma-orange / method
  const pharma = r.created.find(a => a.slug === 'pharma-review-with-ai')
  assert.equal(pharma.module, 'pharma-orange')
  assert.equal(pharma.type, 'method')
})

test('已存在同 slug → 拒绝覆盖并报错', async () => {
  const request = async (url) => {
    if (url.includes('data_sources/')) {
      return {ok: true, json: async () => ({results: [{properties: {slug: {rich_text: [{plain_text: slugs[0]}]}}}], has_more: false, request_status: {type: 'complete'}})}
    }
    return {ok: true, json: async () => ({request_status: {type: 'complete'}})}
  }
  await assert.rejects(migrate({env, request, dryRun: true}), /Slug already exists/)
})

test('real：创建 5 篇，properties 为待审核/草稿/正式网站/site:<slug>，含正文块', async () => {
  const created = []
  const r = await migrate({
    env, request: emptyQuery, dryRun: false,
    createPage: async (props, children) => { created.push({props, children}) }
  })
  assert.equal(r.created.length, 5)
  assert.equal(created.length, 5)
  const p = created[0].props
  assert.equal(p.审核状态.select.name, '待审核')
  assert.equal(p.网站发布状态.select.name, '草稿')
  assert.equal(p.来源.select.name, '正式网站')
  assert.equal(p.唯一标识.rich_text[0].text.content, 'site:' + slugs[0])
  assert.equal(p.标题.title[0].text.content.length > 0, true)
  assert.ok(created[0].children.length > 0)
})

test('dry-run 不调用 createPage（零写操作）', async () => {
  let called = false
  const r = await migrate({env, request: emptyQuery, dryRun: true,
    createPage: async () => { called = true }})
  assert.equal(called, false)
  assert.equal(r.created.length, 5)
})
