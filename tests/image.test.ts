import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adjustPixels, cropRect, extractConcepts, outputScale, rateQuality, rankPlatforms, sharpness, CONFIG } from '../app/lib/image.ts'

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

test('cropRect: zoom 2 halves the crop and stays centered', () => {
  const r = cropRect(1000, 1000, { x: 0.5, y: 0.5 }, 'INSTAGRAM_POST', 2)
  assert.deepEqual(r, { sx: 250, sy: 250, sw: 500, sh: 500 })
})

test('adjustPixels: neutral keeps pixels, saturation 0 gives gray, alpha untouched', () => {
  const neutral = new Uint8ClampedArray([200, 100, 50, 77])
  adjustPixels(neutral, { brightness: 100, contrast: 100, saturation: 100 })
  assert.deepEqual([...neutral], [200, 100, 50, 77])
  const gray = new Uint8ClampedArray([200, 100, 50, 77])
  adjustPixels(gray, { brightness: 100, contrast: 100, saturation: 0 })
  assert.ok(gray[0] === gray[1] && gray[1] === gray[2])
  assert.equal(gray[3], 77)
})

test('outputScale: crop, zoom and fit', () => {
  const center = { x: 0.5, y: 0.5 }
  assert.equal(outputScale(1080, 1080, center, 'INSTAGRAM_POST', 1, false), 1)
  assert.equal(outputScale(1080, 1080, center, 'INSTAGRAM_POST', 2, false), 2)
  assert.equal(outputScale(144, 144, center, 'TIKTOK', 1, true), 7.5)
})

test('sharpness: flat image is 0, checkerboard is high, tiny image does not break', () => {
  const pixels = (value: (x: number, y: number) => number) =>
    Uint8ClampedArray.from({ length: 8 * 8 * 4 }, (_, i) => value((i >> 2) % 8, i >> 5))
  assert.ok(Math.abs(sharpness(pixels(() => 120), 8, 8)) < 0.01)
  assert.ok(sharpness(pixels((x, y) => ((x + y) % 2) * 255), 8, 8) > 1000)
  assert.equal(sharpness(new Uint8ClampedArray(4), 1, 1), 0)
})

test('rateQuality: small or blurry images are flagged', () => {
  assert.deepEqual(rateQuality(1.125, 100), { level: 'alta', blurry: false })
  assert.deepEqual(rateQuality(2, 100), { level: 'media', blurry: false })
  assert.deepEqual(rateQuality(7.5, 8000), { level: 'baja', blurry: false })
  assert.deepEqual(rateQuality(1, 5), { level: 'media', blurry: true })
  assert.deepEqual(rateQuality(1.5, 5), { level: 'baja', blurry: true })
})

test('rankPlatforms: the first one follows the shape, and the resolution when two are close', () => {
  const best = (w: number, h: number) => rankPlatforms(w, h)[0].key
  assert.equal(best(1080, 1920), 'TIKTOK')
  assert.equal(best(1080, 1350), 'INSTAGRAM_POST')
  assert.equal(best(144, 144), 'INSTAGRAM_POST')
  assert.equal(best(3840, 1600), 'LINKEDIN_BANNER')
  assert.equal(best(1920, 1080), 'X_POST')
  assert.equal(best(1200, 675), 'LINKEDIN_BANNER') // en X habría que ampliarla
})

test('rankPlatforms: crops when little is lost, otherwise shows the whole image', () => {
  const square = rankPlatforms(1080, 1080)
  assert.equal(square.length, 4)
  assert.deepEqual([square[0].kept, square[0].fit, square[0].scale], [1, false, 1])
  assert.ok(square.slice(1).every((o) => o.fit && o.kept < 0.6 && o.scale <= 1))
  const linkedin = rankPlatforms(1600, 900).find((o) => o.key === 'LINKEDIN_BANNER')
  assert.equal(linkedin?.fit, false)
})
