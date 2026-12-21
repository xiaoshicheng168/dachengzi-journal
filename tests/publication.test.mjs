import test from 'node:test'
import assert from 'node:assert/strict'
import { readPublication } from '../scripts/notion.mjs'
import { plan, restore, digest } from '../scripts/publication.mjs'

const slug = 'example-post', rich = plain_text => ({rich_text:[{type:'text',plain_text}]})
const select = name => ({select:{name}})
const env = {NOTION_SLUG:slug,NOTION_TOKEN:'fake',NOTION_PAGE_ID:'a'.repeat(32),NOTION_DATA_SOURCE_ID:'b'.repeat(32)}
const row = {id:env.NOTION_PAGE_ID,parent:{data_source_id:env.NOTION_DATA_SOURCE_ID}, properties:{
  slug:rich(slug),唯一标识:rich('site:'+slug),网站发布状态:select('已发布'),审核状态:select('已审核'),
  日期:{date:{start:'2026-12-20'}},标题:{title:rich('文章示例').rich_text},摘要:rich('摘要'),
  来源:select('飞书'),模块:select('life-notes'),类型:select('thinking'),分类:select('阅读'),标签:{multi_select:[]}
}}
const blocks = [{type:'paragraph',paragraph:rich('检验发布与回退。')}]
const empty = {articles:[],withdrawn:[]}
const load = (rows=[row], body=blocks, verify=rows) => {
  let count = 0
  return readPublication(env,async (url,req) => {
    if (req.method === 'POST') {
      assert.equal(JSON.parse(req.body).filter.or.length,2)
      return Response.json({results:count++ ? verify : rows})
    }
    assert.ok(body,'must not request a draft or withdrawn body')
    return Response.json({results:body})
  })
}
const modify = p => ({...row,properties:{...row.properties,...p}})
test('review gate protects last approved article without reading draft text',async()=>{
  const live = plan(empty,await load())
  for(const changed of [{审核状态:select('待审核')},{网站发布状态:select('草稿')}])
    assert.equal(plan(live,await load([modify(changed)],null)),live)
})
test('same content skips work, edits keep route, rollback is per item',async()=>{
  const live = plan(empty,await load())
  assert.equal(digest(plan(live,await load())),digest(live))
  const edit = plan(live,await load([modify({标题:{title:rich('更新标题').rich_text}})]))
  assert.notEqual(digest(edit),digest(live))
  assert.deepEqual(restore(edit,live,slug),live)
  assert.equal(edit.articles[0].slug,slug)
  assert.doesNotMatch(JSON.stringify(edit),/飞书|site:|fake|NOTION_|审核状态/)
})
test('explicit withdrawal removes entry and denies blind rollback',async()=>{
  const live = plan(empty,await load())
  const removed = plan(live,await load([modify({网站发布状态:select('已撤下')})],null))
  assert.deepEqual(removed,{articles:[],withdrawn:[slug]})
  assert.throws(()=>restore(removed,live,slug),/renewed/)
  assert.deepEqual(plan(removed,await load()),live)
})
test('reject ambiguous, missing, changed or incomplete records',async()=>{
  for(const rows of [[],[row,row],[modify({唯一标识:rich('site:other')})],[modify({slug:rich('other')})],
    [{...row,id:'d'.repeat(32)}],[{...row,archived:true}],[{...row,parent:{data_source_id:'e'.repeat(32)}}]])
    await assert.rejects(load(rows,null),/identity/)
  await assert.rejects(load([row],blocks,[modify({审核状态:select('待审核')})]),/changed/)
  await assert.rejects(readPublication(env,async()=>Response.json({has_more:true,results:[row]})),/Incomplete/)
  await assert.rejects(load([row],[]),/Empty/)
})
test('reject duplicate body, normalized title and non-public material',async()=>{
  const event = await load(), live = plan(empty,event)
  const next = {...event,slug:'another',article:{...event.article,slug:'another'}}
  for (const change of [{title:'换个标题'},{title:'文章　示例',sections:[{kind:'paragraph',text:'另一篇'}]}])
    assert.throws(()=>plan(live,{...next,article:{...next.article,...change}}),/Duplicate/)
  assert.throws(()=>plan(empty,{...event,article:{...event.article,title:'私人量化'}}),/Outside/)
})
