import { spawnSync } from 'node:child_process'
import { readArticle } from './notion.mjs'
const env = {...process.env}
if (env.VERCEL && (env.VERCEL_ENV !== 'preview' || !['codex/p22-preview', 'codex/p23-study'].includes(env.VERCEL_GIT_COMMIT_REF))) {
  throw Error('Candidate branch only')
}
const mode = env.CONTENT_MODE || 'off'
let articles = []
env.P22_SOURCE = mode
if (mode === 'notion') {
  articles = await readArticle(env)
  if (articles.some(item => item.slug !== 'ai-cognitive-delegation')) throw Error('Unapproved candidate route')
}
else if (mode === 'demo' && !env.VERCEL) {
  const {demo} = await import('../tests/notion-fixture.mjs')
  articles = await demo(env.DEMO_STATE)
} else if (mode !== 'off') throw Error('Invalid preview mode')
for (const key of Object.keys(env)) if (key.startsWith('NOTION_')) delete env[key]
env.PAGES_TARGET = 'root'
env.CANDIDATE_URL = env.VERCEL ? 'https://' + env.VERCEL_URL : 'http://127.0.0.1:4222'
env.CANDIDATE_ARTICLES = JSON.stringify(articles)
const result = spawnSync(process.execPath, ['scripts/build-pages.mjs'], {env, stdio:'inherit'})
process.exitCode = result.status ?? 1
