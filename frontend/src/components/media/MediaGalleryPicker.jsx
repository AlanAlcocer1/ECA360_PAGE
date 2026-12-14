import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Download, Play, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { getApiBaseUrl, mediaUrl, thumbUrl } from '../../services/api'
import './media-gallery.css'

function itemSrc(item) {
  return mediaUrl(item.url || item.src)
}

function itemThumb(item) {
  if (item.type === 'video' && item.poster) return mediaUrl(item.poster)
  return thumbUrl(item.url || item.src)
}

/** Nombres que manda la cabina/ingest — no sirven como nombre de descarga. */
const GENERIC_STEM =
  /^(processed|output|video|final|export|clip|movie|render|file|media|thumb|thumbnail|poster|preview)$/i

function fileName(item, i, { asPng = false } = {}) {
  const fallback = item.type === 'video' ? `video-${i + 1}` : `foto-${i + 1}`
  let raw = item.alt || item.caption || ''
  let base = String(raw).replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]+/g, '').trim()
  base = base.replace(/\.(jpe?g|png|webp|gif|mp4|mov|webm)$/i, '')
  if (!base || GENERIC_STEM.test(base)) base = fallback

  if (item.type === 'video') {
    const url = item.url || item.src || ''
    const extMatch = url.match(/\.(mp4|mov|webm)(\?|$)/i)
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.mp4'
    return `${base}${ext}`
  }
  return `${base}${asPng ? '.png' : '.webp'}`
}

function isProbablyMobile() {
  if (typeof navigator === 'undefined') return false
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1
}

/** Fotos → API PNG. Videos → proxy API (evita CORS de R2 en el celular). */
function downloadUrlFor(item, index = 0) {
  const pathOrUrl = item.url || item.src || ''
  const api = getApiBaseUrl()
  if (item.type === 'video') {
    const params = new URLSearchParams({ url: pathOrUrl })
    const name = fileName(item, index)
    if (name) params.set('filename', name)
    return `${api}/download/file?${params.toString()}`
  }
  const params = new URLSearchParams({ url: pathOrUrl })
  const stem = fileName(item, index, { asPng: true }).replace(/\.png$/i, '')
  if (stem) params.set('filename', stem)
  return `${api}/download?${params.toString()}`
}

/** Descarga por URL: el navegador streamea al toque (foto o video). */
function triggerUrlDownload(url, name) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function saveOne(item, index) {
  const name = fileName(item, index, { asPng: item.type !== 'video' })
  triggerUrlDownload(downloadUrlFor(item, index), name)
  return 'download'
}

function clamp(n, min, max) {
  return Math.min(Math.max(min, n), max)
}

/**
 * Galería del evento (estilo álbum profesional):
 * 1) Se abre en CUADRÍCULA ordenada de miniaturas, con los sets del evento
 *    (columna lateral en PC, pestañas deslizables en celular).
 * 2) Al tocar una miniatura se abre el VISOR de esa foto (deslizar / flechas).
 * 3) "Seleccionar" para bajar varias. Masivo sin ZIP: cola secuencial;
 *    en móvil pide un toque por archivo porque Chrome/Safari bloquean
 *    varias descargas automáticas.
 *
 * `sets` es opcional: [{ id, title, items }]. Sin sets, usa `items` como un solo set.
 */
