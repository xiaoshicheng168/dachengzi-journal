import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncAll, shouldWriteback } from '../scripts/sync-ci.mjs'
import { verifyOnlineAndWriteback } from '../scripts/post-deploy.mjs'

const uuid = '0123456789abcdef0123456789abcdef'
const env = {NOTION_TOKEN: 'x', NOTION_DATA_SOURCE_ID: uuid, NOTION_PAGE_ID: uuid}

function makeRow(slug, {body = 'v1', review = '已审核', publishState = '已发布', syncState = ''} = {}) {
  return {
    id: 'id-' + slug, archived: false, in_trash: false, parent: {data_source_id: uuid},
    properties: {
      slug: {rich_text: [{type: 'text', plain_text: slug}]},
      唯一标识: {rich_text: [{type: 'text', plain_text: 'site:' + slug}]},
      标题: {title: [{type: 'text', plain_text: 'T ' + slug}]},
      摘要: {rich_text: [{type: 'text', plain_text: 'S ' + slug}]},
      分类: {select: {name: 'AI 观察'}},
      模块: {select: {name: 'ai-brain'}},
      类型: {select: {name: 'thinking'}},
      标签: {multi_select: []},
      日期: {date: {start: '2026-07-01'}},
      封面: {rich_text: []},
      来源: {select: {name: '正式网站'}},
      审核状态: {select: {name: review}},
      网站发布状态: {select: {name: publishState}},
      同步状态: syncState ? {select: {name: syncState}} : null
    },
    _blocks: [{type: 'paragraph', paragraph: {rich_text: [{type: 'text', plain_text: body}]}, archived: false, in_trash: false}]
  }
}

function mockNotion(rows) {
  return async (url) => {
    const u = url.replace('https://api.notion.com/v1/', '')
    if (u.startsWith('data_sources/')) {
      return {ok: true, json: async () => ({results: rows, has_more: false, next_cursor: null, request_status: {type: 'complete'}})}
    }
    if (u.startsWith('blocks/')) {
      const pageId = u.split('/')[1]
      const row = rows.find(r => r.id === pageId || r.id.replaceAll('-', '') === pageId)
      return {ok: true, json: async () => ({results: row?._blocks || [], has_more: false, request_status: {type: 'complete'}})}
    }
    throw Error('unexpected ' + u)
  }
}

const art = (slug, body) => ({
  slug, title: 'T ' + slug, summary: 'S ' + slug, category: 'AI 观察',
  module: 'ai-brain', type: 'thinking', tags: [], date: '2026.07.01', cover: '',
  readingTime: '5 MIN READ', sections: [{kind: 'paragraph', text: body}]
})
const snap = v => JSON.stringify({articles: [art('a', v)], withdrawn: []}, null, 2) + '\n'

function tmpFile() {
  const dir = mkdtempSync(join(tmpdir(), 'sync-ci-'))
  const file = join(dir, 'publications.json')
  return {dir, file}
}

test('构建前失败：不写快照、不提交（文件保持原样）', async () => {
  const {dir, file} = tmpFile()
  writeFileSync(file, snap('v1'))
  const result = await syncAll({
    env, file,
    request: mockNotion([makeRow('a', {body: 'v2 reviewed', syncState: '待同步'})]),
    buildFn: () => { throw Error('build failed') },
    verifyFn: () => {}
  })
  assert.equal(result.buildFailed, true)
  assert.equal(result.changed, false)
  assert.equal(readFileSync(file, 'utf8'), snap('v1'))  // 未覆盖
  rmSync(dir, {recursive: true, force: true})
})

test('构建失败 → 向受影响页面回写 同步状态=失败 + build/verify 阶段（E 缺口修复）', async () => {
  const {dir, file} = tmpFile()
  writeFileSync(file, snap('v1'))
  const calls = []
  const result = await syncAll({
    env, file,
    request: mockNotion([makeRow('a', {body: 'v2 reviewed', syncState: '待同步'})]),
    buildFn: () => { throw Error('build failed') },
    verifyFn: () => {},
    writebackFn: async (id, props) => { calls.push({id, props}) }
  })
  assert.equal(result.buildFailed, true)
  assert.equal(result.changed, false)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].id, 'ida')
  assert.equal(calls[0].props.同步状态.select.name, '失败')
  assert.ok(calls[0].props.同步说明.rich_text[0].text.content.startsWith('build/verify:'))
  assert.equal(readFileSync(file, 'utf8'), snap('v1'))  // 仍不覆盖线上快照
  rmSync(dir, {recursive: true, force: true})
})

