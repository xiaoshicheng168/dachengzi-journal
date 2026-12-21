import { readArticle } from '../scripts/notion.mjs'
import assert from 'node:assert/strict'

const span = plain_text => [{type:'text', plain_text}]
const rich = text => ({rich_text:span(text)})
const select = name => ({select:{name}})
export async function demo(state = 'live') {
  const env = {NOTION_PAGE_ID:'a'.repeat(32), NOTION_DATA_SOURCE_ID:'b'.repeat(32), NOTION_TOKEN:'fake-local-only'}
  const revision = state === 'edit' ? '第二版' : '第一版'
  const row = {
    id:env.NOTION_PAGE_ID, parent:{data_source_id:env.NOTION_DATA_SOURCE_ID},
    properties:{
      标题:{title:span('本地模拟稿｜在书页边留一个问题')}, 摘要:rich('P2.2 本地链路测试 · '+revision),
      审核状态:select(state === 'draft' ? '待审核' : '已审核'),
      网站发布状态:select(state === 'withdraw' ? '已撤下' : '已发布'),
      来源:select('测试'), 唯一标识:rich('site:' + (state === 'collision' ? 'ai-cognitive-delegation' : 'reading-demo')), 模块:select('life-notes'), 分类:select('阅读'),
      类型:select('thinking'), 标签:{multi_select:[{name:'阅读'}]}, 日期:{date:{start:'2026-12-20'}},
      slug:rich(state === 'collision' ? 'ai-cognitive-delegation' : 'reading-demo')
    }
  }
  return readArticle(env, async (url, options) => {
    if (state === 'fail') return {ok:false,status:403}
    if (options.method === 'POST') {
      assert.equal(JSON.parse(options.body).filter.and.length, 2)
      return Response.json({results:state === 'duplicate' ? [row,row] : [row]})
    }
    assert.ok(!['draft','withdraw'].includes(state))
    return Response.json({results:[
      {type:'paragraph',paragraph:rich('本地模拟数据 · '+revision+'。这篇短文只用于检查排版和内容更新。')},
      {type:'heading_2',heading_2:rich('合上书之后')},
      {type:'quote',quote:rich('今天读到的哪句话，会改变明天的一个决定？')}
    ]})
  })
}
