import { isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'

// No workspace search, linked pages or external files. Read one approved article.
const uuid = /^[a-f0-9]{32}$/
const normalized = id => id?.replaceAll('-', '').toLowerCase()
const plain = parts => parts.map(part => {
  if (part.type !== 'text') throw Error('Only text spans supported')
  return part.plain_text
}).join('').trim()

function client(env, request) {
  const source = normalized(env.NOTION_DATA_SOURCE_ID)
  const page = normalized(env.NOTION_PAGE_ID)
  if (!uuid.test(source) || !uuid.test(page) || !env.NOTION_TOKEN) throw Error('Missing Notion configuration')
  async function raw(endpoint, body) {
    const response = await request('https://api.notion.com/v1/' + endpoint, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: {Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined
    })
    if (!response.ok) throw Error('Notion HTTP ' + response.status)
    const data = await response.json()
    if (data.request_status?.type === 'incomplete') throw Error('Incomplete Notion response')
    return data
  }
  async function list(endpoint, body) {
    const data = await raw(endpoint, body)
    if (data.has_more) throw Error('Incomplete Notion response')
    return data.results
  }
  // 全库分页只读：遵循 has_more / next_cursor，拒绝不完整响应（由 raw 保证）。
  async function queryAll(endpoint, body) {
    const all = []
    let cursor = null
    do {
      const q = { ...(body || {}) }
      if (cursor) q.start_cursor = cursor
      const data = await raw(endpoint, q)
      all.push(...(data.results || []))
      cursor = data.has_more ? (data.next_cursor || null) : null
    } while (cursor)
    return all
  }
  return {page, source, list, queryAll}
}

export async function readArticle(env, request = fetch) {
  const {page, source, list} = client(env, request)
  const rows = await list('data_sources/' + source + '/query', {filter: {and: [
    {property:'审核状态', select:{equals:'已审核'}},
    {property:'网站发布状态', select:{equals:'已发布'}}
  ]}})
  const matches = rows.filter(row => normalized(row.id) === page && !row.archived && !row.in_trash &&
    row.properties.审核状态?.select?.name === '已审核' && row.properties.网站发布状态?.select?.name === '已发布')
  if (!matches.length) return []
  if (matches.length !== 1 || normalized(matches[0].parent.data_source_id) !== source) throw Error('Unexpected page identity')
  return [await readBody(matches[0].properties, page, list)]
}

async function readBody(p, page, list) {
  const slug = plain(p.slug.rich_text)
  if (plain(p.唯一标识.rich_text) !== 'site:' + slug)
    throw Error('Unexpected source identifier')
  const date = p.日期.date.start
  const cover = plain(p.封面?.rich_text ?? [])
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      (cover && !/^\/(assets|images)\/[\w-]+\.(jpg|png|webp)$/.test(cover))) throw Error('Invalid slug, date or cover')
  const article = {
    slug, title:plain(p.标题.title), summary:plain(p.摘要.rich_text), category:p.分类.select.name,
    module:p.模块.select.name, type:p.类型.select.name, tags:p.标签.multi_select.map(t => t.name),
    date:date.replaceAll('-', '.'), cover, readingTime:slug === 'ai-cognitive-delegation' ? '7 MIN READ' : '5 MIN READ'
  }
  // Validate provenance without shipping operational metadata to browsers.
  if (!article.title || !article.summary || !p.来源.select.name || !plain(p.唯一标识.rich_text)) throw Error('Missing metadata')
  const blocks = await list('blocks/' + page + '/children?page_size=100')
  article.sections = blocks.filter(b => !b.archived && !b.in_trash).map(b => {
    if (b.has_children || !['paragraph','heading_2','quote','bulleted_list_item'].includes(b.type)) throw Error('Unsupported block')
    return {kind:b.type, text:plain(b[b.type].rich_text)}
   }).flatMap(s => s.text.split(/\r?\n/).map(text => ({kind:s.kind, text}))).filter(s => s.text)
  if (!article.sections.length) throw Error('Empty body')
  if (new Date(date+'T00:00:00Z').toISOString().slice(0,10) !== date) throw Error('Invalid publication date')
  return article
}

