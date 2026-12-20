import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './notion-fixture.mjs'
for (const state of ['draft','withdraw']) test(state, async () => assert.deepEqual(await demo(state), []))
for (const state of ['duplicate','fail']) test(state, async () => assert.rejects(demo(state), /Unexpected page identity|HTTP 403/))
test('update same slug', async () => {
  const [a] = await demo()
  const [b] = await demo('edit')
  assert.equal(a.slug,b.slug)
  assert.notEqual(a.sections[0].text,b.sections[0].text)
})