test('构建通过：写快照（changed=true）', async () => {
  const {dir, file} = tmpFile()
  writeFileSync(file, snap('v1'))
  const result = await syncAll({
    env, file,
    request: mockNotion([makeRow('a', {body: 'v2 reviewed', syncState: '待同步'})]),
    buildFn: () => {}, verifyFn: () => {}
  })
  assert.equal(result.changed, true)
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).articles[0].sections[0].text, 'v2 reviewed')
  rmSync(dir, {recursive: true, force: true})
})

test('无变化：不产生写回、不构建、不提交', async () => {
  const {dir, file} = tmpFile()
  writeFileSync(file, snap('v1'))
  let built = false, written = false
  const result = await syncAll({
    env, file,
    request: mockNotion([makeRow('a', {body: 'v1', syncState: '已上线'})]),
    buildFn: () => { built = true }, verifyFn: () => {},
    writebackFn: async () => { written = true }
  })
  assert.equal(result.changed, false)
  assert.equal(built, false)
  assert.equal(written, false)
  assert.equal(readFileSync(file, 'utf8'), snap('v1'))
  rmSync(dir, {recursive: true, force: true})
})

test('无变化 + 同步状态空 → changed=false 且输出 rechecks（不构建不提交）', async () => {
  const {dir, file} = tmpFile()
  writeFileSync(file, snap('v1'))
  let built = false
  const result = await syncAll({
    env, file,
    request: mockNotion([makeRow('a', {body: 'v1', syncState: ''})]),
    buildFn: () => { built = true }, verifyFn: () => {},
    writebackFn: async () => {}
  })
  assert.equal(result.changed, false)
  assert.equal(built, false)
  assert.equal(result.rechecks.length, 1)
  assert.equal(result.rechecks[0].slug, 'a')
  assert.equal(result.rechecks[0].pageId, 'ida')
  assert.equal(readFileSync(file, 'utf8'), snap('v1'))  // 快照不变
  rmSync(dir, {recursive: true, force: true})
})

test('未经审核修改：sync 阶段回写待审核+待同步（写入写回函数）', async () => {
  const {dir, file} = tmpFile()
  writeFileSync(file, snap('v1'))
  const calls = []
  const result = await syncAll({
    env, file,
    request: mockNotion([makeRow('a', {body: 'v2 changed', syncState: '已上线'})]),
    buildFn: () => {}, verifyFn: () => {},
    writebackFn: async (id, props) => { calls.push({id, props}) }
  })
  assert.equal(result.changed, false)  // 未经审核修改 → held，快照不更新
  assert.equal(calls.length, 1)
  assert.equal(calls[0].props.审核状态.select.name, '待审核')
  assert.equal(calls[0].props.同步状态.select.name, '待同步')
  assert.ok(calls[0].props.同步说明.rich_text[0].text.content.startsWith('pending:'))
  rmSync(dir, {recursive: true, force: true})
})

// —— 部署后线上实测 + 回写（S4 三段成功口径，注入 maxRetries=0 避免真实等待） ——

const pub = {slug: 'a', pageId: 'id-a', title: 'T a', summary: 'S a', bodyMarker: '正文末段标记XYZ'}
const okHtml = `<html><title>T a</title><body>S a <button class="share-launch">分享</button><p>正文末段标记XYZ</p></body></html>`
const noRetry = {maxRetries: 0, retryWait: () => Promise.resolve()}

