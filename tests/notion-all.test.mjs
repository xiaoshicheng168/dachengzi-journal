import test from 'node:test'
import assert from 'node:assert/strict'
import { readAllPages } from '../scripts/notion.mjs'
import { plan, digest } from '../scripts/publication.mjs'

const rich = text => ({rich_text:[{type:'text',plain_text:text}]})
const title = text => ({title:[{type:'text',plain_text:text}]})
const select = name => ({select:{name}})
const multi = names => ({multi_select:names.map(name=>({name}))})
const date = start => ({date:{start}})

const SRC = 'b'.repeat(32)
const env = {NOTION_PAGE_ID:'a'.repeat(32), NOTION_DATA_SOURCE_ID:SRC, NOTION_TOKEN:'fake-local-only'}

function page(id, slug, state = '已发布', review = '已审核') {
  return {
    id, parent:{data_source_id:SRC},
    properties:{
      slug:rich(slug), 唯一标识:rich('site:'+slug),
      网站发布状态:select(state), 审核状态:select(review),
      日期:date('2026-07-01'), 标题:title('标题 '+slug), 摘要:rich('摘要 '+slug),
      来源:select('测试'), 模块:select('ai-brain'), 类型:select('thinking'), 分类:select('AI 观察'),
      标签:multi(['AI']), 封面:rich('')
    }
  }
}
const body = slug => [{type:'paragraph',paragraph:rich('正文 '+slug)}]

// mock fetch：分页 data_sources query + 逐页 blocks
function mockFetch(rowsByCursor) {
  return async (url, req) => {
    if (req?.method === 'POST') {
      const b = JSON.parse(req.body || '{}')
      const cursor = b.start_cursor || ''
      const entry = rowsByCursor[cursor]
      if (!entry) return Response.json({results:[], has_more:false})
      return Response.json({results:entry.rows, has_more:!!entry.next, next_cursor:entry.next || undefined})
    }
    // GET blocks/{page}/children
    const m = url.match(/blocks\/([a-f0-9]+)\/children/)
    if (!m) return Response.json({results:[]})
    const slug = m[1] === 'c'.repeat(32) ? 'post-one' : 'post-two'
    return Response.json({results:body(slug)})
  }
}

test('readAllPages：分页遍历 has_more/next_cursor，返回原始页面状态 + 内容指纹', async () => {
  const rowsByCursor = {
    '': {rows:[page('c'.repeat(32),'post-one')], next:'cur1'},
    'cur1': {rows:[page('d'.repeat(32),'post-two')], next:null},
  }
  const pages = await readAllPages(env, mockFetch(rowsByCursor))
  assert.equal(pages.length, 2)
  assert.deepEqual(pages.map(e => e.slug), ['post-one','post-two'])
  assert.equal(pages[0].article.sections[0].text, '正文 post-one')
  assert.equal(pages[0].publishState, '已发布')
  assert.equal(pages[0].review, '已审核')
  assert.ok(/^[0-9a-f]{64}$/.test(pages[0].fingerprint))
})

test('readAllPages：草稿/待审核与已撤下 不读正文（article 为空）', async () => {
  const rowsByCursor = { '': {rows:[
    page('c'.repeat(32),'post-one'),                       // 已发布+已审核 → 有正文
    page('d'.repeat(32),'post-two','草稿','待审核'),        // 草稿 → 无正文
    page('e'.repeat(32),'post-three','已撤下','已审核'),    // 已撤下 → 无正文
  ], next:null} }
  const pages = await readAllPages(env, mockFetch(rowsByCursor))
  assert.equal(pages[0].slug, 'post-one')
  assert.ok(pages[0].article)
  assert.equal(pages[1].slug, 'post-two')
  assert.equal(pages[1].article, undefined)
  assert.equal(pages[1].publishState, '草稿')
  assert.equal(pages[2].slug, 'post-three')
  assert.equal(pages[2].publishState, '已撤下')
})

test('readAllPages：空结果报错（不把空当撤下）', async () => {
  await assert.rejects(readAllPages(env, mockFetch({'':{rows:[],next:null}})), /Empty data source/)
})

test('readAllPages：无合法 slug 的非文章页面跳过', async () => {
  const stray = page('e'.repeat(32), '')
  stray.properties.slug = rich('')
  stray.properties.唯一标识 = rich('')
  const rowsByCursor = { '': {rows:[stray, page('c'.repeat(32),'post-one')], next:null} }
  const pages = await readAllPages(env, mockFetch(rowsByCursor))
  assert.equal(pages.length, 1)
  assert.equal(pages[0].slug, 'post-one')
})

test('readAllPages：唯一标识非 site:slug 报错（泛化校验）', async () => {
  const bad = page('c'.repeat(32),'post-one')
  bad.properties.唯一标识 = rich('site:other')
  const rowsByCursor = { '': {rows:[bad], next:null} }
  await assert.rejects(readAllPages(env, mockFetch(rowsByCursor)), /Unexpected source identifier/)
})

test('sync --all 语义：plan 循环 publish/withdraw/hold，空不撤下', async () => {
  const events = [
    {action:'publish', slug:'a', article:{slug:'a', title:'A', summary:'sa', category:'AI 观察', module:'ai-brain', type:'thinking', tags:['AI'], date:'2026.07.01', cover:'', readingTime:'5 MIN READ', sections:[{kind:'paragraph',text:'正文a'}]}},
    {action:'publish', slug:'b', article:{slug:'b', title:'B', summary:'sb', category:'AI 观察', module:'ai-brain', type:'thinking', tags:['AI'], date:'2026.07.01', cover:'', readingTime:'5 MIN READ', sections:[{kind:'paragraph',text:'正文b'}]}},
    {action:'withdraw', slug:'c'},
    {action:'hold', slug:'d'},
  ]
  let next = {articles:[
    {slug:'c', title:'C', summary:'sc', category:'AI 观察', module:'ai-brain', type:'thinking', tags:[], date:'2026.06.01', cover:'', readingTime:'5 MIN READ', sections:[{kind:'paragraph',text:'正文c'}]},
    {slug:'d', title:'D', summary:'sd', category:'AI 观察', module:'ai-brain', type:'thinking', tags:[], date:'2026.06.01', cover:'', readingTime:'5 MIN READ', sections:[{kind:'paragraph',text:'正文d'}]},
  ], withdrawn:[]}
  const known = new Set([...next.articles.map(x=>x.slug), ...next.withdrawn])
  for (const e of events) {
    if (e.action === 'withdraw' && !known.has(e.slug)) continue
    next = plan(next, e)
  }
  // a、b 新增，c 撤下（移除），d 保持
  assert.deepEqual(next.articles.map(x=>x.slug).sort(), ['a','b','d'])
  assert.deepEqual(next.withdrawn, ['c'])
  assert.ok(digest(next).length === 64)
})
