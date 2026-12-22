#!/usr/bin/env node
// 部署后线上实测 + 回写（S4 三段成功口径：构建 → 部署 → 线上实测）。
// 输入：stdin 或参数传入 sync 结果（publishes: [{slug, pageId, title, summary, bodyMarker}]；withdraws: [{slug, pageId}]）。
// 发布校验：目标 URL、标题/摘要/正文标记、目录（RSS/sitemap），带有限重试覆盖 CDN 缓存窗口（max-age=600）。
// 正文标记：publishes 的 bodyMarker（修改后正文末段特征文本）在去除/解码 HTML 后必须实际出现，
//           避免同标题摘要但正文不同时 CDN 旧页被误判通过。
// 撤下校验：原 URL 404、首页/目录/RSS/sitemap 无残留。
// 成功回写：同步状态=已上线 + 最近同步时间 + 清空同步说明（避免残留 pending:<hash>）。
// 失败回写：同步状态=失败 + 同步说明（原因）。deploy 非 success 时跳过线上实测，直接回写部署失败阶段。
// 仅对本次有变化的页面回写；无变化轮次不调用本脚本。

// 正式站点常量：回写「线上网址」固定用正式域名，绝不用 baseUrl（baseUrl 可能是 Vercel 预览域名）。
const SITE_URL = 'https://xiaoshicheng.cn'

function decodeHtml(text) {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
}

export async function verifyOnlineAndWriteback({baseUrl, publishes = [], withdraws = [], rechecks = [], writebackFn,
  fetchFn = fetch, now = () => new Date().toISOString(), maxRetries = 20, retryDelayMs = 30000,
  retryWait = ms => new Promise(r => setTimeout(r, ms)), deploy = null}) {
  const results = []
  const writeOk = async (pageId, ok, error, nowTime, urlValue) => {
    const props = ok
      ? {
          同步状态: {select: {name: '已上线'}},
          最近同步时间: {rich_text: [{type: 'text', text: {content: nowTime}}]},
          同步说明: {rich_text: []},   // 成功清空旧 pending 说明
          // 线上网址：发布/recheck 成功写正式网址，撤下成功清空(null)；失败(urlValue=undefined)不写该字段，保留原值。
          ...(urlValue !== undefined ? {线上网址: {url: urlValue}} : {})
        }
      : {
          同步状态: {select: {name: '失败'}},
          同步说明: {rich_text: [{type: 'text', text: {content: 'online-check: ' + error}}]}
        }
    let writebackError = null
    try { await writebackFn(pageId, props) } catch (err) { writebackError = err.message }
    return writebackError
  }

  // —— 部署阶段失败：跳过线上实测，直接回写失败（显式终止不静默） ——
  if (deploy && deploy !== 'success') {
    const props = {同步状态: {select: {name: '失败'}},
      同步说明: {rich_text: [{type: 'text', text: {content: 'deploy ' + deploy}}]}}
    for (const pub of publishes) {
      let writebackError = null
      try { await writebackFn(pub.pageId, props) } catch (err) { writebackError = err.message }
      results.push({slug: pub.slug, ok: false, error: 'deploy ' + deploy, writebackError})
    }
    for (const wd of withdraws) {
      let writebackError = null
      try { await writebackFn(wd.pageId, props) } catch (err) { writebackError = err.message }
      results.push({slug: wd.slug, ok: false, error: 'deploy ' + deploy, writebackError, withdrawn: true})
    }
    return results
  }

  // —— 发布 + recheck（结构相同，均为线上实测）：有限重试覆盖 CDN 缓存窗口，并校验正文标记 ——
  for (const pub of [...publishes, ...rechecks]) {
    const url = baseUrl + '/articles/' + pub.slug + '/'
    let ok = false, error = null
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      error = null
      try {
        const res = await fetchFn(url)
        if (!res.ok) throw Error('HTTP ' + res.status)
        const html = await res.text()
        // share-launch 是 HTML class 属性，须在原始 HTML 上检查（decodeHtml 会剥掉所有标签，class 属性被删）
        if (!html.includes('share-launch')) throw Error('content mismatch: share-launch')
        const decoded = decodeHtml(html)
        const checks = [pub.title, pub.summary]
        if (pub.bodyMarker) checks.push(pub.bodyMarker)   // 正文标记（去标签解码后）
        const missing = checks.filter(s => !decoded.includes(s))
        if (missing.length) throw Error('content mismatch: ' + missing.map(s => s.slice(0, 30)).join(', '))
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
    const writebackError = await writeOk(pub.pageId, ok, error, now(), SITE_URL + '/articles/' + pub.slug + '/')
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
    const writebackError = await writeOk(wd.pageId, ok, error, now(), null)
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
  const rechecks = input.rechecks || []
  if (!publishes.length && !withdraws.length && !rechecks.length) { console.log('no publishes/withdraws/rechecks'); process.exit(0) }
  verifyOnlineAndWriteback({baseUrl, publishes, withdraws, rechecks, deploy: input.deploy || null,
    writebackFn: (id, props) => writePageProperties(process.env, id, props)})
    .then(r => {
      console.log(JSON.stringify(r, null, 2))
      // 线上实测失败 → 非零退出（发布/撤下未达成）；仅回写失败（权限不足）不阻塞，如实记录。
      process.exit(r.every(x => x.ok) ? 0 : 1)
    })
    .catch(err => { console.error(err.message); process.exit(1) })
}
