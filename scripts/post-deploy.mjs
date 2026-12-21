#!/usr/bin/env node
// 部署后线上实测 + 回写（S4 三段成功口径：构建 → 部署 → 线上实测）。
// 输入：stdin 或参数传入 sync 结果（publishes: [{slug, pageId, title, summary}]）。
// 线上实测：目标 URL、标题/摘要/正文、目录（RSS/sitemap）。
// 通过 → 回写 同步状态=已上线 + 最近同步时间；失败 → 回写 同步状态=失败 + 同步说明。
// 仅对本次有变化的页面回写；无变化轮次不调用本脚本。

export async function verifyOnlineAndWriteback({baseUrl, publishes, writebackFn,
  fetchFn = fetch, now = () => new Date().toISOString()}) {
  const results = []
  for (const pub of publishes) {
    const url = baseUrl + '/articles/' + pub.slug + '/'
    let ok = false, error = null
    const props = {}
    try {
      const res = await fetchFn(url)
      if (!res.ok) throw Error('HTTP ' + res.status)
      const html = await res.text()
      const missing = [pub.title, pub.summary, 'share-launch'].filter(s => !html.includes(s))
      if (missing.length) throw Error('content mismatch: ' + missing.join(', '))
      const [rss, map] = await Promise.all([
        (await fetchFn(baseUrl + '/feed.xml')).text(),
        (await fetchFn(baseUrl + '/sitemap.xml')).text()
      ])
      if (!rss.includes(url) || !map.includes(url)) throw Error('RSS/sitemap missing ' + pub.slug)
      ok = true
      Object.assign(props, {
        同步状态: {select: {name: '已上线'}},
        最近同步时间: {rich_text: [{type: 'text', text: {content: now()}}]}
      })
    } catch (err) {
      error = err.message
      Object.assign(props, {
        同步状态: {select: {name: '失败'}},
        同步说明: {rich_text: [{type: 'text', text: {content: 'online-check: ' + err.message}}]}
      })
    }
    let writebackError = null
    try { await writebackFn(pub.pageId, props) }
    catch (err) { writebackError = err.message }
    results.push({slug: pub.slug, ok, error, writebackError})
  }
  return results
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const {writePageProperties} = await import('./notion.mjs')
  const input = JSON.parse(await (await import('node:fs/promises')).readFile(process.argv[2] || 'outputs/publication/sync-result.json', 'utf8'))
  const baseUrl = process.env.SITE_URL || 'https://xiaoshicheng.cn'
  const writes = input.publishes || []
  if (!writes.length) { console.log('no publishes'); process.exit(0) }
  verifyOnlineAndWriteback({baseUrl, publishes: writes,
    writebackFn: (id, props) => writePageProperties(process.env, id, props)})
    .then(r => {
      console.log(JSON.stringify(r, null, 2))
      // 线上实测失败 → 非零退出（发布未达成）；仅回写失败（权限不足）不阻塞，如实记录。
      process.exit(r.every(x => x.ok) ? 0 : 1)
    })
    .catch(err => { console.error(err.message); process.exit(1) })
}
