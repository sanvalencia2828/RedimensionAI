import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conceptsFromStudy, markRect, memeTexts, mergeConcepts, wrapLines } from '../app/lib/meme.ts'

test('conceptsFromStudy: finds glossary and concept entries at any depth', () => {
  const study = {
    titulo: 'Cuaderno',
    videos: [{ titulo: 'Video 1', resumen: ['x'], glosario: [{ termino: 'Datos', t: 97.1, definicion: 'Colección de hechos.' }] }],
    temas: [{ titulo: 'XY', concepto: { titulo: 'El «problema XY»', texto: ['Pedir X y ocultar Y.', 'Más'] } }],
  }
  assert.deepEqual(conceptsFromStudy(study), [
    { term: 'Datos', definition: 'Colección de hechos.' },
    { term: 'El «problema XY»', definition: 'Pedir X y ocultar Y.' },
  ])
  assert.deepEqual(conceptsFromStudy('no es un objeto'), [])
})

test('mergeConcepts: no duplicates, a definition is never lost', () => {
  const list = mergeConcepts([{ term: 'Datos', definition: 'Hechos' }, { term: 'SQL' }], [{ term: 'datos' }, { term: 'sql', definition: 'Lenguaje' }])
  assert.deepEqual(list, [{ term: 'Datos', definition: 'Hechos' }, { term: 'sql', definition: 'Lenguaje' }])
})

test('memeTexts: starts with the real definition when there is one', () => {
  assert.deepEqual(memeTexts({ term: 'Datos', definition: 'Hechos' }, 0), { top: 'Datos', bottom: 'Hechos' })
  assert.match(memeTexts({ term: 'SQL' }, 0).top, /SQL/)
})

test('wrapLines: breaks by width and keeps every word', () => {
  assert.deepEqual(wrapLines('uno dos tres', 7, (s) => s.length), ['uno dos', 'tres'])
  assert.deepEqual(wrapLines('  ', 7, (s) => s.length), [])
})

test('markRect: each corner stays inside the canvas and clear of the text', () => {
  const text = { top: 100, bottom: 200 }
  const at = (position: Parameters<typeof markRect>[3]) => markRect(1000, 2000, 0.5, position, 20, text)
  assert.deepEqual(at('top-left'), { x: 30, y: 130, w: 200, h: 100 })
  assert.deepEqual(at('top-right'), { x: 770, y: 130, w: 200, h: 100 })
  assert.deepEqual(at('bottom-left'), { x: 30, y: 1670, w: 200, h: 100 })
  assert.deepEqual(at('bottom-right'), { x: 770, y: 1670, w: 200, h: 100 })
  assert.deepEqual(at('center'), { x: 400, y: 950, w: 200, h: 100 })
})
