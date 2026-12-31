import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Clock,
  CreditCard,
  MapPin,
  Menu,
  MessageSquareQuote,
  Rotate3d,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import { useSeo } from '../hooks/useSeo'
import { eventsApi, mediaUrl } from '../services/api'
import { useSiteSettings } from '../context/SiteSettingsContext'
import EventsBrowse from '../components/events/EventsBrowse'
import CommentsMarquee from '../components/comments/CommentsMarquee'
import SocialsModal from '../components/social/SocialsModal'
import { SocialIcon } from '../components/social/SocialIcon'
import { SOCIAL_LINKS } from '../lib/socials'
import {
  CONTACTO,
  EVENTOS_MUESTRA,
  FAQ,
  FAQ_TEMAS,
  FAQ_TOP,
  GRUPOS_PAQUETES,
  waUrl,
} from '../lib/landingData'
import './landing.css'

function FotoCuadro({ src, fullSrc, aviso, eager = false }) {
  if (!src) return <div className="muestra-foto">{aviso}</div>
  return (
    <img
      className="foto"
      src={src}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : 'auto'}
      onError={(e) => {
        if (fullSrc && e.currentTarget.src !== fullSrc) e.currentTarget.src = fullSrc
      }}
    />
  )
}

/**
 * Lleva a una sección (#id) y llega exacto aunque arriba se sigan cargando cosas
 * (imágenes diferidas, eventos, opiniones). Si el destino se mueve mientras bajamos,
 * se vuelve a apuntar; si la persona toca o desliza, se cancela.
 */
/** Menú de arriba en celular: 'A' logo + ☰ · 'B' logo + enlaces cortos + ☰ · 'C' logo + ☰ y fila de accesos al bajar */
const MENU_MOVIL = 'A'

function irASeccion(id, { suave = true } = {}) {
  const el = document.getElementById(id)
  if (!el) return () => {}
  if (window.location.hash !== `#${id}`) window.history.replaceState(null, '', `#${id}`)

  const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const comportamiento = suave && !reducido ? 'smooth' : 'auto'
  const apuntar = (b = comportamiento) => el.scrollIntoView({ behavior: b, block: 'start' })
  const posicion = () => el.getBoundingClientRect().top + window.scrollY
  const margen = () => parseFloat(window.getComputedStyle(el).scrollMarginTop) || 0

  apuntar()
  let ultima = posicion()
  let activo = true

  const ro =
    'ResizeObserver' in window
      ? new ResizeObserver(() => {
          if (!activo) return
          const ahora = posicion()
          if (Math.abs(ahora - ultima) > 2) {
            ultima = ahora
            apuntar()
          }
        })
      : null
  ro?.observe(document.body)

  const ajusteFinal = () => {
    if (!activo) return
    if (Math.abs(el.getBoundingClientRect().top - margen()) > 3) apuntar('auto')
  }
  const cancelar = () => {
    activo = false
    ro?.disconnect()
    window.removeEventListener('wheel', cancelar)
    window.removeEventListener('touchstart', cancelar)
    window.removeEventListener('scrollend', alTerminar)
    window.clearTimeout(t1)
    window.clearTimeout(t2)
  }
  const alTerminar = () => ajusteFinal()
  window.addEventListener('wheel', cancelar, { passive: true })
  window.addEventListener('touchstart', cancelar, { passive: true })
  window.addEventListener('scrollend', alTerminar)
  const t1 = window.setTimeout(ajusteFinal, 1500)
  const t2 = window.setTimeout(() => {
    ajusteFinal()
    cancelar()
  }, 2800)
  return cancelar
}

function LogoMark({ className = '' }) {
  const { settings } = useSiteSettings()
  if (settings.logo_url) {
    return <img src={mediaUrl(settings.logo_url)} alt="ECA MID" className={className} />
  }
  return <span className={`marca-logo ${className}`}>ECA</span>
}

/** Pool del muro: thumbs de galería; fallback a muestra estática. */
function buildMuroPiezas(photos) {
  const fromGallery = (photos || [])
    .filter((p) => p.thumb_url || p.url)
    .map((p) => ({
      titulo: p.title || 'Evento',
      foto: mediaUrl(p.thumb_url || p.url),
      full: mediaUrl(p.url || p.thumb_url),
      muestra: false,
    }))

  const pool = fromGallery.length ? fromGallery : EVENTOS_MUESTRA
  const minNeeded = 12
  const piezas = []
  while (piezas.length < minNeeded) {
    piezas.push(...pool)
  }
  return piezas.slice(0, Math.max(minNeeded, Math.min(pool.length, 16)))
}