test('线上通过：回写 已上线 + 最近同步时间 + 清空同步说明', async () => {
  const writes = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? okHtml
        : (url.includes('feed.xml') ? 'https://x.test/articles/a/' : 'https://x.test/articles/a/')
    }),
    now: () => '2026-12-22T10:00:00Z'
  })
  assert.equal(results[0].ok, true)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].props, {
    同步状态: {select: {name: '已上线'}},
    最近同步时间: {rich_text: [{type: 'text', text: {content: '2026-12-22T10:00:00Z'}}]},
    同步说明: {rich_text: []},
    线上网址: {url: 'https://xiaoshicheng.cn/articles/a/'}
  })
})

test('缺少 share-launch class → 失败（真实页面该 class 必须存在）', async () => {
  const writes = []
  const noShare = `<html><title>T a</title><body>S a <p>正文末段标记XYZ</p></body></html>`
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? noShare
        : (url.includes('feed.xml') ? 'https://x.test/articles/a/' : 'https://x.test/articles/a/')
    })
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.ok(writes[0].props.同步说明.rich_text[0].text.content.includes('share-launch'))
})

test('recheck（无 publishes，内容未变补回写）线上通过 → 写回已上线', async () => {
  const writes = []
  const recheck = {slug: 'a', pageId: 'id-a', title: 'T a', summary: 'S a', bodyMarker: '正文末段标记XYZ'}
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', rechecks: [recheck], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? okHtml
        : (url.includes('feed.xml') ? 'https://x.test/articles/a/' : 'https://x.test/articles/a/')
    }),
    now: () => '2026-12-22T10:00:00Z'
  })
  assert.equal(results[0].ok, true)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].props, {
    同步状态: {select: {name: '已上线'}},
    最近同步时间: {rich_text: [{type: 'text', text: {content: '2026-12-22T10:00:00Z'}}]},
    同步说明: {rich_text: []},
    线上网址: {url: 'https://xiaoshicheng.cn/articles/a/'}
  })
})

test('recheck 失败 → 写回失败', async () => {
  const writes = []
  const recheck = {slug: 'a', pageId: 'id-a', title: 'T a', summary: 'S a', bodyMarker: '正文末段标记XYZ'}
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', rechecks: [recheck], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async () => ({ok: false, text: async () => ''})
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
})

test('正文不同（标题/摘要同但 bodyMarker 缺失）→ 失败，不写已上线', async () => {
  const writes = []
  const stale = `<html><title>T a</title><body>S a <button class="share-launch">分享</button><p>旧正文内容</p></body></html>`
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? stale
        : (url.includes('feed.xml') ? 'https://x.test/articles/a/' : 'https://x.test/articles/a/')
    })
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.ok(writes[0].props.同步说明.rich_text[0].text.content.includes('content mismatch'))
})

test('正文标记含 HTML 转义后仍可匹配（解码后校验）', async () => {
  const writes = []
  const escHtml = `<html><title>T a</title><body>S a <button class="share-launch">分享</button><p>正文&lt;末段&gt;标记XYZ</p></body></html>`
  const p2 = {...pub, bodyMarker: '正文<末段>标记XYZ'}
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [p2], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? escHtml : 'https://x.test/articles/a/'
    })
  })
  assert.equal(results[0].ok, true)
  assert.equal(writes[0].props.同步状态.select.name, '已上线')
})

test('正文标记含数字实体 &#x27; 与 &#39; 也能匹配', async () => {
  const writes = []
  const numHtml = `<html><title>T a</title><body>S a <button class="share-launch">分享</button><p>It&#x27;s 甲&#39;乙 &amp; 丙</p></body></html>`
  const p2 = {...pub, bodyMarker: "It's 甲'乙 & 丙"}
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [p2], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? numHtml : 'https://x.test/articles/a/'
    })
  })
  assert.equal(results[0].ok, true)
  assert.equal(writes[0].props.同步状态.select.name, '已上线')
})

test('部署失败（deploy=failure）→ 跳过线上实测，直接回写失败', async () => {
  const writes = [], fetched = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], deploy: 'failure',
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => { fetched.push(url); return {ok: true, text: async () => okHtml} }
  })
  assert.equal(fetched.length, 0)  // 未做线上实测
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.ok(writes[0].props.同步说明.rich_text[0].text.content.includes('deploy'))
})

