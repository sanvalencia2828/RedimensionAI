'use client'

import { useEffect, useRef, useState } from 'react'
import { conceptsFromStudy, memeTexts, mergeConcepts, type Concept } from '../lib/meme'
import { addTemplate, deleteTemplate, listTemplates, type Template } from '../lib/templates'

// Plantillas incluidas con la app, en public/memes
const BUILTIN = [
  { name: 'Perro blanco', url: '/memes/perro-blanco.png' },
  { name: 'Señor con gafas', url: '/memes/senor-gafas.png' },
  { name: 'Robot con traje', url: '/memes/robot-traje.png' },
  { name: 'Científico con cerebro', url: '/memes/cientifico-cerebro.png' },
  { name: 'Abeja 3D', url: '/memes/abeja-3d.png' },
]

async function fetchBuiltin({ name, url }: (typeof BUILTIN)[number]): Promise<File> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const blob = await res.blob()
  return new File([blob], name, { type: blob.type })
}

interface Props {
  ocrConcepts: string[]
  onMeme: (texts: { top: string; bottom: string }, template: File, concept: Concept) => void
  onUseTemplate: (file: File) => void
  log: (msg: string, type?: 'default' | 'success' | 'error') => void
}

export function MemePanel({ ocrConcepts, onMeme, onUseTemplate, log }: Props) {
  const [templates, setTemplates] = useState<{ id: number; file: File; url: string }[]>([])
  const [study, setStudy] = useState<Concept[]>([])
  const turnRef = useRef(0)

  const show = (list: Template[]) => setTemplates((prev) => {
    prev.forEach((t) => URL.revokeObjectURL(t.url))
    return list.map((t) => ({ ...t, url: URL.createObjectURL(t.file) }))
  })

  useEffect(() => {
    listTemplates().then(show).catch(() => log('No se pudieron leer las plantillas guardadas.', 'error'))
  }, [log])

  const concepts = mergeConcepts(study, ocrConcepts.map((term) => ({ term })))

  async function handleTemplates(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/') && f.size <= 10 * 1024 * 1024)
    try {
      for (const file of images) await addTemplate(file)
      show(await listTemplates())
      const skipped = files.length - images.length
      log(`${images.length} plantillas guardadas.${skipped ? ` ${skipped} omitidas (no son imágenes o superan 10 MB).` : ''}`, skipped ? 'error' : 'success')
    } catch (error) {
      console.error('Template error:', error)
      log('No se pudieron guardar las plantillas en este navegador.', 'error')
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteTemplate(id)
      show(await listTemplates())
    } catch (error) {
      console.error('Template error:', error)
      log('No se pudo borrar la plantilla.', 'error')
    }
  }

  async function handleStudy(file: File) {
    try {
      const found = conceptsFromStudy(JSON.parse(await file.text()))
      setStudy((prev) => mergeConcepts(prev, found))
      log(found.length ? `${found.length} conceptos cargados de ${file.name}.` : 'El JSON no tiene glosario ni conceptos.', found.length ? 'success' : 'error')
    } catch {
      log('El archivo no es un JSON válido.', 'error')
    }
  }

  async function withBuiltin(template: (typeof BUILTIN)[number], use: (file: File) => void) {
    try {
      use(await fetchBuiltin(template))
    } catch (error) {
      console.error('Template error:', error)
      log('No se pudo cargar la plantilla.', 'error')
    }
  }

  function generate(concept: Concept) {
    const texts = memeTexts(concept, turnRef.current++)
    const pick = Math.floor(Math.random() * (BUILTIN.length + templates.length))
    if (pick < BUILTIN.length) withBuiltin(BUILTIN[pick], (file) => onMeme(texts, file, concept))
    else onMeme(texts, templates[pick - BUILTIN.length].file, concept)
  }

  return (
    <section className="meme-panel">
      <h2>Memes de tu palacio de la memoria</h2>
      <p className="ocr-confidence">
        Sube tus memes como plantillas, carga conceptos y pulsa uno para convertirlo en meme. Cada clic da otra idea.
      </p>

      <div className="meme-actions">
        <label className="btn-secondary">
          Añadir memes
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (files.length) handleTemplates(files)
            }}
          />
        </label>
        <label className="btn-secondary">
          Cargar JSON de estudio
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) handleStudy(file)
            }}
          />
        </label>
      </div>

      <ul className="template-list">
        {BUILTIN.map((t) => (
          <li key={t.url}>
            <button type="button" onClick={() => withBuiltin(t, onUseTemplate)} title={`Usar ${t.name}`}>
              <img src={t.url} alt={t.name} />
            </button>
          </li>
        ))}
        {templates.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => onUseTemplate(t.file)} title={`Usar ${t.file.name}`}>
              <img src={t.url} alt={t.file.name} />
            </button>
            <button type="button" className="template-delete" aria-label={`Borrar ${t.file.name}`} onClick={() => handleDelete(t.id)}>
              ✕
            </button>
          </li>
        ))}
      </ul>

      {concepts.length > 0 ? (
        <div className="concepts-list">
          {concepts.map((c) => (
            <button type="button" key={c.term} className="concept-tag" title={c.definition} onClick={() => generate(c)}>
              {c.term}
            </button>
          ))}
        </div>
      ) : (
        <p className="ocr-confidence">Aún no hay conceptos: sube una captura con texto o un JSON de estudio.</p>
      )}
    </section>
  )
}
