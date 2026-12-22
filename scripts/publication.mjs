import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { readPublication, readAllPages, contentFingerprint } from './notion.mjs'

const file = 'content/publications.json'
const dir = 'outputs/publication'
const pending = dir + '/pending.json'
const json = data => JSON.stringify(data, null, 2) + '\n'
const read = path => JSON.parse(readFileSync(path, 'utf8'))
export const digest = data => createHash('sha256').update(json(data)).digest('hex')
const valid = slug => typeof slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
const compact = text => text.normalize('NFKC').replace(/\s/g,'').toLowerCase()
const body = item => compact(item.sections.map(s => s.text).join(''))

export function plan(current, event) {
  const {action, slug, article} = event
  if (!valid(slug)) throw Error('Invalid route')
  if (action === 'hold') return current
  const articles = [...current.articles]
  const withdrawn = new Set(current.withdrawn)
  const index = articles.findIndex(a => a.slug === slug)
  if (action === 'withdraw') {
    if (index < 0 && !withdrawn.has(slug)) throw Error('Unknown withdrawal target')
    if (index >= 0) articles.splice(index,1)
    withdrawn.add(slug)
  } else if (action === 'publish') {
    if (article.slug !== slug) throw Error('Identity mismatch')
    if (articles.some(a => a.slug !== slug &&
      (compact(a.title) === compact(article.title) || body(a) === body(article))))
      throw Error('Duplicate article title or body')
    if (/stock-trading|股票交易|私人量化|量化策略|交易复盘/i.test(JSON.stringify(article)))
      throw Error('Outside public catalog')
    withdrawn.delete(slug)
    articles[index < 0 ? articles.length : index] = article
  } else throw Error('Unknown action')
  return {articles, withdrawn:[...withdrawn].sort()}
}

export function restore(current, previous, slug) {
  const article = previous.articles.find(a => a.slug === slug)
  if (!article || !current.articles.some(a => a.slug === slug))
    throw Error('Restoring withdrawn content requires renewed publication approval')
  return plan(current, {action:'publish', slug, article})
}

// 从同步说明提取 held 时记录的 pending 内容指纹（pending:<64hex>）。
function pendingFingerprint(syncNote) {
  const m = /pending:([0-9a-f]{64})/.exec(syncNote || '')
  return m ? m[1] : null
}

// 状态机：审核绑定版本（口径乙，可重审不循环 + pending 指纹防重审后改正文）。
// 输入：current 快照，pages 为 readAllPages 的原始页面状态。
// 判定规则（字段：审核状态 A、网站发布状态 P、同步状态 S、同步说明 N、内容指纹 F）：
//   已撤下 → withdraw（回写 A=待审核，强制恢复需重审）
//   草稿/待审核 → hold
//   已发布+已审核：
//     slug 不在快照 → publish（首次发布）
//     指纹相同 → unchanged（不写不提交不构建）
//     指纹变化 + S=待同步：
//       同步说明无 pending 或 pending == 当前指纹 → publish（重新审核后）
//       否则（重审后又改正文）→ hold + 重置待审核 + 更新 pending
//     指纹变化 + S=已上线/空 → hold + 回写 A=待审核 + S=待同步 + N=pending:<指纹>（未经审核修改）
// 回写字段（审核状态/同步状态/同步说明/最近同步时间）不进入 contentFingerprint，故不会引发循环。
export function auditPages(current, pages) {
  const fp = new Map()
  for (const a of current.articles) fp.set(a.slug, contentFingerprint(a))
  const known = new Set([...current.articles.map(a => a.slug), ...current.withdrawn])
  const events = []
  const writebacks = []
  const rechecks = []
  const pendingProps = fingerprint => ({
    审核状态:{select:{name:'待审核'}},
    同步状态:{select:{name:'待同步'}},
    同步说明:{rich_text:[{type:'text', text:{content:'pending:' + fingerprint}}]}
  })
  // 已发布+待审核+指纹变化时：只写待同步/pending，不改审核状态（用户已手动设待审核）
  const pendingSyncProps = fingerprint => ({
    同步状态:{select:{name:'待同步'}},
    同步说明:{rich_text:[{type:'text', text:{content:'pending:' + fingerprint}}]}
  })
  for (const page of pages) {
    const {slug, pageId, review, publishState, syncState, syncNote, article, fingerprint} = page
    if (publishState === '已撤下') {
      if (known.has(slug)) {
        events.push({action:'withdraw', slug, pageId})
        writebacks.push({pageId, slug, properties:{审核状态:{select:{name:'待审核'}}}})
      }
      continue
    }
    // 草稿（非已发布）→ hold，不读正文不写回
    if (publishState !== '已发布') {
      events.push({action:'hold', slug})
      continue
    }
    // 已发布 + 待审核（非已审核）：一次审核即可上线的关键分支
    //   slug 在快照 + 指纹变化 → hold 不改快照，写回 待同步+pending（不改审核状态，因已是待审核）
    //   指纹相同 / 新文章 → hold，不写回
    if (review !== '已审核') {
      if (fp.has(slug) && fingerprint !== fp.get(slug)) {
        events.push({action:'hold', slug})
        writebacks.push({pageId, slug, properties: pendingSyncProps(fingerprint)})
      } else {
        events.push({action:'hold', slug})
      }
      continue
    }
    // 已发布 + 已审核（原有逻辑）
    if (!fp.has(slug)) {
      events.push({action:'publish', slug, article, pageId})
      continue
    }
    if (fingerprint === fp.get(slug)) {
      events.push({action:'unchanged', slug})
      // 已发布+已审核+指纹匹配 但 同步状态非「已上线」（空或失败）→ recheck：
      // 内容无变化（不提交/不构建），但线上实测可补写回「已上线」/「失败」。
      if (syncState !== '已上线') {
        rechecks.push({
          slug, pageId, title: article.title, summary: article.summary,
          bodyMarker: (article.sections?.slice(-1)[0]?.text || '').slice(0, 120)
        })
      }
      continue
    }
    if (syncState === '待同步') {
      const pending = pendingFingerprint(syncNote)
      if (!pending || pending === fingerprint) {
        events.push({action:'publish', slug, article, pageId})
      } else {
        events.push({action:'hold', slug})
        writebacks.push({pageId, slug, properties: pendingProps(fingerprint)})
      }
    } else {
      events.push({action:'hold', slug})
      writebacks.push({pageId, slug, properties: pendingProps(fingerprint)})
    }
  }
  return {events, writebacks, rechecks}
}

