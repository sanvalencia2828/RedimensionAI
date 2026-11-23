// Pure helpers extracted from ImageResizer so they can be unit-tested.

export const CONFIG = {
  TIKTOK: { width: 1080, height: 1920, ratio: 9 / 16, label: 'TikTok / Reels' },
  INSTAGRAM_POST: { width: 1080, height: 1080, ratio: 1 / 1, label: 'Post Cuadrado' },
  LINKEDIN_BANNER: { width: 1200, height: 627, ratio: 1.91 / 1, label: 'LinkedIn / FB' },
  X_POST: { width: 1600, height: 900, ratio: 16 / 9, label: 'Twitter (X)' },
} as const

export type PlatformKey = keyof typeof CONFIG

// Calcular recorte centrado en el punto focal, sin salirse de la imagen
export function cropRect(sw: number, sh: number, focal: { x: number; y: number }, platformKey: PlatformKey) {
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

  let sx = focal.x * sw - cropW / 2
  let sy = focal.y * sh - cropH / 2
  sx = Math.max(0, Math.min(sx, sw - cropW))
  sy = Math.max(0, Math.min(sy, sh - cropH))

  return { sx, sy, sw: cropW, sh: cropH }
}

// Extraer conceptos técnicos del texto OCR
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
  return Array.from(found).filter((t) => t.length > 1)
}
