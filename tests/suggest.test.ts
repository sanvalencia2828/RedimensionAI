import { afterEach, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { handleSuggest, isRateLimited, parseIdeas, parseInput } from '../app/lib/suggest.ts'

const realFetch = globalThis.fetch
const realError = console.error
let calls: { url: string; init: RequestInit }[] = []

function mockAi(status: number, ideas: unknown = []) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return Response.json({ choices: [{ message: { content: JSON.stringify({ ideas }) } }] }, { status })
  }) as typeof fetch
}

const ask = (body: unknown, ip: string) => handleSuggest(new Request('http://localhost/api/sugerencias', {
  method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip },
}))

beforeEach(() => { calls = []; process.env.AI_API_KEY = 'clave-de-prueba'; console.error = () => {} })
afterEach(() => { globalThis.fetch = realFetch; console.error = realError; delete process.env.AI_API_KEY; delete process.env.AI_BASE_URL; delete process.env.AI_MODEL })

test('parseInput: trims, caps length, rejects empty input', () => {
  assert.equal(parseInput(null), null)
  assert.equal(parseInput({ top: '  ', bottom: 3 }), null)
  assert.equal(parseInput({ top: ` ${'a'.repeat(500)}` })?.top.length, 300)
})

test('parseIdeas: keeps the text the user already wrote', () => {
  const content = JSON.stringify({ ideas: [{ top: 'cambiado', bottom: 'uno' }, { top: 'x', bottom: 'uno' }, { top: 'x', bottom: 'dos' }, { top: 1 }, null, { top: 'x', bottom: 'l'.repeat(141) }] })
  assert.deepEqual(parseIdeas(content, { top: 'Mío', bottom: '' }), [{ top: 'Mío', bottom: 'uno' }, { top: 'Mío', bottom: 'dos' }])
  assert.deepEqual(parseIdeas(content, { top: '', bottom: 'Mío' }), [{ top: 'cambiado', bottom: 'Mío' }, { top: 'x', bottom: 'Mío' }])
  assert.equal(parseIdeas(content, { top: 'a', bottom: 'b' })[0].top, 'cambiado')
})

test('isRateLimited: 10 per minute and address', () => {
  for (let i = 0; i < 10; i++) assert.equal(isRateLimited('a', 1000 + i), false)
  assert.equal(isRateLimited('a', 2000), true)
  assert.equal(isRateLimited('b', 2000), false)
  assert.equal(isRateLimited('a', 62_000), false)
})

test('handleSuggest: does not call the AI without a key or without content', async () => {
  mockAi(200)
  assert.equal((await ask({}, '1')).status, 400)
  delete process.env.AI_API_KEY
  assert.equal((await ask({ top: 'x' }, '1')).status, 503)
  assert.equal(calls.length, 0)
})

test('handleSuggest: returns ideas and lets the provider be swapped', async () => {
  process.env.AI_BASE_URL = 'https://otro.example/v1/'
  process.env.AI_MODEL = 'modelo'
  mockAi(200, [{ top: 'a', bottom: 'b' }])
  const res = await ask({ top: 'Mío', concept: 'Recursividad' }, '2')
  const text = await res.text()
  assert.deepEqual(JSON.parse(text), { ideas: [{ top: 'Mío', bottom: 'b' }] })
  assert.ok(!text.includes('clave-de-prueba'))
  assert.equal(calls[0].url, 'https://otro.example/v1/chat/completions')
  const sent = JSON.parse(String(calls[0].init.body))
  assert.equal(sent.model, 'modelo')
  assert.match(sent.messages[1].content, /Recursividad/)
})

test('handleSuggest: spending limit and failures give a clear status', async () => {
  mockAi(402)
  assert.equal((await ask({ top: 'x' }, '3')).status, 429)
  mockAi(500)
  assert.equal((await ask({ top: 'x' }, '3')).status, 502)
  mockAi(200, [])
  assert.equal((await ask({ top: 'x' }, '3')).status, 502)
})
