import { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

/**
 * Dibuja todas las páginas de un PDF a lo ancho del contenedor.
 * `renderOverlay(pageNumber)` pinta encima de cada página (capa absoluta del mismo tamaño).
 * Las coordenadas de los campos son fracciones (0–1) de la página visible.
 */
export default function PdfPages({ data, renderOverlay, onLoaded, className = '' }) {
  const wrapRef = useRef(null)
  const [doc, setDoc] = useState(null)
  const [width, setWidth] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!data) return
    let cancelled = false
    let loaded = null
    setError('')
    // pdf.js transfiere el buffer al worker: pasamos una copia
    const task = pdfjsLib.getDocument({ data: new Uint8Array(data).slice() })
    task.promise
      .then((pdf) => {
        loaded = pdf
        if (cancelled) return pdf.destroy()
        setDoc(pdf)
        onLoaded?.(pdf.numPages)
      })
      .catch(() => !cancelled && setError('No se pudo abrir el PDF'))
    return () => {
      cancelled = true
      task.destroy()
      loaded?.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width)
      setWidth((prev) => (Math.abs(prev - w) > 8 ? w : prev))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={wrapRef} className={`w-full ${className}`}>
      {error && <p className="py-10 text-center text-sm text-brand">{error}</p>}
      {!doc && !error && <div className="skeleton aspect-[8.5/11] w-full" />}
      {doc &&
        width > 0 &&
        Array.from({ length: doc.numPages }, (_, i) => (
          <PdfPage key={i} doc={doc} pageNumber={i + 1} width={width} renderOverlay={renderOverlay} />
        ))}
    </div>
  )
}

function PdfPage({ doc, pageNumber, width, renderOverlay }) {
  const canvasRef = useRef(null)
  const [ratio, setRatio] = useState(11 / 8.5)

  useEffect(() => {
    let cancelled = false
    let renderTask = null
    doc.getPage(pageNumber).then((page) => {
      if (cancelled) return
      const base = page.getViewport({ scale: 1 })
      setRatio(base.height / base.width)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const viewport = page.getViewport({ scale: (width / base.width) * dpr })
      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport })
      renderTask.promise.catch(() => {})
    })
    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [doc, pageNumber, width])

  return (
    <div className="relative mb-4 bg-white shadow-sm ring-1 ring-black/5" style={{ width, height: width * ratio }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0" data-page={pageNumber}>
        {renderOverlay?.(pageNumber)}
      </div>
    </div>
  )
}
