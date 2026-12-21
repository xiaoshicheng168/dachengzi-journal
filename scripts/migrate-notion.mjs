#!/usr/bin/env node
// S1 迁移：把内置五篇写入 Notion 公开内容库（幂等，不覆盖已存在同 slug 页面）。
// 复用 app/content/articles.ts 的 builtInArticles（勿手工复制正文），module/type 由 category 兜底。
// 新页面默认 审核状态=待审核、网站发布状态=草稿；唯一标识=site:<slug>；来源=正式网站。
// 支持 --dry-run 输出将写入的 5 篇摘要；只使用官方 Notion API + env.NOTION_TOKEN，不打印密钥。
import { builtInArticles } from '../app/content/builtin-articles.mjs'
import { fallbackFor } from '../app/content/modules.ts'

const uuid = /^[a-f0-9]{32}$/
const normalized = id => id?.replaceAll('-', '').toLowerCase()
const SOURCE_VALUE = '正式网站'   // 与现有 ai-cognitive-delegation 页面来源字段实际值一致

function propsOf(a) {
  const fallback = fallbackFor(a.category)
  const date = a.date.replaceAll('.', '-')  // Notion 日期字段用 - 分隔
  return {
    slug: {rich_text: [{type: 'text', text: {content: a.slug}}]},
    唯一标识: {rich_text: [{type: 'text', text: {content: 'site:' + a.slug}}]},
    标题: {title: [{type: 'text', text: {content: a.title}}]},
    摘要: {rich_text: [{type: 'text', text: {content: a.summary}}]},
    分类: {select: {name: a.category}},
    模块: {select: {name: a.module || fallback.module}},
    类型: {select: {name: a.type || fallback.type}},
    标签: {multi_select: (a.tags ?? []).map(name => ({name}))},
    日期: {date: {start: date}},
    封面: {rich_text: [{type: 'text', text: {content: a.cover || ''}}]},
    来源: {select: {name: SOURCE_VALUE}},
    审核状态: {select: {name: '待审核'}},
    网站发布状态: {select: {name: '草稿'}}
  }
}

function blocksOf(a) {
  const out = []
  for (const block of a.blocks) {
    if (block.heading) out.push({object: 'block', type: 'heading_2', heading_2: {rich_text: [{type: 'text', text: {content: block.heading}}]}})
    for (const p of block.paragraphs ?? []) {
      if (!p.trim()) continue
      out.push({object: 'block', type: 'paragraph', paragraph: {rich_text: [{type: 'text', text: {content: p}}]}})
    }
    if (block.quote) out.push({object: 'block', type: 'quote', quote: {rich_text: [{type: 'text', text: {content: block.quote}}]}})
    for (const li of block.list ?? []) {
      if (!li.trim()) continue
      out.push({object: 'block', type: 'bulleted_list_item', bulleted_list_item: {rich_text: [{type: 'text', text: {content: li}}]}})
    }
  }
  return out
}

async function api(env, endpoint, body, request = fetch) {
  const response = await request('https://api.notion.com/v1/' + endpoint, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: {Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) throw Error('Notion HTTP ' + response.status)
  const data = await response.json()
  if (data.request_status?.type === 'incomplete') throw Error('Incomplete Notion response')
  return data
}

async function existingSlugs(env, request) {
  const source = normalized(env.NOTION_DATA_SOURCE_ID)
  const body = {}
  const all = []
  let cursor = null
  do {
    const q = { ...body }
    if (cursor) q.start_cursor = cursor
    const data = await api(env, 'data_sources/' + source + '/query', q, request)
    all.push(...(data.results || []))
    cursor = data.has_more ? (data.next_cursor || null) : null
  } while (cursor)
  const slugs = new Set()
  for (const row of all) {
    const slug = (row.properties?.slug?.rich_text ?? []).map(t => t.plain_text).join('').trim()
    if (slug) slugs.add(slug)
  }
  return slugs
}

export async function migrate({env, request = fetch, dryRun = false, createPage = null} = {}) {
  const source = normalized(env.NOTION_DATA_SOURCE_ID)
  if (!env.NOTION_TOKEN || !uuid.test(source)) throw Error('Missing Notion configuration')
  const slugs = await existingSlugs(env, request)
  const result = {dryRun, created: [], skipped: []}
  for (const a of builtInArticles) {
    if (slugs.has(a.slug)) throw Error('Slug already exists, refusing to overwrite: ' + a.slug)
    const props = propsOf(a)
    const children = blocksOf(a)
    if (dryRun) {
      result.created.push({slug: a.slug, title: a.title, category: a.category, module: props.模块.select.name, type: props.类型.select.name, date: props.日期.date.start, blocks: children.length})
      continue
    }
    const create = createPage || ((p, c) => api(env, 'pages', {parent: {data_source_id: source}, properties: p, children: c}, request))
    await create(props, children)
    result.created.push({slug: a.slug, title: a.title})
  }
  return result
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const dryRun = process.argv.includes('--dry-run')
  migrate({env: process.env, dryRun})
    .then(r => {
      console.log(JSON.stringify(r, null, 2))
    })
    .catch(err => {
      console.error(err.message)
      process.exitCode = 1
    })
}