test('部署失败 + 仅撤下 → withdraws 也写失败阶段', async () => {
  const writes = []
  const wd = {slug: 'w', pageId: 'id-w'}
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [], withdraws: [wd], deploy: 'timeout',
    writebackFn: async (id, props) => { writes.push({id, props}) }
  })
  assert.equal(results.length, 1)
  assert.equal(results[0].ok, false)
  assert.equal(results[0].withdrawn, true)
  assert.equal(writes[0].id, 'id-w')
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.ok(writes[0].props.同步说明.rich_text[0].text.content.includes('deploy'))
  assert.equal(writes[0].props.线上网址, undefined)   // 部署失败不写线上网址，保留原值
})

test('shouldWriteback：NOTION_TOKEN 存在即默认启用，SYNC_WRITEBACK=0 显式禁用', () => {
  assert.equal(shouldWriteback({NOTION_TOKEN: 'x'}), true)
  assert.equal(shouldWriteback({NOTION_TOKEN: 'x', SYNC_WRITEBACK: '1'}), true)
  assert.equal(shouldWriteback({NOTION_TOKEN: 'x', SYNC_WRITEBACK: '0'}), false)
  assert.equal(shouldWriteback({}), false)
  assert.equal(shouldWriteback({SYNC_WRITEBACK: '1'}), false)   // 无 token 仍只读
})

test('部署失败（HTTP 非 2xx）：回写 失败 + 同步说明，不写已上线', async () => {
  const writes = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async () => ({ok: false, text: async () => ''})
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.ok(writes[0].props.同步说明.rich_text[0].text.content.includes('HTTP'))
})

test('线上校验失败（内容不匹配）：回写 失败，不写已上线', async () => {
  const writes = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? '<html>wrong</html>'
        : 'https://x.test/articles/a/'
    })
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.ok(writes[0].props.同步说明.rich_text[0].text.content.includes('content mismatch'))
})

test('RSS/sitemap 缺失：回写 失败，不写已上线', async () => {
  const writes = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({
      ok: true,
      text: async () => url.includes('/articles/') ? okHtml : 'no-such-url'
    })
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
})

test('发布重试：首次 404，第二次 200 才回写已上线', async () => {
  const writes = [], attempts = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', publishes: [pub], maxRetries: 1, retryWait: () => Promise.resolve(),
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => {
      attempts.push(url)
      if (attempts.filter(u => u.includes('/articles/')).length === 1) return {ok: false, text: async () => ''}
      return {ok: true, text: async () => url.includes('/articles/') ? okHtml : 'https://x.test/articles/a/'}
    }
  })
  assert.equal(results[0].ok, true)
  assert.equal(writes[0].props.同步状态.select.name, '已上线')
})

test('撤下校验：URL 404 + 无残留 → 回写已上线', async () => {
  const writes = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', withdraws: [{slug: 'gone', pageId: 'id-gone'}], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => {
      if (url.includes('/articles/gone/')) return {ok: false, text: async () => ''}  // 404
      return {ok: true, text: async () => 'index no gone'}
    }
  })
  assert.equal(results[0].ok, true)
  assert.equal(results[0].withdrawn, true)
  assert.equal(writes[0].props.同步状态.select.name, '已上线')
  assert.equal(writes[0].props.线上网址.url, null)   // 撤下成功清空线上网址
})

test('撤下残留：URL 仍 live → 回写失败', async () => {
  const writes = []
  const results = await verifyOnlineAndWriteback({
    baseUrl: 'https://x.test', withdraws: [{slug: 'gone', pageId: 'id-gone'}], ...noRetry,
    writebackFn: async (id, props) => { writes.push({id, props}) },
    fetchFn: async (url) => ({ok: true, text: async () => url.includes('/articles/gone/') ? 'still here' : 'index'})
  })
  assert.equal(results[0].ok, false)
  assert.equal(writes[0].props.同步状态.select.name, '失败')
  assert.equal(writes[0].props.线上网址, undefined)   // 撤下失败保留原网址，不写该字段
})
