import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, UserRound } from 'lucide-react'
import { commentsApi, eventoUrl } from '../../services/api'
import StarRating from './StarRating'
import { CONTACTO } from '../../lib/landingData'

/**
 * Opiniones de la portada.
 * - Todas las reseñas aprobadas de todos los eventos, sin filtrar por estrellas.
 * - Orden (lo hace el servidor): primero las que traen comentario, después las que solo tienen
 *   estrellas; dentro de cada grupo, de la más reciente a la más antigua.
 * - Dos filas en movimiento con las 20 primeras. Se detienen al tocarlas o pasar el mouse y se
 *   deslizan con el dedo. Sin animación si el teléfono tiene "reducir movimiento".
 * - "Ver las N reseñas" abre la lista completa de 10 en 10. N lo da el servidor, así que las
 *   nuevas aparecen solas.
 *
 * Velocidad: antes se pintaban 120 tarjetas (30 reseñas × 4 copias). Ahora son 40 en las filas
 * y la lista solo existe cuando se abre.
 */

const POR_PARTE = 10
const EN_FILAS = 20
const SIN_TEXTO = new Set(['', '—', '-', '–'])
const tieneTexto = (c) => !SIN_TEXTO.has(String(c.content || '').trim())

function Tarjeta({ c, completa = false }) {
  const texto = tieneTexto(c)
  const cuerpo = (
    <>
      <div className="comentario-marca__cabeza">
        <span className="comentario-marca__icono" aria-hidden>
          <UserRound size={18} strokeWidth={1.75} />
        </span>
        <div>
          <strong>{c.name}</strong>
          {c.event_title ? <span>{c.event_title}</span> : null}
        </div>
      </div>
      <StarRating value={c.rating ?? 5} size={14} className="comentario-marca__stars" />
      {/* El texto va tal cual lo escribió el cliente; si no escribió nada, no se pone guion */}
      {texto ? <blockquote className={completa ? 'completa' : undefined}>{c.content}</blockquote> : null}
    </>
  )
  const clase = `comentario-marca${texto ? '' : ' comentario-marca--estrellas'}`
  if (!c.event_slug) return <figure className={clase}>{cuerpo}</figure>
  return (
    <a className={clase} href={eventoUrl(c.event_slug)} target="_blank" rel="noopener noreferrer" draggable={false}>
      {cuerpo}
    </a>
  )
}

/**
 * Fila que avanza sola y también se desliza con el dedo (es un carrusel normal del navegador).
 * Solo se mueve mientras está en pantalla.
 */
function Fila({ items, reverse = false, velocidad = 26 }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !items.length) return undefined
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined

    let raf = 0
    let antes = 0
    let pos = null
    let pausa = false
    let reanudar = 0

    // Largo exacto de una copia (incluye el espacio entre copias) para que la vuelta no brinque
    const mitad = () => {
      const [a, b] = el.children
      return a && b ? b.offsetLeft - a.offsetLeft : 0
    }
    const paso = (t) => {
      raf = requestAnimationFrame(paso)
      const dt = antes ? Math.min(64, t - antes) : 0
      antes = t
      if (pausa) return
      const m = mitad()
      if (!m) return
      if (pos === null) pos = reverse ? m : el.scrollLeft
      pos += ((reverse ? -1 : 1) * velocidad * dt) / 1000
      if (pos >= m) pos -= m
      if (pos <= 0) pos += m
      el.scrollLeft = pos
    }
    const iniciar = () => {
      if (!raf) {
        antes = 0
        raf = requestAnimationFrame(paso)
      }
    }
    const parar = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const detener = () => {
      pausa = true
      clearTimeout(reanudar)
    }
    const seguir = () => {
      clearTimeout(reanudar)
      reanudar = setTimeout(() => {
        pos = el.scrollLeft
        pausa = false
      }, 1800)
    }
    // Si la persona desliza hasta una orilla, se acomoda para que la fila no termine nunca
    const alDeslizar = () => {
      if (!pausa) return
      const m = mitad()
      if (el.scrollLeft < 4) el.scrollLeft += m
      else if (el.scrollLeft > m * 1.5) el.scrollLeft -= m
    }

    const io = new IntersectionObserver((es) => (es.some((e) => e.isIntersecting) ? iniciar() : parar()))
    io.observe(el)
    el.addEventListener('pointerenter', detener)
    el.addEventListener('pointerleave', seguir)
    el.addEventListener('touchstart', detener, { passive: true })
    el.addEventListener('touchend', seguir, { passive: true })
    el.addEventListener('focusin', detener)
    el.addEventListener('focusout', seguir)
    el.addEventListener('scroll', alDeslizar, { passive: true })
    return () => {
      parar()
      clearTimeout(reanudar)
      io.disconnect()
      el.removeEventListener('pointerenter', detener)
      el.removeEventListener('pointerleave', seguir)
      el.removeEventListener('touchstart', detener)
      el.removeEventListener('touchend', seguir)
      el.removeEventListener('focusin', detener)
      el.removeEventListener('focusout', seguir)
      el.removeEventListener('scroll', alDeslizar)
    }
  }, [items, reverse, velocidad])

  // Dos copias seguidas para que la vuelta no se note
  return (
    <div className="voces-fila" ref={ref}>
      {[0, 1].map((copia) => (
        <div className="voces-fila__pista" key={copia} aria-hidden={copia === 1 || undefined}>
          {items.map((c) => (
            <Tarjeta key={`${copia}-${c.id}`} c={c} />
          ))}
        </div>
      ))}
    </div>
  )
}