/* ---------- Paquetes: pestañas tipo botón + tarjetas con foto (sin precios) ----------
   En celular: las tarjetas van en carrusel horizontal (deslizar) y el detalle de cada
   paquete se abre con "Ver qué incluye", para no tener que bajar tanto. */
const ICONO_GRUPO = { fotos: Camera, llaveros: KeyRound, 360: Rotate3d, estelar: Sparkles }

function PaqueteCard({ p, grupo }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <article className={`pq-card${abierto ? ' abierto' : ''}`}>
      <div className="pq-foto">
        <img src={p.foto} alt={`Paquete ${p.nombre} de ECA`} loading="lazy" />
        {p.sello ? <span className="pq-sello">{p.sello}</span> : null}
      </div>
      <div className="pq-cuerpo">
        <div className="pq-cabeza">
          <span className="pq-serv">{grupo.nombre}</span>
          <h3>{p.nombre}</h3>
          <p className="pq-lema">{p.lema}</p>
          <span className="pq-dur">
            <Clock size={15} strokeWidth={2} aria-hidden />
            {p.duracion}
          </span>
          <a
            className="btn btn-principal pq-cot"
            href={waUrl(
              `Hola ECA, me interesa el paquete ${p.nombre} (${grupo.nombre}). ¿Me compartes los detalles para mi fecha?`,
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            Cotizar {p.corto || p.nombre}
          </a>
          <button
            type="button"
            className="pq-ver"
            aria-expanded={abierto}
            onClick={() => setAbierto((v) => !v)}
          >
            {abierto ? 'Ocultar detalles' : 'Ver qué incluye'}
            <ChevronDown size={16} aria-hidden />
          </button>
        </div>
        <div className="pq-detalle">
          <p className="pq-base">{p.base}</p>
          {p.listas.map((l, i) => (
            <div key={i}>
              {l.titulo ? <div className="pq-grupo">{l.titulo}</div> : <div style={{ height: 10 }} />}
              <ul>
                {l.items.map((it) => (
                  <li key={it}>
                    <Check size={16} strokeWidth={2.2} aria-hidden />
                    {/* Texto fijo propio (no viene de usuarios) */}
                    <span dangerouslySetInnerHTML={{ __html: it }} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </article>
  )
}

function Paquetes() {
  const [grupoId, setGrupoId] = useState(GRUPOS_PAQUETES[0].id)
  const [activa, setActiva] = useState(0)
  const tabsRef = useRef(null)
  const carruselRef = useRef(null)
  const grupo = GRUPOS_PAQUETES.find((g) => g.id === grupoId)
  const varios = grupo.paquetes.length > 1

  // Al cambiar de servicio, el carrusel vuelve al primer paquete
  useEffect(() => {
    carruselRef.current?.scrollTo({ left: 0 })
    setActiva(0)
  }, [grupoId])

  const paso = () => {
    const el = carruselRef.current
    const card = el?.querySelector('.pq-card')
    if (!el || !card) return 0
    const gap = parseFloat(window.getComputedStyle(el).columnGap) || 0
    return card.offsetWidth + gap
  }

  const onScrollCarrusel = () => {
    const el = carruselRef.current
    const w = paso()
    if (!el || !w) return
    setActiva(Math.min(grupo.paquetes.length - 1, Math.round(el.scrollLeft / w)))
  }

  const irATarjeta = (i) => {
    carruselRef.current?.scrollTo({ left: i * paso(), behavior: 'smooth' })
  }

  const irA = (id) => {
    setGrupoId(id)
    tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const onKeyTabs = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = GRUPOS_PAQUETES.findIndex((g) => g.id === grupoId)
    const n = GRUPOS_PAQUETES.length
    const sig = GRUPOS_PAQUETES[(i + (e.key === 'ArrowRight' ? 1 : -1) + n) % n]
    setGrupoId(sig.id)
  }

  return (
    <section id="paquetes" style={{ background: 'var(--obsidiana)' }}>
      <div className="envoltura">
        <div className="cabecera">
          <div>
            <span className="eyebrow">Paquetes</span>
            <h2>Elige tu experiencia</h2>
            <p className="cabecera-texto">
              Cada paquete se adapta a la temática de tu evento. Toca “Cotizar” y te respondemos por
              WhatsApp con los detalles para tu fecha.
            </p>
          </div>
        </div>

        <p className="pq-elige">Elige un servicio</p>
        <div className="pq-tabs" role="tablist" ref={tabsRef} onKeyDown={onKeyTabs}>
          {GRUPOS_PAQUETES.map((g) => {
            const Icono = ICONO_GRUPO[g.id] || Sparkles
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                className="pq-tab"
                aria-selected={g.id === grupoId}
                onClick={() => setGrupoId(g.id)}
              >
                <span className="pq-tab__ic">
                  <Icono size={20} strokeWidth={1.8} aria-hidden />
                </span>
                <span className="pq-tab__txt">
                  <b>{g.nombre}</b>
                  <small>{g.sub}</small>
                </span>
              </button>
            )
          })}
        </div>

        {varios ? (
          <p className="pq-desliza" aria-hidden>
            Desliza para ver los {grupo.paquetes.length} paquetes
            <ChevronRight size={15} />
          </p>
        ) : null}

        <div
          className={`pq-cards${varios ? '' : ' uno'}${grupo.paquetes.length === 2 ? ' dos' : ''}`}
          role="tabpanel"
          ref={carruselRef}
          onScroll={onScrollCarrusel}
        >
          {grupo.paquetes.map((p) => (
            <PaqueteCard key={`${grupo.id}-${p.nombre}`} p={p} grupo={grupo} />
          ))}
        </div>

        {varios ? (
          <div className="pq-puntos">
            {grupo.paquetes.map((p, i) => (
              <button
                key={p.nombre}
                type="button"
                className={i === activa ? 'activo' : ''}
                aria-label={`Ver paquete ${p.nombre}`}
                onClick={() => irATarjeta(i)}
              >
                <span>{p.nombre}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="pq-guia">
          <h3>¿No sabes cuál elegir?</h3>
          <button type="button" onClick={() => irA('fotos')}>
            <b>Quiero fotos impresas</b>
            <span>Para que tus invitados se lleven su recuerdo en la mano: cabina de fotos.</span>
          </button>
          <button type="button" onClick={() => irA('llaveros')}>
            <b>Quiero que se lleven un llavero</b>
            <span>Su foto convertida en llavero, uno por invitado: stand de llaveros + fotos.</span>
          </button>
          <button type="button" onClick={() => irA('360')}>
            <b>Quiero videos en cámara lenta</b>
            <span>Para compartir en redes al instante: Plataforma 360.</span>
          </button>
          <button type="button" onClick={() => irA('estelar')}>
            <b>Quiero todo</b>
            <span>Fotos y 360 al mismo tiempo (Estelar), o además los llaveros (Diamante).</span>
          </button>
        </div>
      </div>
    </section>
  )
}

/* ---------- Ayuda: preguntas frecuentes con buscador y temas ---------- */
const normalizar = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
const sinHtml = (s) => s.replace(/<[^>]+>/g, ' ')

const ICONO_TEMA = {
  top: Star,
  pago: CreditCard,
  lugar: MapPin,
  dia: Clock,
  fotos: Camera,
  emp: Building2,
}

const enTema = (f, tema) => (tema === 'top' ? FAQ_TOP.includes(f.pregunta) : f.tema === tema)

function Ayuda() {
  const [tema, setTema] = useState('top')
  const [q, setQ] = useState('')
  const [abierta, setAbierta] = useState(null)

  const visibles = useMemo(() => {
    const t = normalizar(q.trim())
    if (t) return FAQ.filter((f) => normalizar(`${f.pregunta} ${sinHtml(f.respuesta)}`).includes(t))
    return FAQ.filter((f) => enTema(f, tema))
  }, [tema, q])

  const elegirTema = (id) => {
    setTema(id)
    setQ('')
    setAbierta(null)
  }

  return (
    <section id="ayuda" style={{ background: 'var(--obsidiana-2)' }}>
      <div className="envoltura">
        <div className="ay-cab">
          <span className="eyebrow">Ayuda</span>
          <h2>¿Tienes dudas? Aquí te ayudamos</h2>
          <p>Encuentra tu respuesta en segundos.</p>
          <label className="ayuda-buscar">
            <Search size={16} aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Busca: apartar, espacio, factura…"
              aria-label="Buscar en preguntas frecuentes"
            />
          </label>
        </div>

        <div className="ay-temas" role="tablist" style={{ opacity: q ? 0.45 : 1 }}>
          {FAQ_TEMAS.map((t) => {
            const Icono = ICONO_TEMA[t.id]
            const n = FAQ.filter((f) => enTema(f, t.id)).length
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tema === t.id}
                onClick={() => elegirTema(t.id)}
              >
                <span className="ay-ic">
                  <Icono size={17} strokeWidth={1.8} aria-hidden />
                </span>
                <b>{t.nombre}</b>
                <small>
                  {n} {n === 1 ? 'pregunta' : 'preguntas'}
                </small>
              </button>
            )
          })}
        </div>

        <div className="ay-panel">
          <div className="faq">
            {visibles.map((f) => (
              <details
                key={f.pregunta}
                open={abierta === f.pregunta}
                onToggle={(e) => {
                  if (e.currentTarget.open) setAbierta(f.pregunta)
                  else if (abierta === f.pregunta) setAbierta(null)
                }}
              >
                <summary>{f.pregunta}</summary>
                {/* Texto fijo propio (no viene de usuarios) */}
                <div className="faq-resp" dangerouslySetInnerHTML={{ __html: f.respuesta }} />
              </details>
            ))}
            {visibles.length === 0 ? (
              <p className="faq-vacio">
                No encontramos esa pregunta. Escríbenos por WhatsApp y con gusto te ayudamos.
              </p>
            ) : null}
          </div>
          <aside className="ayuda-wa">
            <h3>¿No encontraste tu respuesta?</h3>
            <p>Escríbenos y te contestamos por WhatsApp.</p>
            <a
              className="btn btn-principal"
              href={waUrl('Hola ECA, tengo una duda sobre su servicio.')}
              target="_blank"
              rel="noopener noreferrer"
            >
              Escríbenos
            </a>
          </aside>
        </div>
      </div>
    </section>
  )
}

/* ---------- Final: cierre + redes con animación "órbita 360" ---------- */
function Final() {
  const ref = useRef(null)
  const [visto, setVisto] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      setVisto(true)
      return
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setVisto(true)
          io.disconnect()
        }
      },
      { threshold: 0.15 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const redes = SOCIAL_LINKS.map((s) => ({ ...s, icon: <SocialIcon id={s.id} size={20} /> }))

  return (
    <footer className={`final${visto ? ' visto' : ''}`} id="redes" ref={ref}>
      <div className="envoltura final-in">
        <div className="orbita" aria-hidden>
          <span className="anillo a1" />
          <span className="anillo a2" />
          <span className="anillo a3" />
          <span className="punto p1" />
          <span className="punto p2" />
          <span className="halo" />
          <LogoMark className="orbita-logo" />
        </div>
        <h2 className="rev">
          Momentos que se viven, <em>recuerdos que permanecen.</em>
        </h2>
        <div className="acciones rev">
          <a className="btn btn-principal" href={waUrl()} target="_blank" rel="noopener noreferrer">
            Cuéntanos sobre tu evento
          </a>
        </div>
        <p className="numero rev">WhatsApp {CONTACTO.whatsappVisible}</p>
        <div className="sigue rev">
          <span className="linea" />
          <span>Síguenos</span>
          <span className="linea" />
        </div>
        <div className="redes">
          {redes.map((r, i) => {
            const externo = !r.href.startsWith('/#') && !r.href.startsWith('#')
            return (
              <a
                key={r.id}
                className="red"
                href={r.href}
                aria-label={r.label}
                style={{ transitionDelay: visto ? `${0.25 + i * 0.09}s` : '0s' }}
                {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {r.icon}
                <span className="tip">{r.label}</span>
              </a>
            )
          })}
        </div>
        <nav className="final-links rev" aria-label="Secciones">
          <a href="#eventos">Eventos</a>
          <a href="#paquetes">Paquetes</a>
          <a href="#ayuda">Ayuda</a>
          <a href="#opiniones">Opiniones</a>
        </nav>
      </div>
    </footer>
  )
}

export default function LandingPage() {
  useSeo({
    title: 'ECA MID · Cabina de fotos y Plataforma 360 en Mérida',
    description:
      'Fotos impresas al instante y videos 360 en cámara lenta para XV años, bodas y celebraciones en Mérida y Yucatán.',
  })

  const [muroPhotos, setMuroPhotos] = useState([])
  const [redesOpen, setRedesOpen] = useState(false)
  const openRedes = useCallback(() => setRedesOpen(true), [])
  const closeRedes = useCallback(() => setRedesOpen(false), [])
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [conFondo, setConFondo] = useState(false)
  const [waFijo, setWaFijo] = useState(false)
  const [portadaVisible, setPortadaVisible] = useState(true)
  const accionesRef = useRef(null)
  const portadaRef = useRef(null)

  // Un solo vigilante barato (sin escuchar cada movimiento del scroll):
  // - botón fijo de WhatsApp cuando el de la portada ya salió de la pantalla
  // - el muro de fotos se detiene cuando la portada no se ve
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.target === accionesRef.current) setWaFijo(!e.isIntersecting && e.boundingClientRect.top < 0)
        if (e.target === portadaRef.current) setPortadaVisible(e.isIntersecting)
      }
    })
    if (accionesRef.current) io.observe(accionesRef.current)
    if (portadaRef.current) io.observe(portadaRef.current)
    return () => io.disconnect()
  }, [])

  // Menú fijo en celular: toma fondo al bajar
  useEffect(() => {
    const alBajar = () => setConFondo(window.scrollY > 40)
    alBajar()
    window.addEventListener('scroll', alBajar, { passive: true })
    return () => window.removeEventListener('scroll', alBajar)
  }, [])

  useEffect(() => {
    if (!menuAbierto) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuAbierto(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuAbierto])

  // Todos los enlaces internos (#seccion) llegan exacto, aunque haya carga diferida
  const onClickEnlace = useCallback((e) => {
    const a = e.target.closest?.('a[href^="#"]')
    if (!a) return
    const id = a.getAttribute('href').slice(1)
    if (!id || !document.getElementById(id)) return
    e.preventDefault()
    setMenuAbierto(false)
    irASeccion(id)
  }, [])

  useEffect(() => {
    eventsApi
      .muralPhotos({ limit: 16, per_event: 4 })
      .then(({ data }) => setMuroPhotos(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const id = window.location.hash.replace(/^#/, '')
    if (!id) return undefined
    let cancelar = () => {}
    const t = window.setTimeout(() => {
      cancelar = irASeccion(id)
    }, 80)
    return () => {
      window.clearTimeout(t)
      cancelar()
    }
  }, [])

  const muroPiezas = useMemo(() => buildMuroPiezas(muroPhotos), [muroPhotos])

  // 4 columnas × 4 fotos (+ clon para loop CSS)
  const muroColumnas = useMemo(
    () =>
      Array.from({ length: 4 }, (_, c) => {
        const piezas = Array.from({ length: 4 }, (_, i) => muroPiezas[(c * 2 + i) % muroPiezas.length])
        return [...piezas, ...piezas]
      }),
    [muroPiezas],
  )

  return (
    <div className="landing-galeria" onClick={onClickEnlace}>
      <header className={`menu menu--${MENU_MOVIL}${conFondo ? ' con-fondo' : ''}${menuAbierto ? ' abierto' : ''}`}>
        <div className="envoltura">
          <a className="marca" href="#inicio">
            <LogoMark />
            <span className="marca-nombre">ECA MID</span>
          </a>
          <nav aria-label="Secciones">
            <a className="nav-link" href="#eventos">Eventos</a>
            <a className="nav-link" href="#paquetes">Paquetes</a>
            <a className="nav-link" href="#ayuda">Ayuda</a>
            <button type="button" className="nav-btn nav-link" onClick={openRedes}>
              Redes
            </button>
            <a className="nav-opina" href="#opiniones">
              <MessageSquareQuote size={15} aria-hidden />
              <span className="nav-opina__largo">Lo que opinan de ECA</span>
              <span className="nav-opina__corto">Opiniones</span>
            </a>
            <button
              type="button"
              className="nav-hamb"
              aria-expanded={menuAbierto}
              aria-controls="menu-movil"
              aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
              onClick={() => setMenuAbierto((v) => !v)}
            >
              {menuAbierto ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
            </button>
          </nav>
        </div>
        {MENU_MOVIL === 'C' ? (
          <div className="menu-chips" inert={!conFondo || menuAbierto}>
            <a href="#eventos">Eventos</a>
            <a href="#paquetes">Paquetes</a>
            <a href="#opiniones">Opiniones</a>
            <a href="#ayuda">Ayuda</a>
            <button type="button" onClick={openRedes}>
              Redes
            </button>
          </div>
        ) : null}
        <div className="menu-movil" id="menu-movil" role="navigation" aria-label="Menú" inert={!menuAbierto}>
          <a href="#eventos">
            Eventos <ChevronRight size={18} aria-hidden />
          </a>
          <a href="#paquetes">
            Paquetes <ChevronRight size={18} aria-hidden />
          </a>
          <a href="#ayuda">
            Ayuda <ChevronRight size={18} aria-hidden />
          </a>
          <button
            type="button"
            onClick={() => {
              setMenuAbierto(false)
              openRedes()
            }}
          >
            Redes <ChevronRight size={18} aria-hidden />
          </button>
          <a href="#opiniones" className="menu-movil__opina">
            <MessageSquareQuote size={17} aria-hidden />
            Lo que opinan de ECA
          </a>
          <a
            className="btn btn-principal menu-movil__wa"
            href={waUrl()}
            target="_blank"
            rel="noopener noreferrer"
          >
            Cotiza por WhatsApp
          </a>
        </div>
      </header>
      {menuAbierto ? (
        <div className="menu-velo" aria-hidden onClick={() => setMenuAbierto(false)} />
      ) : null}

      <section className={`portada${portadaVisible ? '' : ' portada--quieta'}`} id="inicio" ref={portadaRef}>
        <div className="muro" aria-hidden="true">
          {muroColumnas.map((col, ci) => (
            <div className="columna" key={ci}>
              {col.map((e, i) => (
                <div className="cuadro" key={`${ci}-${i}-${e.titulo}`}>
                  <FotoCuadro src={e.foto} fullSrc={e.full} aviso={e.titulo} eager={ci < 2 && i < 2} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="envoltura">
          <span className="eyebrow">Cabina de fotos · Plataforma 360</span>
          <h1>
            ¿Te imaginas esta noche <em>en tu evento?</em>
          </h1>
          <p>
            Fotos impresas al instante y videos 360 en cámara lenta para XV años, bodas y celebraciones
            en Mérida y todo Yucatán.
          </p>
          <div className="acciones" ref={accionesRef}>
            <a className="btn btn-principal" href={waUrl()} target="_blank" rel="noopener noreferrer">
              Cotizar mi fecha por WhatsApp
            </a>
            <a className="enlace-suave" href="#eventos">
              Ver eventos reales →
            </a>
          </div>
        </div>
      </section>

      <main>
      <section id="eventos">
        <div className="envoltura">
          <div className="cabecera">
            <div>
              <span className="eyebrow">Eventos</span>
              <h2>Novedades y eventos reales</h2>
            </div>
            <a
              className="btn btn-linea"
              href={CONTACTO.instagram}
              target="_blank"
              rel="noopener noreferrer"
            >
              Más en Instagram
            </a>
          </div>
          <EventsBrowse tone="dark" pageSize={4} loadMode="button" />
        </div>
      </section>

      <CommentsMarquee />

      <Paquetes />

      <Ayuda />
      </main>

      <Final />

      {/* Celular: cotizar siempre a la mano, una vez que el botón de la portada ya no se ve */}
      <div className={`wa-fijo${waFijo && !menuAbierto ? ' visible' : ''}`} inert={!waFijo || menuAbierto}>
        <a className="btn btn-principal" href={waUrl()} target="_blank" rel="noopener noreferrer">
          Cotizar por WhatsApp
        </a>
      </div>

      <SocialsModal open={redesOpen} onClose={closeRedes} />
    </div>
  )
}
