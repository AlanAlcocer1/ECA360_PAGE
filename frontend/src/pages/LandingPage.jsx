import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Building2,
  Camera,
  Check,
  Clock,
  CreditCard,
  Download,
  MapPin,
  MessageSquareQuote,
  Quote,
  Search,
  Star,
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

/* ---------- Paquetes: pestañas + tarjetas con foto (sin precios) ---------- */
function Paquetes() {
  const [grupoId, setGrupoId] = useState(GRUPOS_PAQUETES[0].id)
  const tabsRef = useRef(null)
  const grupo = GRUPOS_PAQUETES.find((g) => g.id === grupoId)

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

        <div className="pq-tabs" role="tablist" ref={tabsRef} onKeyDown={onKeyTabs}>
          {GRUPOS_PAQUETES.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              className="pq-tab"
              aria-selected={g.id === grupoId}
              onClick={() => setGrupoId(g.id)}
            >
              {g.nombre}
              <small>{g.sub}</small>
            </button>
          ))}
        </div>

        <div className={`pq-cards${grupo.paquetes.length === 1 ? ' uno' : ''}`} role="tabpanel">
          {grupo.paquetes.map((p) => (
            <article className="pq-card" key={p.nombre}>
              <div className="pq-foto">
                <img src={p.foto} alt={`Paquete ${p.nombre} de ECA`} loading="lazy" />
                {p.sello ? <span className="pq-sello">{p.sello}</span> : null}
              </div>
              <div className="pq-cuerpo">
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
                  Cotizar {p.nombre}
                </a>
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
            </article>
          ))}
        </div>

        <div className="pq-guia">
          <h3>¿No sabes cuál elegir?</h3>
          <button type="button" onClick={() => irA('fotos')}>
            <b>Quiero fotos impresas</b>
            <span>Para que tus invitados se lleven su recuerdo en la mano: cabina de fotos.</span>
          </button>
          <button type="button" onClick={() => irA('360')}>
            <b>Quiero videos en cámara lenta</b>
            <span>Para compartir en redes al instante: Plataforma 360.</span>
          </button>
          <button type="button" onClick={() => irA('estelar')}>
            <b>Quiero las dos</b>
            <span>Cabina de fotos y 360 funcionando al mismo tiempo: Estelar.</span>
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

  const redes = [
    ...SOCIAL_LINKS.map((s) => ({ ...s, icon: <SocialIcon id={s.id} size={20} /> })),
    { id: 'descargas', label: 'Descarga tus fotos', href: CONTACTO.descargas, icon: <Download size={20} /> },
  ]

  return (
    <footer className={`final${visto ? ' visto' : ''}`} id="redes" ref={ref}>
      <div className="envoltura final-in">
        <div className="orbita" aria-hidden>
          <span className="anillo a1" />
          <span className="anillo a2" />
          <span className="anillo a3" />
          <span className="punto p1" />
          <span className="punto p2" />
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

  useEffect(() => {
    eventsApi
      .muralPhotos({ limit: 16, per_event: 4 })
      .then(({ data }) => setMuroPhotos(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const id = window.location.hash.replace(/^#/, '')
    if (!id) return
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
    return () => window.clearTimeout(t)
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
    <div className="landing-galeria">
      <header className="menu">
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
              Lo que opinan de ECA
            </a>
          </nav>
        </div>
      </header>

      <section className="portada" id="inicio">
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
          <span className="saludo">Hola</span>
          <span className="eyebrow">Cabina de fotos · Plataforma 360</span>
          <h1>
            ¿Te imaginas esta noche <em>en tu evento?</em>
          </h1>
          <p>
            Fotos impresas al instante y videos 360 en cámara lenta para XV años, bodas y celebraciones
            en Mérida y todo Yucatán.
          </p>
          <div className="acciones">
            <a className="btn btn-principal" href={waUrl()} target="_blank" rel="noopener noreferrer">
              Quiero algo así
            </a>
            <a className="btn btn-linea" href="#eventos">
              Ver eventos
            </a>
          </div>
          <a className="chip-opina" href="#opiniones">
            <span className="chip-opina__ic">
              <Quote size={15} aria-hidden />
            </span>
            <span>
              <b>Mira lo que opinan de ECA</b> · <i>Ver reseñas →</i>
            </span>
          </a>
        </div>
      </section>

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
          <EventsBrowse tone="dark" />
        </div>
      </section>

      <CommentsMarquee />

      <Paquetes />

      <Ayuda />

      <Final />

      <SocialsModal open={redesOpen} onClose={closeRedes} />
    </div>
  )
}