function ListaCompleta({ total }) {
  const [items, setItems] = useState([])
  const [hayMas, setHayMas] = useState(true)
  const [cargando, setCargando] = useState(false)

  const traer = useCallback(async (desde) => {
    setCargando(true)
    try {
      const { data } = await commentsApi.public({ offset: desde, limit: POR_PARTE })
      setItems((prev) => (desde === 0 ? data.items : [...prev, ...data.items]))
      setHayMas(data.has_more)
    } catch {
      setHayMas(false)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    traer(0)
  }, [traer])

  const quedan = Math.max(0, total - items.length)
  const primeraSinTexto = items.findIndex((c) => !tieneTexto(c))

  return (
    <div className="resenas-lista" id="todas-las-resenas">
      <p className="resenas-lista__cuenta" aria-live="polite">
        Mostrando {items.length} de {total} reseñas
      </p>
      <div className="resenas-lista__grid">
        {items.map((c, i) => (
          <div key={c.id} className="resenas-lista__item">
            {i === primeraSinTexto ? <p className="resenas-lista__grupo">Calificaron con estrellas</p> : null}
            <Tarjeta c={c} completa />
          </div>
        ))}
      </div>
      {hayMas ? (
        <button
          type="button"
          className="btn btn-linea resenas-lista__mas"
          disabled={cargando}
          onClick={() => traer(items.length)}
        >
          {cargando ? 'Cargando…' : `Ver ${Math.min(POR_PARTE, quedan)} más`}
        </button>
      ) : null}
    </div>
  )
}

export default function CommentsMarquee() {
  const [resumen, setResumen] = useState(null)
  const [abierta, setAbierta] = useState(false)

  useEffect(() => {
    commentsApi
      .public({ offset: 0, limit: EN_FILAS })
      .then(({ data }) => setResumen(data))
      .catch(() => setResumen({ items: [], total: 0 }))
  }, [])

  const items = resumen?.items || []
  const mitad = Math.ceil(items.length / 2)
  const filaA = items.slice(0, mitad)
  const filaB = items.slice(mitad)
  const total = resumen?.total || 0

  // La sección siempre se muestra: el menú lleva aquí (#opiniones).
  return (
    <section id="opiniones" className="voces-marquee" aria-label="Lo que opinan de ECA">
      <div className="envoltura">
        <div className="cabecera">
          <div>
            <span className="eyebrow">Opiniones</span>
            <h2>Lo que opinan de ECA</h2>
            <p className="cabecera-texto">
              Familias, novias, quinceañeras y empresas que ya vivieron la experiencia nos cuentan cómo
              les fue.
            </p>
            {total ? (
              <p className="voces-resumen">
                <StarRating value={Math.round(resumen.promedio || 5)} size={16} className="comentario-marca__stars" />
                {/* Promedio calculado con todas las reseñas reales */}
                <b>{resumen.promedio?.toFixed(1)} de 5</b>
                <span>· {total} reseñas de eventos reales</span>
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {items.length ? (
        <div className="voces-marquee__rails">
          <Fila items={filaA} />
          {filaB.length ? <Fila items={filaB} reverse /> : null}
          <div className="voces-marquee__fade voces-marquee__fade--izq" aria-hidden />
          <div className="voces-marquee__fade voces-marquee__fade--der" aria-hidden />
        </div>
      ) : null}

      <div className="envoltura voces-acciones">
        {total ? (
          <button
            type="button"
            className="btn btn-principal"
            aria-expanded={abierta}
            aria-controls="todas-las-resenas"
            onClick={() => setAbierta((v) => !v)}
          >
            {abierta ? 'Ocultar reseñas' : `Ver las ${total} reseñas`}
            <ChevronDown size={18} aria-hidden className={abierta ? 'girado' : undefined} />
          </button>
        ) : null}
        <a className="enlace-suave" href={CONTACTO.resenasFacebook} target="_blank" rel="noopener noreferrer">
          También en Facebook →
        </a>
      </div>

      {abierta ? (
        <div className="envoltura">
          <ListaCompleta total={total} />
        </div>
      ) : null}
    </section>
  )
}
