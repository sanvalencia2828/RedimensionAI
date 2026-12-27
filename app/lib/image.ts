// Pure helpers extracted from ImageResizer so they can be unit-tested.

export const CONFIG = {
  TIKTOK: { width: 1080, height: 1920, ratio: 9 / 16, label: 'TikTok / Reels' },
  INSTAGRAM_POST: { width: 1080, height: 1080, ratio: 1 / 1, label: 'Post Cuadrado' },
  LINKEDIN_BANNER: { width: 1200, height: 627, ratio: 1.91 / 1, label: 'LinkedIn / FB' },
  X_POST: { width: 1600, height: 900, ratio: 16 / 9, label: 'Twitter (X)' },
} as const

export type PlatformKey = keyof typeof CONFIG

// Calcular recorte centrado en el punto focal, sin salirse de la imagen
export function cropRect(sw: number, sh: number, focal: { x: number; y: number }, platformKey: PlatformKey, zoom = 1) {
  const { ratio } = CONFIG[platformKey]
  const srcRatio = sw / sh

  let cropW: number, cropH: number
  if (srcRatio > ratio) {
    cropH = sh
    cropW = sh * ratio
  } else {
    cropW = sw
    cropH = sw / ratio
  }

  cropW /= zoom
  cropH /= zoom

  let sx = focal.x * sw - cropW / 2
  let sy = focal.y * sh - cropH / 2
  sx = Math.max(0, Math.min(sx, sw - cropW))
  sy = Math.max(0, Math.min(sy, sh - cropH))

  return { sx, sy, sw: cropW, sh: cropH }
}

// Ajustes en %, 100 = sin cambios
export interface Adjustments { brightness: number; contrast: number; saturation: number }

// A mano y no con ctx.filter, que Safari no soporta en todas sus versiones
export function adjustPixels(data: Uint8ClampedArray, { brightness, contrast, saturation }: Adjustments) {
  const b = brightness / 100
  const c = contrast / 100
  const s = saturation / 100
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    for (let j = i; j < i + 3; j++) {
      data[j] = ((gray + (data[j] - gray) * s) * b - 128) * c + 128
    }
  }
}

// Nitidez: varianza del laplaciano sobre los grises; cuanto más baja, más borrosa
export function sharpness(data: Uint8ClampedArray, w: number, h: number): number {
  if (w < 3 || h < 3) return 0
  const gray = new Float32Array(w * h)
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]
  }
  let sum = 0
  let sumSq = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const lap = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i]
      sum += lap
      sumSq += lap * lap
    }
  }
  const n = (w - 2) * (h - 2)
  return sumSq / n - (sum / n) ** 2
}

// Cuántos píxeles de salida cubre cada píxel de la imagen; más de 1 es ampliar
export function outputScale(sw: number, sh: number, focal: { x: number; y: number }, platformKey: PlatformKey, zoom: number, fit: boolean) {
  const { width, height } = CONFIG[platformKey]
  return fit ? Math.min(width / sw, height / sh) : width / cropRect(sw, sh, focal, platformKey, zoom).sw
}

// shortcut: umbral calibrado con unas pocas plantillas, una foto nítida de fondo liso puede salir "borrosa"; ajustar si pasa
const BLURRY_BELOW = 10

export function rateQuality(scale: number, sharp: number) {
  const blurry = sharp < BLURRY_BELOW
  const level = scale > 2 || (blurry && scale > 1.25) ? 'baja' : scale > 1.25 || blurry ? 'media' : 'alta'
  return { level, blurry } as const
}

// Destinos del más al menos adecuado, cada uno con la forma de usarlo que mejor le va.
// kept: con recorte, la parte de la imagen que se conserva; con fit, la parte del lienzo que ocupa
export function rankPlatforms(sw: number, sh: number) {
  const center = { x: 0.5, y: 0.5 }
  return (Object.keys(CONFIG) as PlatformKey[]).map((key) => {
    const crop = cropRect(sw, sh, center, key)
    const kept = (crop.sw * crop.sh) / (sw * sh)
    const fit = kept < 0.8 // recortar más de un 20 % suele quitar algo importante
    const scale = outputScale(sw, sh, center, key, 1, fit)
    return { key, kept, fit, scale, score: kept / Math.max(1, scale) }
  }).sort((a, b) => b.score - a.score)
}

// Keywords técnicas para OCR
const TECHNICAL_KEYWORDS: Record<string, number> = {
  contract: 10, soroban: 10, blockchain: 9, ledger: 8, token: 7, wallet: 7,
  address: 6, function: 5, class: 5, struct: 5, interface: 5, async: 4,
  await: 4, return: 3, import: 2, export: 2, const: 2, let: 1, var: 1,
}

// Extraer conceptos técnicos del texto OCR, los más importantes primero
export function extractConcepts(text: string): string[] {
  if (!text) return []
  const patterns = [
    /\b[A-Z][a-z]+(?:[A-Z][a-z]+)+\b/g,
    /\b[A-Z]{2,}(?:_[A-Z0-9]+)+\b/g,
    /\bv?\d+\.\d+(?:\.\d+)?\b/g,
    /\b(?:API|SDK|UI|UX|OCR|AI|ML|CSS|HTML|HTTP|REST|JSON|XML|SQL|GPU|CPU|CDN|DOM|ESM)\b/g,
    /\b[a-z][a-z0-9]*(?:_[a-z0-9]+){1,}\b/g,
    /\b(?:import|export|const|let|var|async|await|class|extends|return|function|typeof|instanceof)\b/g,
    /#[0-9a-fA-F]{3,6}\b/g,
    /\b[a-zA-Z_$][a-zA-Z0-9_$]*\(\)/g,
  ]
  const found = new Set<string>()
  for (const pat of patterns) {
    const m = text.match(pat)
    if (m) m.forEach((t) => found.add(t.trim()))
  }
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (Object.hasOwn(TECHNICAL_KEYWORDS, word)) found.add(word)
  }
  const weight = (t: string) => {
    const key = t.toLowerCase()
    return Object.hasOwn(TECHNICAL_KEYWORDS, key) ? TECHNICAL_KEYWORDS[key] : 0
  }
  return Array.from(found).filter((t) => t.length > 1).sort((a, b) => weight(b) - weight(a))
}