// One explicit page per sync. Never interpret an empty/partial response as withdrawal.
export async function readPublication(env, request = fetch) {
  const {page, source, list} = client(env, request)
  const slug = env.NOTION_SLUG || 'ai-cognitive-delegation'
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw Error('Invalid route')
  async function metadata() {
    const rows = await list('data_sources/' + source + '/query', {filter:{or:[
      {property:'slug', rich_text:{equals:slug}},
      {property:'唯一标识', rich_text:{equals:'site:' + slug}}
    ]}})
    if (rows.length !== 1) throw Error('Missing or duplicate article identity')
    const row = rows[0], p = row.properties
    if (normalized(row.id) !== page || normalized(row.parent.data_source_id) !== source ||
        row.archived || row.in_trash || plain(p.slug.rich_text) !== slug ||
        plain(p.唯一标识.rich_text) !== 'site:' + slug) throw Error('Article identity changed')
    return row
  }
  const row = await metadata()
  const state = row.properties.网站发布状态?.select?.name
  const review = row.properties.审核状态?.select?.name
  if (state === '已撤下') return {action:'withdraw', slug}
  if (state === '草稿' || review === '待审核') return {action:'hold', slug}
  if (state !== '已发布' || review !== '已审核') throw Error('Unknown approval state')
  // last_edited_time may have minute precision. Never infer approval of a changed
  // body from timestamp alone. Always read this one page, then verify its state.
  const article = await readBody(row.properties, page, list)
  const check = await metadata()
  if (row.last_edited_time !== check.last_edited_time ||
      !isDeepStrictEqual(row.properties, check.properties))
    throw Error('Article changed while reading. Retry after review.')
  return {action:'publish', slug, article}
}

// 全库分页只读：遍历数据源所有页面，返回每篇原始状态供状态机判定（不在此判定）。
// 空结果（异常）报错停止，不把空当撤下；无合法 slug 的非文章页面（归档/删除/模板）跳过。
// article / fingerprint 仅在 已发布+已审核 时计算（需读正文）。
export async function readAllPages(env, request = fetch) {
  const {source, list, queryAll} = client(env, request)
  const rows = await queryAll('data_sources/' + source + '/query', {})
  if (!rows.length) throw Error('Empty data source (refusing to treat as withdrawal)')
  const pages = []
  for (const row of rows) {
    if (row.archived || row.in_trash) continue
    const p = row.properties
    const slug = plain(p.slug?.rich_text ?? [])
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) continue
    const pageId = normalized(row.id)
    const review = p.审核状态?.select?.name
    const publishState = p.网站发布状态?.select?.name
    const syncState = p.同步状态?.select?.name ?? ''
    const syncNote = plain(p.同步说明?.rich_text ?? [])
    const entry = {slug, pageId, review, publishState, syncState, syncNote}
    // 网站发布状态=已发布（含 待审核/已审核）都读正文计算指纹，供状态机区分：
    // 已发布+待审核+指纹变化 → 写回待同步/pending（不改审核状态），一次审核即可上线；
    // 草稿/撤下不读正文，不影响性能。
    if (publishState === '已发布') {
      const article = await readBody(p, pageId, list)
      entry.article = article
      entry.fingerprint = contentFingerprint(article, {
        来源: p.来源?.select?.name, 唯一标识: plain(p.唯一标识?.rich_text ?? [])
      })
    }
    pages.push(entry)
  }
  return pages
}

// 内容指纹：只覆盖内容字段，不含回写字段（审核状态/网站发布状态/同步状态/同步时间）。
// 任务书要求指纹覆盖「唯一标识、来源」；为不改 content/publications.json 公开字段形状，
// 两者不进快照，只进指纹：旧快照缺省为 来源=正式网站、唯一标识=site:<slug>，
// 保证现有 ai-cognitive-delegation 仍 unchanged；Notion 来源改值→指纹变化→hold。
export function contentFingerprint(article, meta = {}) {
  const {slug, title, summary, category, module, type, tags, date, cover, sections} = article
  const 来源 = meta.来源 ?? '正式网站'
  const 唯一标识 = meta.唯一标识 ?? 'site:' + slug
  return createHash('sha256').update(JSON.stringify({
    slug, title, summary, category, module, type, tags, date, cover, sections, 来源, 唯一标识
  })).digest('hex')
}

// 回写单个属性（只写同步状态/最近同步时间等回写字段，不写内容字段）。
// 需要 Notion integration 对该页面的写权限；写权限不足时如实报告，不新增账号。
export async function writePageProperty(env, pageId, property, value, request = fetch) {
  return writePageProperties(env, pageId, {[property]: value}, request)
}

// 批量回写多个属性（只写回写字段，不写内容字段）。
export async function writePageProperties(env, pageId, properties, request = fetch) {
  const response = await request('https://api.notion.com/v1/pages/' + normalized(pageId), {
    method: 'PATCH', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: {Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json'},
    body: JSON.stringify({properties})
  })
  if (!response.ok) throw Error('Notion HTTP ' + response.status)
  return true
}
