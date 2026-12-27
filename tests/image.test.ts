import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cropRect, extractConcepts, CONFIG } from '../app/lib/image.ts'

test('cropRect: wide image to 9:16 keeps full height, centered', () => {
  const r = cropRect(1920, 1080, { x: 0.5, y: 0.5 }, 'TIKTOK')
  assert.equal(r.sh, 1080)
  assert.equal(r.sw, 1080 * (9 / 16))
  assert.equal(r.sx, (1920 - r.sw) / 2)
  assert.equal(r.sy, 0)
})

test('cropRect: tall image to 16:9 keeps full width', () => {
  const r = cropRect(1080, 1920, { x: 0.5, y: 0.5 }, 'X_POST')
  assert.equal(r.sw, 1080)
  assert.equal(r.sh, 1080 / (16 / 9))
  assert.equal(r.sx, 0)
})

test('cropRect: focal point at edge is clamped inside the image', () => {
  const left = cropRect(2000, 1000, { x: 0, y: 0 }, 'INSTAGRAM_POST')
  assert.deepEqual(left, { sx: 0, sy: 0, sw: 1000, sh: 1000 })
  const right = cropRect(2000, 1000, { x: 1, y: 1 }, 'INSTAGRAM_POST')
  assert.deepEqual(right, { sx: 1000, sy: 0, sw: 1000, sh: 1000 })
})

test('cropRect: output ratio matches every platform', () => {
  for (const key of Object.keys(CONFIG) as (keyof typeof CONFIG)[]) {
    const r = cropRect(3000, 2000, { x: 0.5, y: 0.5 }, key)
    assert.ok(Math.abs(r.sw / r.sh - CONFIG[key].ratio) < 1e-9, key)
  }
})

test('extractConcepts: empty text returns []', () => {
  assert.deepEqual(extractConcepts(''), [])
})

test('extractConcepts: finds technical terms', () => {
  const c = extractConcepts('const MAX_SIZE uses SmartResizer v1.2.3 via REST API, call init() color #00FFFF user_id')
  for (const t of ['const', 'SmartResizer', 'v1.2.3', 'REST', 'API', 'init()', '#00FFFF', 'user_id']) {
    assert.ok(c.includes(t), `missing ${t}`)
  }
})

test('extractConcepts: deduplicates', () => {
  const c = extractConcepts('API API API')
  assert.equal(c.filter((t) => t === 'API').length, 1)
})

test('extractConcepts: keywords first, by weight, and safe with "constructor"', () => {
  const c = extractConcepts('constructor import wallet Soroban')
  assert.deepEqual(c, ['soroban', 'wallet', 'import'])
})