export default function MediaGalleryPicker({
  open,
  items = [],
  sets: setsProp,
  initialSet = 0,
  initialIndex = 0,
  startInSelect = false,
  title = 'Galería',
  subtitle,
  tema = 'noche',
  onClose,
}) {
  const sets = useMemo(() => {
    const base = setsProp?.length ? setsProp : [{ id: 'unico', title: 'Fotos', items }]
    return base
      .map((s, i) => ({
        id: s.id ?? i,
        title: s.title || `Set ${i + 1}`,
        items: (s.items || []).filter((it) => it.url || it.src),
      }))
      .filter((s) => s.items.length)
  }, [setsProp, items])

  const [setIdx, setSetIdx] = useState(0)
  const list = sets[setIdx]?.items || []
  const [viewer, setViewer] = useState(null) // índice abierto en el visor, o null
  const [highlight, setHighlight] = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [selectMode, setSelectMode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [queue, setQueue] = useState(null) // { indexes, cursor, ok, fail }
  const scrollRef = useRef(null)
  const chipsRef = useRef(null)
  const swipeRef = useRef(null)

  // Al abrir: set del carrusel que tocaron, cuadrícula arriba y la foto tocada resaltada.
  useEffect(() => {
    if (!open) return undefined
    const s = clamp(initialSet, 0, Math.max(0, sets.length - 1))
    const idx = clamp(initialIndex, 0, Math.max(0, (sets[s]?.items.length || 1) - 1))
    setSetIdx(s)
    setViewer(null)
    setSelected(new Set())
    setSelectMode(Boolean(startInSelect))
    setBusy(false)
    setQueue(null)
    setHighlight(initialIndex > 0 ? idx : null)
    const raf = requestAnimationFrame(() => {
      const cell = scrollRef.current?.querySelector(`[data-i="${idx}"]`)
      if (cell && initialIndex > 0) cell.scrollIntoView({ block: 'center' })
    })
    const t = setTimeout(() => setHighlight(null), 1800)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSet, initialIndex, startInSelect])

  useEffect(() => {
    if (!open) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.body.classList.add('eca-gallery-open')
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (queue) setQueue(null)
        else if (viewer != null) setViewer(null)
        else if (selectMode) {
          setSelectMode(false)
          setSelected(new Set())
        } else onClose?.()
        return
      }
      if (viewer == null || queue) return
      if (e.key === 'ArrowLeft') setViewer((p) => Math.max(0, p - 1))
      if (e.key === 'ArrowRight') setViewer((p) => Math.min(list.length - 1, p + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.body.classList.remove('eca-gallery-open')
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, selectMode, viewer, list.length, queue])

  // Pestaña activa siempre visible en el carril del celular.
  useEffect(() => {
    const chip = chipsRef.current?.querySelector('[aria-pressed="true"]')
    chip?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [setIdx])

  if (!open || !sets.length) return null

  const total = sets.reduce((n, s) => n + s.items.length, 0)
  const cover = sets[0].items[0]

  const changeSet = (i) => {
    if (i === setIdx) return
    setSetIdx(i)
    setSelected(new Set())
    setViewer(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const toggle = (i) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
  }

  const selectAll = () => setSelected(new Set(list.map((_, i) => i)))
  const clearSel = () => setSelected(new Set())

  const finishQueue = (ok, fail) => {
    setQueue(null)
    setBusy(false)
    if (ok && !fail) {
      toast.success(ok === 1 ? 'Descarga lista' : `${ok} archivos descargados`)
    } else if (ok && fail) {
      toast.success(`${ok} ok · ${fail} no se pudieron`)
    } else {
      toast.error('No se pudo descargar. Prueba de nuevo o una por una.')
    }
  }

  /** Desktop / poca cantidad: baja sola con pausa. Móvil o muchas: cola con toque. */
  const downloadIndexes = async (indexes) => {
    if (!indexes.length) {
      toast.error('Selecciona al menos una')
      return
    }
    const mobile = isProbablyMobile()
    if (mobile && indexes.length > 1) {
      setBusy(true)
      setQueue({ indexes, cursor: 0, ok: 0, fail: 0 })
      return
    }
    setBusy(true)
    let ok = 0
    let fail = 0
    try {
      for (let n = 0; n < indexes.length; n += 1) {
        const i = indexes[n]
        try {
          saveOne(list[i], i)
          ok += 1
        } catch {
          fail += 1
        }
        if (n < indexes.length - 1) {
          await new Promise((r) => setTimeout(r, mobile ? 1400 : 700))
        }
      }
    } finally {
      finishQueue(ok, fail)
    }
  }

  const downloadQueueNext = () => {
    if (!queue) return
    const { indexes, cursor, ok, fail } = queue
    if (cursor >= indexes.length) {
      finishQueue(ok, fail)
      return
    }
    const i = indexes[cursor]
    let nextOk = ok
    let nextFail = fail
    try {
      saveOne(list[i], i)
      nextOk += 1
    } catch {
      nextFail += 1
      toast.error(`Falló ${cursor + 1}/${indexes.length}`)
    }
    const nextCursor = cursor + 1
    if (nextCursor >= indexes.length) {
      finishQueue(nextOk, nextFail)
      return
    }
    setQueue({ indexes, cursor: nextCursor, ok: nextOk, fail: nextFail })
    setBusy(true)
  }

  const current = viewer != null ? list[viewer] : null
  const queueActive = Boolean(queue)
  const queueItem = queueActive ? list[queue.indexes[queue.cursor]] : null
  const go = (d) => setViewer((p) => clamp(p + d, 0, list.length - 1))

  return (
    <AnimatePresence>
      <motion.div
        className="mg"
        data-tema={tema}
        role="dialog"
        aria-modal="true"
        aria-label={`Galería de ${title}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Columna lateral (PC/tablet): portada, evento y sets */}
        <aside className="mg-lado">
          <div className="mg-portada">
            <img src={itemThumb(cover)} alt="" />
          </div>
          <div className="mg-evento">
            <h2>{title}</h2>
            <p>
              {subtitle ? `${subtitle} · ` : ''}
              {total} {total === 1 ? 'archivo' : 'archivos'}
            </p>
          </div>
          <p className="mg-rotulo">Fotos del evento</p>
          <nav className="mg-sets" aria-label="Sets">
            {sets.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={i === setIdx}
                onClick={() => changeSet(i)}
              >
                <span>{s.title}</span>
                <span className="mg-num">{s.items.length}</span>
              </button>
            ))}
          </nav>
          <p className="mg-firma">ECA MID · eca360.com.mx</p>
        </aside>

        <section className="mg-main">
          <header className="mg-barra">
            <button type="button" className="mg-icono" onClick={onClose} aria-label="Cerrar galería">
              <X size={20} />
            </button>
            <div className="mg-barra-txt">
              <p className="mg-barra-evento">{title}</p>
              <h3>
                {selectMode ? (
                  `${selected.size} ${selected.size === 1 ? 'seleccionada' : 'seleccionadas'}`
                ) : (
                  <>
                    {sets[setIdx].title} <span>({list.length})</span>
                  </>
                )}
              </h3>
            </div>
            <button
              type="button"
              className="mg-btn-linea"
              onClick={() => {
                setSelectMode((v) => !v)
                if (selectMode) clearSel()
              }}
            >
              {selectMode ? 'Cancelar' : 'Seleccionar'}
            </button>
          </header>

          {sets.length > 1 && (
            <nav className="mg-chips" ref={chipsRef} aria-label="Sets">
              {sets.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={i === setIdx}
                  onClick={() => changeSet(i)}
                >
                  {s.title} <span>{s.items.length}</span>
                </button>
              ))}
            </nav>
          )}

          <div className="mg-scroll" ref={scrollRef}>
            <div className="mg-grid">
              {list.map((item, i) => {
                const on = selectMode && selected.has(i)
                return (
                  <button
                    key={`${itemSrc(item)}-${i}`}
                    type="button"
                    data-i={i}
                    className={`mg-celda${on ? ' is-on' : ''}${highlight === i ? ' is-flash' : ''}`}
                    onClick={() => (selectMode ? toggle(i) : setViewer(i))}
                    aria-label={`${item.type === 'video' ? 'Video' : 'Foto'} ${i + 1}`}
                  >
                    <img
                      src={itemThumb(item)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      onLoad={(e) => {
                        // Tiras y fotos verticales: se ven completas, sin recorte.
                        const { naturalWidth: w, naturalHeight: h } = e.currentTarget
                        if (h > w * 1.25) e.currentTarget.parentElement?.classList.add('is-alta')
                      }}
                    />
                    {item.type === 'video' && (
                      <span className="mg-play">
                        <Play size={12} fill="currentColor" />
                      </span>
                    )}
                    {selectMode && (
                      <span className="mg-check">{on ? <Check size={14} strokeWidth={3} /> : null}</span>
                    )}
                  </button>
                )
              })}
            </div>
            <p className="mg-fin">
              {list.length} {list.length === 1 ? 'archivo' : 'archivos'} · Toca una foto para verla en grande
            </p>
          </div>

          {selectMode && (
            <footer className="mg-acciones">
              <div>
                <button type="button" className="mg-btn-suave" onClick={selectAll}>
                  Todas
                </button>
                <button type="button" className="mg-btn-suave" onClick={clearSel}>
                  Ninguna
                </button>
              </div>
              <button
                type="button"
                className="mg-btn-rubi"
                disabled={Boolean(busy) || selected.size === 0}
                onClick={() => downloadIndexes([...selected].sort((a, b) => a - b))}
              >
                <Download size={16} />
                {busy && !queue ? 'Preparando…' : `Descargar (${selected.size})`}
              </button>
            </footer>
          )}
        </section>

        {/* Visor de una foto */}
        <AnimatePresence>
          {current && (
            <motion.div
              className="mg-visor"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <header className="mg-visor-barra">
                <button
                  type="button"
                  className="mg-icono"
                  onClick={() => setViewer(null)}
                  aria-label="Volver a la galería"
                >
                  <ArrowLeft size={20} />
                </button>
                <p>
                  {viewer + 1} <span>/ {list.length}</span>
                </p>
                <button
                  type="button"
                  className="mg-btn-rubi"
                  disabled={Boolean(busy)}
                  onClick={() => downloadIndexes([viewer])}
                >
                  <Download size={16} /> Descargar
                </button>
              </header>
              <div
                className="mg-escena"
                onPointerDown={(e) => {
                  if (e.button != null && e.button !== 0) return
                  swipeRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
                }}
                onPointerUp={(e) => {
                  const start = swipeRef.current
                  swipeRef.current = null
                  if (!start || start.id !== e.pointerId) return
                  const dx = e.clientX - start.x
                  const dy = e.clientY - start.y
                  if (dy > 90 && Math.abs(dy) > Math.abs(dx)) {
                    setViewer(null)
                    return
                  }
                  if (Math.abs(dx) < 48) return
                  go(dx < 0 ? 1 : -1)
                }}
              >
                <button
                  type="button"
                  className="mg-flecha mg-flecha-izq"
                  onClick={() => go(-1)}
                  disabled={viewer === 0}
                  aria-label="Anterior"
                >
                  <ChevronLeft size={22} />
                </button>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${itemSrc(current)}-${viewer}`}
                    className="mg-medio"
                    initial={{ opacity: 0, scale: 0.985 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                  >
                    {current.type === 'video' ? (
                      <video
                        src={itemSrc(current)}
                        poster={current.poster ? mediaUrl(current.poster) : undefined}
                        controls
                        playsInline
                      />
                    ) : (
                      <img src={itemSrc(current)} alt={current.alt || ''} draggable={false} />
                    )}
                  </motion.div>
                </AnimatePresence>
                <button
                  type="button"
                  className="mg-flecha mg-flecha-der"
                  onClick={() => go(1)}
                  disabled={viewer === list.length - 1}
                  aria-label="Siguiente"
                >
                  <ChevronRight size={22} />
                </button>
              </div>
              <p className="mg-visor-pie">
                {sets[setIdx].title} · Desliza para ver más
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cola móvil: un toque = un gesto de usuario → el navegador permite la descarga */}
        {queueActive && (
          <div className="mg-cola">
            <div className="mg-cola-caja">
              <p className="mg-rotulo">
                {queue.cursor + 1} de {queue.indexes.length}
              </p>
              <h4>{queueItem?.type === 'video' ? 'Video listo para guardar' : 'Foto lista para guardar'}</h4>
              <p className="mg-cola-txt">Ve guardando uno por uno.</p>
              {queueItem && (
                <div className="mg-cola-img">
                  <img src={itemThumb(queueItem)} alt="" />
                </div>
              )}
              <button type="button" className="mg-btn-rubi mg-ancho" onClick={downloadQueueNext}>
                <Download size={16} />
                {queue.cursor === 0 ? 'Guardar esta' : 'Guardar siguiente'}
              </button>
              <button
                type="button"
                className="mg-cola-cancelar"
                onClick={() => finishQueue(queue.ok, queue.fail + (queue.indexes.length - queue.cursor))}
              >
                Cancelar cola
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
