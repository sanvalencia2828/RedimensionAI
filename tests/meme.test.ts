import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conceptsFromStudy, memeTexts, mergeConcepts, wrapLines } from '../app/lib/meme.ts'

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
