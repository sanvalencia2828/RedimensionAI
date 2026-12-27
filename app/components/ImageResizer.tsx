'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import Tesseract from 'tesseract.js'
import { CONFIG, adjustPixels, cropRect, extractConcepts, outputScale, rateQuality, rankPlatforms, sharpness, type PlatformKey } from '../lib/image'
import { MARK_POSITIONS, drawMemeText, markRect, type Concept, type MarkPosition } from '../lib/meme'
import type { MemeTexts } from '../lib/suggest'
import { MemePanel } from './MemePanel'

// Configuración del efecto Aura
const AURA_COLOR = '#00FFFF'
const AURA_BLUR = 40
const AURA_LINE_WIDTH = 6
const AURA_OPACITY = 0.85

const CENTER = { x: 0.5, y: 0.5 }

// Marcas para firmar los memes, en public/marcas
const MARKS = [
  { name: 'Ojos rojos', url: '/marcas/ojos-rojos.png' },
  { name: 'Ola', url: '/marcas/ola-naranja.png' },
]

const DEFAULT_EDITS = {
  zoom: 1, brightness: 100, contrast: 100, saturation: 100,
  fit: false, aura: true, top: '', bottom: '', band: false,
  mark: '', markPosition: 'bottom-right' as MarkPosition, markSize: 18, markOpacity: 100,
}

const SLIDERS = [
  { key: 'zoom', label: 'Zoom', min: 1, max: 4, step: 0.1 },
  { key: 'brightness', label: 'Brillo', min: 0, max: 200, step: 1 },
  { key: 'contrast', label: 'Contraste', min: 0, max: 200, step: 1 },
  { key: 'saturation', label: 'Saturación', min: 0, max: 200, step: 1 },
] as const

const MARK_SLIDERS = [
  { key: 'markSize', label: 'Tamaño de la marca', min: 5, max: 60, step: 1 },
  { key: 'markOpacity', label: 'Opacidad de la marca', min: 10, max: 100, step: 1 },
] as const

