// Concepto del palacio de la memoria: viene del OCR (solo término) o de un JSON de estudio
export interface Concept { term: string; definition?: string }

// Busca en cualquier nivel {termino, definicion} (glosario) y {titulo, texto: [...]} (concepto)
export function conceptsFromStudy(node: unknown): Concept[] {
  if (Array.isArray(node)) return node.flatMap(conceptsFromStudy)
  if (!node || typeof node !== 'object') return []
  const o = node as Record<string, unknown>
  if (typeof o.termino === 'string') {
    return [{ term: o.termino, definition: typeof o.definicion === 'string' ? o.definicion : undefined }]
  }
  if (typeof o.titulo === 'string' && Array.isArray(o.texto) && typeof o.texto[0] === 'string') {
    return [{ term: o.titulo, definition: o.texto[0] }]
  }
  return Object.values(o).flatMap(conceptsFromStudy)
}

export function mergeConcepts(list: Concept[], added: Concept[]): Concept[] {
  const byTerm = new Map(list.map((c) => [c.term.toLowerCase(), c]))
  for (const c of added) {
    const key = c.term.toLowerCase()
    if (!byTerm.get(key)?.definition) byTerm.set(key, c)
  }
  return [...byTerm.values()]
}

// La primera idea usa la definición real; las demás son fórmulas de humor
export function memeTexts({ term, definition }: Concept, turn: number): { top: string; bottom: string } {
  const ideas = [
    { top: `Cuando por fin entiendes ${term}`, bottom: 'y ya nadie te para' },
    { top: 'Nadie:', bottom: `Yo repasando ${term} a las 3 a.m.` },
    { top: 'No es magia', bottom: `es ${term}` },
  ]
  if (definition) ideas.unshift({ top: term, bottom: definition })
  return ideas[turn % ideas.length]
}

export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1)
    if (last !== undefined && measure(`${last} ${word}`) <= maxWidth) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

// Texto de meme arriba y abajo; devuelve el alto que ocupa cada uno. band pinta una franja negra que tapa el texto original de la plantilla
export function drawMemeText(ctx: CanvasRenderingContext2D, w: number, h: number, top: string, bottom: string, band: boolean) {
  const maxWidth = w * 0.92
  const pad = h * 0.02
  const heights = { top: 0, bottom: 0 }
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (const [raw, atTop] of [[top, true], [bottom, false]] as const) {
    const text = raw.trim().toUpperCase()
    if (!text) continue
    // Reducir la letra hasta que quepa a lo ancho y en el 30 % del alto
    let size = Math.min(w, h) * 0.12
    let lines: string[]
    for (;;) {
      ctx.font = `${size}px Impact, "Arial Black", sans-serif`
      lines = wrapLines(text, maxWidth, (s) => ctx.measureText(s).width)
      const fits = lines.length * size * 1.15 <= h * 0.3 && lines.every((s) => ctx.measureText(s).width <= maxWidth)
      if (fits || size < 12) break
      size *= 0.92
    }
    const lineHeight = size * 1.15
    const blockHeight = lines.length * lineHeight + pad * 2
    const y0 = atTop ? 0 : h - blockHeight
    heights[atTop ? 'top' : 'bottom'] = blockHeight
    if (band) {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, y0, w, blockHeight)
    }
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#000'
    ctx.lineWidth = size * 0.16
    lines.forEach((line, i) => {
      const y = y0 + pad + lineHeight * (i + 0.5)
      ctx.strokeText(line, w / 2, y)
      ctx.fillText(line, w / 2, y)
    })
  }
  ctx.restore()
  return heights
}

export const MARK_POSITIONS = {
  'bottom-right': 'Abajo a la derecha',
  'bottom-left': 'Abajo a la izquierda',
  'top-right': 'Arriba a la derecha',
  'top-left': 'Arriba a la izquierda',
  center: 'Centro',
} as const

export type MarkPosition = keyof typeof MARK_POSITIONS

// size: ancho de la marca en % del lado corto; ratio: alto / ancho. En las esquinas no pisa el texto del meme
export function markRect(w: number, h: number, ratio: number, position: MarkPosition, size: number, text: { top: number; bottom: number }) {
  const side = Math.min(w, h)
  const mw = side * size / 100
  const mh = mw * ratio
  if (position === 'center') return { x: (w - mw) / 2, y: (h - mh) / 2, w: mw, h: mh }
  const margin = side * 0.03
  return {
    x: position.endsWith('left') ? margin : w - mw - margin,
    y: position.startsWith('top') ? text.top + margin : h - text.bottom - mh - margin,
    w: mw,
    h: mh,
  }
}
