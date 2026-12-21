#!/usr/bin/env node
// 部署后线上实测 + 回写（S4 三段成功口径：构建 → 部署 → 线上实测）。
// 输入：stdin 或参数传入 sync 结果（publishes: [{slug, pageId, title, summary}]；withdraws: [{slug, pageId}]）。
// 发布校验：目标 URL、标题/摘要/正文、目录（RSS/sitemap），带有限重试覆盖 CDN 缓存窗口（max-age=600）。
// 撤下校验：原 URL 404、首页/目录/RSS/sitemap 无残留。
// 发布通过 → 回写 同步状态=已上线 + 最近同步时间；撤下生效 → 回写 已上线 + 时间；
// 失败 → 回写 同步状态=失败 + 同步说明。仅对本次有变化的页面回写；无变化轮次不调用本脚本。

export async function verifyOnlineAndWriteback({baseUrl, publishes = [], withdraws = [], writebackFn,
  fetchFn = fetch, now = () => new Date().toISOString(), maxRetries = 20, retryDelayMs = 30000,
  retryWait = ms => new Promise(r => setTimeout(r, ms))}) {
  const results = []
  const writeOk = async (pageId, ok, error, nowTime) => {
    const props = ok
      ? {同步状态: {select: {name: '已上线'}}, 最近同步时间: {rich_text: [{type: 'text', text: {content: nowTime}}]}}
      : {同步状态: {select: {name: '失败'}}, 同步说明: {rich_text: [{type: 'text', text: {content: 'online-check: ' + error}}]}}
    let writebackError = null
    try { await writebackFn(pageId, props) } catch (err) { writebackError = err.message }
    return writebackError
  }

  // —— 发布：有限重试覆盖 CDN 缓存窗口 ——
  for (const pub of publishes) {
    const url = baseUrl + '/articles/' + pub.slug + '/'
    let ok = false, error = null
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      error = null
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
        break
      } catch (err) {
        error = err.message
        if (attempt < maxRetries) await retryWait(retryDelayMs)
      }
    }
    const writebackError = await writeOk(pub.pageId, ok, error, now())
    results.push({slug: pub.slug, ok, error, writebackError})
  }

  // —— 撤下：URL 404 + 首页/目录/RSS/sitemap 无残留 ——
  for (const wd of withdraws) {
    const url = baseUrl + '/articles/' + wd.slug + '/'
    let ok = false, error = null
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      error = null
      try {
        const res = await fetchFn(url)
        if (res.ok) throw Error('withdrawn URL still live (HTTP ' + res.status + ')')
        const [home, index, rss, map] = await Promise.all([
          (await fetchFn(baseUrl + '/')).text(),
          (await fetchFn(baseUrl + '/articles/')).text(),
          (await fetchFn(baseUrl + '/feed.xml')).text(),
          (await fetchFn(baseUrl + '/sitemap.xml')).text()
        ])
        const residual = [home, index, rss, map].filter(t => t.includes(url) || t.includes('/' + wd.slug))
        if (residual.length) throw Error('residual reference in home/index/RSS/sitemap')
        ok = true
        break
      } catch (err) {
        error = err.message
        if (attempt < maxRetries) await retryWait(retryDelayMs)
      }
    }
    const writebackError = await writeOk(wd.pageId, ok, error, now())
    results.push({slug: wd.slug, ok, error, writebackError, withdrawn: true})
  }

  return results
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const {writePageProperties} = await import('./notion.mjs')
  const input = JSON.parse(await (await import('node:fs/promises')).readFile(process.argv[2] || 'outputs/publication/sync-result.json', 'utf8'))
  const baseUrl = process.env.SITE_URL || 'https://xiaoshicheng.cn'
  const publishes = input.publishes || []
  const withdraws = input.withdraws || []
  if (!publishes.length && !withdraws.length) { console.log('no publishes/withdraws'); process.exit(0) }
  verifyOnlineAndWriteback({baseUrl, publishes, withdraws,
    writebackFn: (id, props) => writePageProperties(process.env, id, props)})
    .then(r => {
      console.log(JSON.stringify(r, null, 2))
      // 线上实测失败 → 非零退出（发布/撤下未达成）；仅回写失败（权限不足）不阻塞，如实记录。
      process.exit(r.every(x => x.ok) ? 0 : 1)
    })
    .catch(err => { console.error(err.message); process.exit(1) })
}
