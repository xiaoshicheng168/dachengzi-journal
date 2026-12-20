// No workspace search, linked pages or external files. Read one approved article.
const uuid = /^[a-f0-9]{32}$/
const normalized = id => id?.replaceAll('-', '').toLowerCase()
const plain = parts => parts.map(part => {
  if (part.type !== 'text') throw Error('Only text spans supported')
  return part.plain_text
}).join('').trim()

export async function readArticle(env, request = fetch) {
  const source = normalized(env.NOTION_DATA_SOURCE_ID)
  const page = normalized(env.NOTION_PAGE_ID)
  if (!uuid.test(source) || !uuid.test(page) || !env.NOTION_TOKEN) throw Error('Missing Notion configuration')
  async function list(endpoint, body) {
    const response = await request('https://api.notion.com/v1/' + endpoint, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: {Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json'},
      body: JSON.stringify(body)
    })
    if (!response.ok) throw Error('Notion HTTP ' + response.status)
    const data = await response.json()
    if (data.has_more || data.request_status?.type === 'incomplete') throw Error('Incomplete Notion response')
    return data.results
  }
  const rows = await list('data_sources/' + source + '/query', {filter: {and: [
    {property:'审核状态', select:{equals:'已审核'}},
    {property:'网站发布状态', select:{equals:'已发布'}}
  ]}})
  const matches = rows.filter(row => normalized(row.id) === page && !row.archived && !row.in_trash &&
    row.properties.审核状态?.select?.name === '已审核' && row.properties.网站发布状态?.select?.name === '已发布')
  if (!matches.length) return []
  if (matches.length !== 1 || normalized(matches[0].parent.data_source_id) !== source) throw Error('Unexpected page identity')
  const p = matches[0].properties
  const slug = plain(p.slug.rich_text)
  if (slug === 'ai-cognitive-delegation' && plain(p.唯一标识.rich_text) !== 'site:' + slug)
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
  return [article]
}
