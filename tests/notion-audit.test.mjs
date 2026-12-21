import test from 'node:test'
import assert from 'node:assert/strict'
import { auditPages, applyEvents } from '../scripts/publication.mjs'
import { contentFingerprint } from '../scripts/notion.mjs'

const art = (slug, body) => ({
  slug, title: 'T ' + slug, summary: 'S ' + slug, category: 'AI 观察',
  module: 'ai-brain', type: 'thinking', tags: [], date: '2026.07.01', cover: '',
  readingTime: '5 MIN READ',
  sections: [{kind: 'paragraph', text: body}]
})
const page = (slug, {review = '已审核', publishState = '已发布', syncState = '', article} = {}) => ({
  slug, pageId: 'p' + slug, review, publishState, syncState,
  article, fingerprint: article ? contentFingerprint(article) : undefined
})
const snap = articles => ({articles, withdrawn: []})
const sel = name => ({select: {name}})

test('A1 直接改内容未改状态 → held + 回写待审核/待同步', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2 changed')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {syncState: '已上线', article: v2})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 1)
  assert.deepEqual(writebacks[0].properties, {
    审核状态: sel('待审核'), 同步状态: sel('待同步')
  })
})

test('重新审核通过（同步状态=待同步 + 内容变化）→ 发布，不回写待审核', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2 reviewed')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {syncState: '待同步', article: v2})])
  assert.deepEqual(events.map(e => e.action), ['publish'])
  assert.equal(writebacks.length, 0)
})

test('发布后再改内容（同步状态=已上线 + 内容变化）→ 再次 held', () => {
  const v2 = art('a', 'v2 reviewed'), v3 = art('a', 'v3 edited again')
  const {events, writebacks} = auditPages(snap([v2]),
    [page('a', {syncState: '已上线', article: v3})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.deepEqual(writebacks[0].properties, {
    审核状态: sel('待审核'), 同步状态: sel('待同步')
  })
})

test('已撤下 → withdraw + 回写审核状态待审核（恢复需重审）', () => {
  const {events, writebacks} = auditPages(snap([art('a', 'v1')]),
    [page('a', {publishState: '已撤下'})])
  assert.deepEqual(events.map(e => e.action), ['withdraw'])
  assert.deepEqual(writebacks[0].properties, {审核状态: sel('待审核')})
})

test('恢复中（已发布 + 待审核）→ hold，不发布', () => {
  const {events, writebacks} = auditPages(snap([art('a', 'v1')]),
    [page('a', {review: '待审核', publishState: '已发布', article: art('a', 'v1')})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 0)
})

test('内容未变 → unchanged，不产生写回', () => {
  const v1 = art('a', 'v1')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {syncState: '已上线', article: v1})])
  assert.deepEqual(events.map(e => e.action), ['unchanged'])
  assert.equal(writebacks.length, 0)
})

test('首次发布（slug 不在快照）→ publish', () => {
  const {events} = auditPages(snap([]), [page('new', {article: art('new', 'v1')})])
  assert.deepEqual(events.map(e => e.action), ['publish'])
})

test('回写字段不进内容指纹：改同步状态不改变指纹', () => {
  const a = art('a', 'same body')
  const f1 = contentFingerprint(a)
  // 回写字段（审核状态/同步状态/时间）不属于 article 内容字段，指纹只覆盖内容字段
  const withBackfill = {...a, 审核状态: '已审核', 同步状态: '已上线', 最近同步时间: 'x'}
  assert.equal(contentFingerprint(withBackfill), f1)
})

test('applyEvents 跳过 unchanged 且 withdraw 只对已知 slug 生效', () => {
  const cur = snap([art('a', 'v1')])
  const next = applyEvents(cur, [
    {action: 'unchanged', slug: 'a'},
    {action: 'withdraw', slug: 'unknown'},
    {action: 'publish', slug: 'b', article: art('b', 'v2 distinct')}
  ])
  assert.deepEqual(next.articles.map(a => a.slug), ['a', 'b'])
  assert.deepEqual(next.withdrawn, [])
})