// 应用状态机事件到快照：unchanged 跳过，withdraw 仅对已知 slug 生效。
export function applyEvents(current, events) {
  const known = new Set([...current.articles.map(a => a.slug), ...current.withdrawn])
  let next = current
  for (const event of events) {
    if (event.action === 'unchanged') continue
    if (event.action === 'withdraw' && !known.has(event.slug)) continue
    next = plan(next, event)
  }
  return next
}

export function build() {
  const env = {...process.env, PUBLICATION_STAGE:'1', CONTENT_MODE:'off', NEXT_TELEMETRY_DISABLED:'1'}
  for (const k of Object.keys(env)) if (k.startsWith('NOTION_')) delete env[k]
  // stdout 转发到 stderr，避免构建日志污染 CLI 的结果 JSON 输出。
  const run = spawnSync(process.execPath, ['scripts/preview.mjs'], {env, stdio: [0, 2, 2]})
  if (run.status !== 0) throw Error('Preview failed. Public snapshot unchanged.')
}

export function verify(snapshot) {
  const out = f => readFileSync('out/' + f, 'utf8')
  const archive = out('articles/index.html'), rss = out('feed.xml'), map = out('sitemap.xml')
  for (const a of snapshot.articles) {
    const path = '/articles/' + a.slug + '/'
    if (!archive.includes(path) || rss.split(path+'</link>').length !== 2 ||
        map.split(path+'</loc>').length !== 2 || !out(path.slice(1)+'index.html').includes('share-launch'))
      throw Error('Incomplete published route')
  }
  for (const slug of snapshot.withdrawn) {
    const path = '/articles/' + slug + '/'
    if (existsSync('out'+path) || [archive,rss,map,out('index.html')].some(s => s.includes(path)))
      throw Error('Withdrawal incomplete')
  }
}

// Only change a local public file after export succeeds. No git push or remote write.
export async function operate(args, env = process.env, request = fetch) {
  const [command, ref, target] = args
  if (!['sync','rollback'].includes(command) || env.VERCEL || env.GITHUB_ACTIONS)
    throw Error('Local use: npm run content -- sync [--all] | rollback <snapshot sha256> <slug>')
  mkdirSync(dir, {recursive:true, mode:0o700})
  const lock = dir+'/running'
  mkdirSync(lock)
  let calls = 0, builds = 0
  const start = Date.now()
  let outcome = 'failed', slug
  try {
    const current = read(file)
    const before = digest(current)
    let next
    if (command === 'sync') {
      if (ref === '--all') {
        const pages = await readAllPages(env, (...params) => { calls++; return request(...params) })
        const {events} = auditPages(current, pages)
        next = applyEvents(current, events)
        slug = null
        outcome = 'unchanged'
      } else {
        const event = await readPublication(env, (...params) => { calls++; return request(...params) })
        slug = event.slug
        next = plan(current, event)
        outcome = event.action === 'hold' ? 'held' : 'unchanged'
      }
    } else {
      if (!/^[0-9a-f]{64}$/.test(ref) || !valid(target)) throw Error('Missing snapshot or slug')
      slug = target
      const previous = read(dir+'/'+ref+'.json')
      if (digest(previous) !== ref) throw Error('Snapshot verification failed')
      next = restore(current, previous, slug)
      outcome = 'unchanged'
    }
    const after = digest(next)
    if (before !== after) {
      outcome = 'failed'
      writeFileSync(pending, json(next), {mode:0o600})
      builds++
      build()
      verify(next)
      if (digest(read(file)) !== before || digest(read(pending)) !== after)
        throw Error('Concurrent change. Inspect and retry.')
      writeFileSync(dir+'/'+before+'.json', json(current), {mode:0o600})
      renameSync(pending,file)
      outcome = command === 'rollback' ? 'rolled-back' : 'staged'
    }
    return {slug, before, after, outcome}
  } finally {
    rmSync(pending,{force:true})

    const usage = {at:new Date().toISOString(),slug,command,outcome,elapsedMs:Date.now()-start,
      contentKey:slug ? 'site:'+slug : null, builds, platform:'local',
      notionRequests:calls, model:null, inputTokens:0,outputTokens:0,modelApiCash:0,
      mediaGenerationCash:0,manualMinutes:null,subscriptionAllocation:null,otherApiCash:null,
      retryCost:null,scope:'content-sync-only'}
    try {
      writeFileSync(dir+'/last-run.json',json(usage),{mode:0o600})
    } finally {
      rmSync(lock,{recursive:true,force:true})
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  operate(process.argv.slice(2)).then(r => console.log(json(r))).catch(err => {
    console.error(err.message)
    process.exitCode = 1
  })
}
