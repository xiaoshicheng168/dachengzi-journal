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
const page = (slug, {review = '已审核', publishState = '已发布', syncState = '', syncNote = '', article} = {}) => ({
  slug, pageId: 'p' + slug, review, publishState, syncState, syncNote,
  article, fingerprint: article ? contentFingerprint(article) : undefined
})
const snap = articles => ({articles, withdrawn: []})
const sel = name => ({select: {name}})
const note = text => ({rich_text: [{type: 'text', text: {content: text}}]})

test('A1 直接改内容未改状态 → held + 回写待审核/待同步 + pending 指纹', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2 changed')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {syncState: '已上线', article: v2})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 1)
  assert.deepEqual(writebacks[0].properties, {
    审核状态: sel('待审核'), 同步状态: sel('待同步'),
    同步说明: note('pending:' + contentFingerprint(v2))
  })
})

test('重新审核通过（待同步 + pending 指纹一致）→ 发布', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2 reviewed')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {syncState: '待同步', syncNote: 'pending:' + contentFingerprint(v2), article: v2})])
  assert.deepEqual(events.map(e => e.action), ['publish'])
  assert.equal(writebacks.length, 0)
})

test('重审后又改正文（待同步 + pending 不一致）→ 继续 hold 并更新 pending', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2'), v3 = art('a', 'v3 edited after review')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {syncState: '待同步', syncNote: 'pending:' + contentFingerprint(v2), article: v3})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.deepEqual(writebacks[0].properties, {
    审核状态: sel('待审核'), 同步状态: sel('待同步'),
    同步说明: note('pending:' + contentFingerprint(v3))
  })
})

test('旧数据无 pending（待同步 + 无同步说明）→ 向后兼容发布', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2')
  const {events} = auditPages(snap([v1]),
    [page('a', {syncState: '待同步', article: v2})])
  assert.deepEqual(events.map(e => e.action), ['publish'])
})

test('发布后再改内容（同步状态=已上线 + 内容变化）→ 再次 held', () => {
  const v2 = art('a', 'v2 reviewed'), v3 = art('a', 'v3 edited again')
  const {events, writebacks} = auditPages(snap([v2]),
    [page('a', {syncState: '已上线', article: v3})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.deepEqual(writebacks[0].properties.审核状态, sel('待审核'))
  assert.deepEqual(writebacks[0].properties.同步说明, note('pending:' + contentFingerprint(v3)))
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

test('内容未变 + 同步状态为空 → unchanged + recheck（不改快照、不写回）', () => {
  const v1 = art('a', 'v1')
  const {events, writebacks, rechecks} = auditPages(snap([v1]),
    [page('a', {syncState: '', article: v1})])
  assert.deepEqual(events.map(e => e.action), ['unchanged'])
  assert.equal(writebacks.length, 0)
  assert.equal(rechecks.length, 1)
  assert.deepEqual(rechecks[0], {slug: 'a', pageId: 'pa', title: 'T a', summary: 'S a', bodyMarker: 'v1'})
})

test('内容未变 + 同步状态=失败 → unchanged + recheck', () => {
  const v1 = art('a', 'v1')
  const {rechecks} = auditPages(snap([v1]),
    [page('a', {syncState: '失败', article: v1})])
  assert.equal(rechecks.length, 1)
})

test('内容未变 + 同步状态=已上线 → unchanged，无 recheck', () => {
  const v1 = art('a', 'v1')
  const {rechecks} = auditPages(snap([v1]),
    [page('a', {syncState: '已上线', article: v1})])
  assert.equal(rechecks.length, 0)
})

test('首次发布（slug 不在快照）→ publish', () => {
  const {events} = auditPages(snap([]), [page('new', {article: art('new', 'v1')})])
  assert.deepEqual(events.map(e => e.action), ['publish'])
})

test('回写字段不进内容指纹：改同步状态/说明不改变指纹', () => {
  const a = art('a', 'same body')
  const f1 = contentFingerprint(a)
  const withBackfill = {...a, 审核状态: '已审核', 同步状态: '已上线', 同步说明: 'pending:xxx', 最近同步时间: 'x'}
  assert.equal(contentFingerprint(withBackfill), f1)
})

test('线上网址字段不进内容指纹：附加该字段指纹不变', () => {
  const a = art('a', 'same body')
  const f1 = contentFingerprint(a)
  const withUrl = {...a, 线上网址: 'https://xiaoshicheng.cn/articles/a/'}
  assert.equal(contentFingerprint(withUrl), f1)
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

test('旧快照缺省（无 meta）与显式来源/唯一标识指纹一致（fallback 不变）', () => {
  const a = art('ai-cognitive-delegation', 'body')
  const legacy = contentFingerprint(a)
  const explicit = contentFingerprint(a, {来源: '正式网站', 唯一标识: 'site:ai-cognitive-delegation'})
  assert.equal(legacy, explicit)
})

test('来源改值 → 指纹变化，auditPages 触发 hold', () => {
  const a = art('a', 'v1')
  const legacyFp = contentFingerprint(a)   // 快照缺省=正式网站
  const changedFp = contentFingerprint(a, {来源: '飞书', 唯一标识: 'site:a'})  // Notion 来源改值
  assert.notEqual(legacyFp, changedFp)
  const {events, writebacks} = auditPages(snap([a]), [{
    slug: 'a', pageId: 'pa', review: '已审核', publishState: '已发布', syncState: '已上线', syncNote: '',
    article: a, fingerprint: changedFp
  }])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 1)
})

test('唯一标识缺省 site:<slug> 与显式一致，内容不变仍 unchanged', () => {
  const a = art('a', 'v1')
  assert.equal(contentFingerprint(a), contentFingerprint(a, {唯一标识: 'site:a'}))
})

// —— A1→A2 一次审核即可上线 ——
test('① 改文+手工设待审核 → hold + 写回待同步/pending，不改审核状态', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2 changed')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {review: '待审核', article: v2})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 1)
  assert.deepEqual(writebacks[0].properties, {
    同步状态: sel('待同步'),
    同步说明: note('pending:' + contentFingerprint(v2))
  })
  assert.equal(writebacks[0].properties.审核状态, undefined)  // 不改审核状态
})

test('② 随后设已审核+已发布 → 同一 sync 周期直接 publish', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2 changed')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {review: '已审核', syncState: '待同步', syncNote: 'pending:' + contentFingerprint(v2), article: v2})])
  assert.deepEqual(events.map(e => e.action), ['publish'])
  assert.equal(writebacks.length, 0)
})

test('③ 待审核期间再次改文 → pending 更新且不发布', () => {
  const v1 = art('a', 'v1'), v2 = art('a', 'v2'), v3 = art('a', 'v3 edited again')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {review: '待审核', syncState: '待同步', syncNote: 'pending:' + contentFingerprint(v2), article: v3})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 1)
  assert.deepEqual(writebacks[0].properties, {
    同步状态: sel('待同步'),
    同步说明: note('pending:' + contentFingerprint(v3))
  })
})

test('④ 已发布待审核但指纹未变 → 只 hold，不写回', () => {
  const v1 = art('a', 'v1')
  const {events, writebacks} = auditPages(snap([v1]),
    [page('a', {review: '待审核', article: v1})])
  assert.deepEqual(events.map(e => e.action), ['hold'])
  assert.equal(writebacks.length, 0)
})