// Mide la nitidez y busca transparencia a un tamaño parecido al de salida, para que las fotos grandes no tarden
function analyzeImage(img: HTMLImageElement) {
  const scale = Math.min(1, 1080 / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return { sharp: 0, transparent: false }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  let transparent = false
  for (let i = 3; i < data.length && !transparent; i += 4) transparent = data[i] < 250
  return { sharp: sharpness(data, canvas.width, canvas.height), transparent }
}

interface OcrResult {
  status: 'ok' | 'empty' | 'error'
  confidence: number
  concepts: string[]
  words: number
}

export function ImageResizer() {
  const [platform, setPlatform] = useState<PlatformKey>('TIKTOK')
  const [status, setStatus] = useState('Esperando archivo…')
  const [statusType, setStatusType] = useState<'default' | 'scanning' | 'success' | 'error'>('default')
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [source, setSource] = useState<File | null>(null)
  const [focal, setFocal] = useState(CENTER)
  const [edits, setEdits] = useState(DEFAULT_EDITS)
  const [markImage, setMarkImage] = useState<HTMLImageElement | null>(null)
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  // De qué trata el meme, para las sugerencias
  const [topic, setTopic] = useState<{ concept?: Concept; template?: string }>({})
  const [ideas, setIdeas] = useState<MemeTexts[]>([])
  const [suggesting, setSuggesting] = useState(false)
  const [suggestError, setSuggestError] = useState('')

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // Sube con cada imagen nueva: una carga u OCR anterior que termine tarde se ignora
  const jobRef = useRef(0)
  // Sube cuando cambian los textos: las sugerencias pedidas antes ya no valen
  const suggestRef = useRef(0)

  const log = useCallback((msg: string, type: 'default' | 'scanning' | 'success' | 'error' = 'default') => {
    setStatus(msg)
    setStatusType(type)
  }, [])

  // Mostrar una imagen; su blob URL vive hasta que otra la sustituye
  const showImage = useCallback(async (blob: Blob, job: number) => {
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    try {
      await img.decode()
    } catch (error) {
      URL.revokeObjectURL(img.src)
      throw error
    }
    if (job !== jobRef.current) {
      URL.revokeObjectURL(img.src)
      return false
    }
    setImage(img)
    setFocal(CENTER)
    return true
  }, [])

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.src) }, [image])

  // Aplicar efecto Aura
  const applyAura = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.save()
    ctx.globalAlpha = AURA_OPACITY
    ctx.strokeStyle = AURA_COLOR
    ctx.lineWidth = AURA_LINE_WIDTH
    ctx.shadowColor = AURA_COLOR
    ctx.shadowBlur = AURA_BLUR
    const m = AURA_LINE_WIDTH / 2
    ctx.strokeRect(m, m, w - m * 2, h - m * 2)
    ctx.restore()
  }, [])

  // Cargar la marca elegida
  useEffect(() => {
    setMarkImage(null)
    if (!edits.mark) return
    const img = new Image()
    img.onload = () => setMarkImage(img)
    img.onerror = () => log('No se pudo cargar la marca.', 'error')
    img.src = edits.mark
    return () => { img.onload = img.onerror = null }
  }, [edits.mark, log])

  // Redibujar con cada cambio de imagen, formato, foco o edición
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return

    const { width, height } = CONFIG[platform]
    canvas.width = width
    canvas.height = height
    ctx.imageSmoothingQuality = 'high' // plantillas pequeñas ampliadas
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, width, height)

    const { naturalWidth: iw, naturalHeight: ih } = image
    if (edits.fit) {
      const scale = Math.min(width / iw, height / ih)
      ctx.drawImage(image, (width - iw * scale) / 2, (height - ih * scale) / 2, iw * scale, ih * scale)
    } else {
      const { sx, sy, sw, sh } = cropRect(iw, ih, focal, platform, edits.zoom)
      ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height)
    }

    if (edits.brightness !== 100 || edits.contrast !== 100 || edits.saturation !== 100) {
      const pixels = ctx.getImageData(0, 0, width, height)
      adjustPixels(pixels.data, edits)
      ctx.putImageData(pixels, 0, 0)
    }
    const textHeights = drawMemeText(ctx, width, height, edits.top, edits.bottom, edits.band)
    if (markImage) {
      const { x, y, w, h } = markRect(width, height, markImage.naturalHeight / markImage.naturalWidth, edits.markPosition, edits.markSize, textHeights)
      ctx.globalAlpha = edits.markOpacity / 100
      ctx.drawImage(markImage, x, y, w, h)
      ctx.globalAlpha = 1
    }
    if (edits.aura) applyAura(ctx, width, height)
  }, [image, markImage, platform, focal, edits, applyAura])

  // OCR con Tesseract
  const runOcr = useCallback(async (file: File, job: number) => {
    log('Iniciando escaneo de conceptos técnicos…', 'scanning')

    try {
      const result = await Tesseract.recognize(file, 'eng+spa', {
        logger: (m) => {
          if (m.status === 'recognizing text' && job === jobRef.current) {
            const pct = Math.round((m.progress ?? 0) * 100)
            log(`Escaneando conceptos técnicos… ${pct}%`, 'scanning')
          }
        },
      })

      if (job !== jobRef.current) return

      const rawText = result.data.text?.trim() || ''
      const confidence = (result.data.confidence ?? 0) / 100
      const concepts = extractConcepts(rawText)
      // tesseract.js v7 dropped data.words, so count words from the text
      const words = rawText.split(/\s+/).filter(Boolean).length

      if (rawText.length === 0) {
        setOcrResult({ status: 'empty', confidence: 0, concepts: [], words: 0 })
        log('Sin texto detectado en la imagen.', 'default')
      } else {
        setOcrResult({ status: 'ok', confidence, concepts, words })
        log(`OCR OK · ${(confidence * 100).toFixed(1)}% confianza · ${concepts.length} conceptos`, 'success')
      }
    } catch (error) {
      console.error('OCR Error:', error)
      if (job !== jobRef.current) return
      setOcrResult({ status: 'error', confidence: 0, concepts: [], words: 0 })
      log('Error en OCR', 'error')
    }
  }, [log])

  const clearIdeas = useCallback(() => {
    suggestRef.current++
    setIdeas([])
    setSuggesting(false)
    setSuggestError('')
  }, [])

  // Procesar imagen; las plantillas de meme no pasan por OCR
  const processImage = useCallback(async (file: File, ocr = true) => {
    if (!file.type.startsWith('image/')) {
      log('Solo se aceptan imágenes (JPG, PNG, WebP).', 'error')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      log('El archivo supera los 10 MB.', 'error')
      return
    }

    const job = ++jobRef.current
    log('Cargando imagen…', 'scanning')

    try {
      if (!await showImage(file, job)) return
      setSource(file)
      if (!ocr) {
        log('Imagen lista.', 'success')
        return
      }
      setOcrResult(null)
      setTopic({})
      clearIdeas()
      await runOcr(file, job)
    } catch (error) {
      console.error('Process error:', error)
      if (job === jobRef.current) log('Error procesando la imagen', 'error')
    }
  }, [showImage, runOcr, clearIdeas, log])

  // Girar o voltear: genera una imagen nueva para que la vista previa y el foco coincidan
  const transformImage = useCallback(async (kind: 'rotate' | 'flip') => {
    if (!image) return
    const { naturalWidth: w, naturalHeight: h } = image
    const canvas = document.createElement('canvas')
    canvas.width = kind === 'rotate' ? h : w
    canvas.height = kind === 'rotate' ? w : h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (kind === 'rotate') ctx.setTransform(0, 1, -1, 0, h, 0)
    else ctx.setTransform(-1, 0, 0, 1, w, 0)
    ctx.drawImage(image, 0, 0)
    const job = jobRef.current // sin subirlo: el OCR en curso sigue siendo válido
    canvas.toBlob((blob) => {
      if (blob) showImage(blob, job).catch(() => log('No se pudo transformar la imagen.', 'error'))
    }, 'image/png')
  }, [image, showImage, log])

  // Las plantillas entran completas para no cortar el meme
  const applyTemplate = useCallback((file: File) => {
    setEdits((prev) => ({ ...prev, fit: true }))
    setTopic((prev) => ({ ...prev, template: file.name }))
    clearIdeas()
    processImage(file, false)
  }, [processImage, clearIdeas])

  const handleMeme = useCallback((texts: { top: string; bottom: string }, template: File, concept: Concept) => {
    setEdits((prev) => ({ ...prev, ...texts }))
    setTopic({ concept })
    applyTemplate(template)
  }, [applyTemplate])

  const editText = (texts: Partial<MemeTexts>) => {
    clearIdeas()
    setEdits((prev) => ({ ...prev, ...texts }))
  }

  const suggest = async () => {
    clearIdeas()
    const job = suggestRef.current
    setSuggesting(true)
    try {
      const res = await fetch('/api/sugerencias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          top: edits.top,
          bottom: edits.bottom,
          concept: topic.concept?.term ?? ocrResult?.concepts.slice(0, 5).join(', '),
          definition: topic.concept?.definition,
          template: topic.template,
        }),
      })
      const data = await res.json()
      if (job !== suggestRef.current) return
      if (res.ok) setIdeas(data.ideas)
      else setSuggestError(data.error)
    } catch (error) {
      console.error('Suggest error:', error)
      if (job === suggestRef.current) setSuggestError('No se pudieron pedir sugerencias. Revisa tu conexión.')
    } finally {
      if (job === suggestRef.current) setSuggesting(false)
    }
  }

  // Descargar imagen
  const handleDownload = useCallback(async () => {
    const canvas = canvasRef.current
    if (!canvas) return

    const { label } = CONFIG[platform]
    const filename = `antigravity-aura-${label.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.jpg`

    canvas.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    }, 'image/jpeg', 0.92)
  }, [platform])

  // Handlers de drag & drop
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) processImage(file)
  }, [processImage])

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir el mismo archivo
    if (file) processImage(file)
  }, [processImage])

  // Punto focal: clic en la imagen original para centrar el recorte ahí
  const handleFocalClick = useCallback((e: React.MouseEvent<HTMLImageElement>) => {
    e.stopPropagation()
    const img = image
    if (!img) return
    // object-fit: contain deja márgenes; mapear el clic al área real de la imagen
    const rect = e.currentTarget.getBoundingClientRect()
    const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
    const dw = img.naturalWidth * scale
    const dh = img.naturalHeight * scale
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    setFocal({
      x: clamp((e.clientX - rect.left - (rect.width - dw) / 2) / dw),
      y: clamp((e.clientY - rect.top - (rect.height - dh) / 2) / dh),
    })
    log('Punto focal actualizado.', 'success')
  }, [image, log])

  // Calidad de la imagen en el formato elegido
  const { sharp, transparent } = useMemo(() => image ? analyzeImage(image) : { sharp: 0, transparent: false }, [image])
  const scale = image ? outputScale(image.naturalWidth, image.naturalHeight, focal, platform, edits.zoom, edits.fit) : 1
  const quality = rateQuality(scale, sharp)
  const shape = image ? image.naturalWidth / image.naturalHeight : 1

  // Calcular aspect ratio del frame
  const getFrameStyle = useCallback(() => {
    const { ratio } = CONFIG[platform]
    if (ratio > 1) {
      return { width: '100%', maxWidth: '500px', aspectRatio: `${ratio}` }
    } else if (ratio === 1) {
      return { width: '100%', maxWidth: '360px', aspectRatio: '1' }
    } else {
      return { width: '100%', maxWidth: '280px', aspectRatio: `${ratio}` }
    }
  }, [platform])

  const renderSlider = ({ key, label, min, max, step }: (typeof SLIDERS)[number] | (typeof MARK_SLIDERS)[number]) => (
    <label key={key} className="edit-row">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={edits[key]}
        disabled={key === 'zoom' && edits.fit}
        onChange={(e) => setEdits((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
      />
    </label>
  )

  return (
    <main className="resizer-grid">
      <div className="source-column">
      {/* Drop Zone */}
      <div
        className={`drop-zone ${isDragging ? 'drag-active' : ''} ${image ? 'has-preview' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        {image ? (
          <>
          <img
            src={image.src}
            alt="Vista previa — clic para fijar el punto focal"
            title="Clic para fijar el punto focal"
            className="source-preview"
            style={{ cursor: 'crosshair' }}
            onClick={handleFocalClick}
          />
          <button
            type="button"
            className="btn-change-image"
            onClick={(e) => {
              e.stopPropagation()
              fileInputRef.current?.click()
            }}
          >
            Cambiar imagen
          </button>
          </>
        ) : (
          <div className="drop-content">
            <span className="icon">➕</span>
            <p>Arrastra tu captura técnica aquí</p>
            <small>Soporta JPG · PNG · WebP (Max 10 MB) · Clic en la imagen para elegir el foco</small>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelect}
          className="file-input"
        />
      </div>

      <MemePanel
        ocrConcepts={ocrResult?.concepts ?? []}
        onMeme={handleMeme}
        onUseTemplate={applyTemplate}
        log={log}
      />
      </div>

      {/* Preview + Controls */}
      <div className="preview-container">
        <div className="smartphone-frame" style={getFrameStyle()}>
          <canvas ref={canvasRef} className="main-canvas" />
        </div>

        <div className="controls">
          {/* Platform Selector */}
          <div className="format-selector">
            <label htmlFor="target-format">Destino de Contenido:</label>
            <select
              id="target-format"
              className="select-aura"
              value={platform}
              onChange={(e) => setPlatform(e.target.value as PlatformKey)}
            >
              {Object.entries(CONFIG).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label} ({key === 'TIKTOK' ? '9:16' : key === 'INSTAGRAM_POST' ? '1:1' : key === 'LINKEDIN_BANNER' ? '1.91:1' : '16:9'})
                </option>
              ))}
            </select>
          </div>

          {/* Destinos recomendados */}
          {image && source && (
            <div className="quality advice">
              <strong>
                Tu imagen es {shape > 1.05 ? 'horizontal' : shape < 0.95 ? 'vertical' : 'cuadrada'}. Destinos, del más al menos adecuado:
              </strong>
              <ol>
                {rankPlatforms(image.naturalWidth, image.naturalHeight).map(({ key, kept, fit, scale }) => {
                  const lost = Math.round((1 - kept) * 100)
                  const chosen = key === platform && (fit === edits.fit || lost === 0)
                  return (
                    <li key={key}>
                      <span>
                        <strong>{CONFIG[key].label}</strong>
                        {lost === 0 ? 'Encaja sin recortes' : fit ? `Mejor completa, con franjas negras en el ${lost} %` : `Recorta solo un ${lost} %`}
                        {scale > 2 ? `. Se verá borrosa: se amplía ${scale.toFixed(1)} veces.` : scale > 1.25 ? '. Puede perder algo de detalle.' : '.'}
                      </span>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={chosen}
                        aria-label={`${chosen ? 'Elegido' : 'Usar'}: ${CONFIG[key].label}`}
                        onClick={() => {
                          setPlatform(key)
                          setEdits((prev) => ({ ...prev, fit }))
                        }}
                      >
                        {chosen ? 'Elegido' : 'Usar'}
                      </button>
                    </li>
                  )
                })}
              </ol>
              {source.type === 'image/png' && (
                <span>
                  {transparent ? 'Tu PNG tiene transparencia: ese fondo saldrá negro, porque se exporta en JPG.' : 'Tu PNG se exportará en JPG.'}
                </span>
              )}
            </div>
          )}

          {/* Calidad */}
          {image && source && (
            <div className={`quality ${quality.level}`}>
              <strong>Calidad {quality.level} para {CONFIG[platform].label}</strong>
              <span>
                {source.type.replace('image/', '').toUpperCase()} · {image.naturalWidth}×{image.naturalHeight} px · {Math.max(1, Math.round(source.size / 1024))} KB
              </span>
              <span>
                {scale > 1.25
                  ? `Se amplía ${scale.toFixed(1)} veces: ${scale > 2 ? 'se verá borrosa, busca una versión más grande.' : 'puede perder algo de detalle.'}`
                  : 'Tiene resolución suficiente.'}
                {quality.blurry && ' La imagen original parece borrosa.'}
              </span>
            </div>
          )}

          {/* Edición */}
          <fieldset className="edit-panel" disabled={!image}>
            <legend>Editar imagen</legend>
            <div className="meme-actions">
              <button type="button" className="btn-secondary" onClick={() => transformImage('rotate')}>Girar 90°</button>
              <button type="button" className="btn-secondary" onClick={() => transformImage('flip')}>Voltear</button>
              <button type="button" className="btn-secondary" onClick={() => { clearIdeas(); setEdits(DEFAULT_EDITS) }}>Restablecer</button>
            </div>
            {SLIDERS.map(renderSlider)}
            <label className="edit-row">
              Texto de arriba
              <input type="text" value={edits.top} onChange={(e) => editText({ top: e.target.value })} />
            </label>
            <label className="edit-row">
              Texto de abajo
              <input type="text" value={edits.bottom} onChange={(e) => editText({ bottom: e.target.value })} />
            </label>
            <button type="button" className="btn-secondary" disabled={suggesting} onClick={suggest}>
              {suggesting ? 'Pensando ideas…' : 'Sugerir textos con IA'}
            </button>
            <div className="idea-list" aria-live="polite">
              {suggestError && <p className="idea-error">{suggestError}</p>}
              {ideas.map((idea) => (
                <button type="button" key={idea.top + idea.bottom} className="concept-tag" onClick={() => setEdits((prev) => ({ ...prev, ...idea }))}>
                  <span>{idea.top}</span>
                  <span>{idea.bottom}</span>
                </button>
              ))}
            </div>
            <label className="edit-row">
              Marca
              <select className="select-aura" value={edits.mark} onChange={(e) => setEdits((prev) => ({ ...prev, mark: e.target.value }))}>
                <option value="">Ninguna</option>
                {MARKS.map(({ name, url }) => <option key={url} value={url}>{name}</option>)}
              </select>
            </label>
            {edits.mark && (
              <>
                <label className="edit-row">
                  Posición de la marca
                  <select className="select-aura" value={edits.markPosition} onChange={(e) => setEdits((prev) => ({ ...prev, markPosition: e.target.value as MarkPosition }))}>
                    {Object.entries(MARK_POSITIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                {MARK_SLIDERS.map(renderSlider)}
              </>
            )}
            {([['band', 'Franja negra tras el texto'], ['fit', 'Imagen completa, sin recortar'], ['aura', 'Borde Aura']] as const).map(([key, label]) => (
              <label key={key} className="edit-check">
                <input
                  type="checkbox"
                  checked={edits[key]}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </fieldset>

          {/* Download Button */}
          <button
            className="btn-primary"
            disabled={!image}
            onClick={handleDownload}
          >
            Exportar para {CONFIG[platform].label}
          </button>

          {/* Status Log */}
          <div className={`status-log ${statusType}`}>
            {status}
          </div>

          {/* OCR Results */}
          {ocrResult && ocrResult.status !== 'error' && (
            <div className="ocr-panel visible">
              <h3>🔍 Conceptos técnicos detectados</h3>
              <p className="ocr-confidence">
                {ocrResult.status === 'empty'
                  ? 'No se detectó texto en la imagen.'
                  : `Confianza: ${(ocrResult.confidence * 100).toFixed(1)}% · ${ocrResult.words} palabras`}
              </p>
              {ocrResult.concepts.length > 0 && (
                <div className="concepts-list">
                  {ocrResult.concepts.map((concept, i) => (
                    <span key={i} className="concept-tag">{concept}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
