/** Datos editables de la landing de presentación (Variante C · Galería). */

export const CONTACTO = {
  whatsapp: '5219992925021',
  whatsappVisible: '999 292 5021',
  mensajeWhatsapp: 'Hola ECA, me gustaría información para mi evento.',
  instagram: 'https://www.instagram.com/eca_mid/',
  facebook: 'https://www.facebook.com/profile.php?id=61576846621433',
  descargas: '/#eventos',
  resenasFacebook: 'https://www.facebook.com/profile.php?id=61576846621433&sk=reviews',
}

/** Paquetes (SIN precios: se cotiza por WhatsApp). Fotos en /public/landing/. */
const BASE_CABINA = [
  'Cabina inflable con cámara e iluminación',
  'Impresiones <b>ilimitadas</b> en tiras, al instante',
  'Plantilla personalizada a tu temática (la apruebas antes)',
  'Fotos digitales para descargar',
  'Accesorios: pelucas, lentes, sombreros',
  'Postes dorados',
  'Personal de ECA durante todo el evento',
]

const BASE_360 = [
  'Plataforma 360 con cámara profesional',
  'Videos 4K <b>ilimitados</b> de unos 30 segundos',
  'Cámara lenta, efectos y transiciones',
  'Plantilla de video personalizada (la apruebas antes)',
  'Iluminación y máquina de humo',
  'Accesorios y postes dorados',
  '<b>Descarga al instante</b> durante el evento',
]

export const GRUPOS_PAQUETES = [
  {
    id: 'fotos',
    nombre: 'Cabina de fotos',
    sub: 'Fotos impresas',
    paquetes: [
      {
        nombre: 'Standard',
        sello: 'Impresiones ilimitadas',
        foto: '/landing/paquete-standard.jpg',
        lema: 'Lo esencial para que cada invitado se lleve su foto impresa.',
        duracion: '2 horas',
        base: 'Incluye:',
        listas: [{ titulo: '', items: BASE_CABINA }],
      },
      {
        nombre: 'Plus',
        sello: 'Impresiones ilimitadas',
        foto: '/landing/paquete-plus.jpg',
        lema: 'Tus recuerdos se quedan contigo: en tiras magnéticas, en un álbum digital y en video.',
        duracion: '2 horas',
        base: 'Todo lo de Standard y:',
        listas: [
          {
            titulo: 'Recuerdos extra',
            items: [
              '<b>Tiras magnéticas</b> de todas las fotos impresas',
              'Álbum digital en PDF',
              'Video conmemorativo editado de tu evento',
            ],
          },
          { titulo: 'Entrega', items: ['Álbum y video por WhatsApp de 2 a 3 días después'] },
        ],
      },
      {
        nombre: 'Pro',
        sello: 'Impresiones ilimitadas',
        foto: '/landing/paquete-pro.jpg',
        lema: 'Un álbum físico con las fotos y los mensajes de tus invitados.',
        duracion: '2 horas',
        base: 'Todo lo de Standard y:',
        listas: [
          {
            titulo: 'Recuerdos extra',
            items: [
              '<b>Álbum físico de dedicatorias</b>',
              'Diseño personalizado del álbum',
              'Copia extra de cada foto para el álbum',
              'Plumas y apoyo del personal para las dedicatorias',
              'Tiras animadas',
            ],
          },
          { titulo: 'Entrega', items: ['El álbum te lo llevas al terminar el evento'] },
        ],
      },
    ],
  },
  {
    id: 'llaveros',
    nombre: 'Stand de llaveros',
    sub: 'Llaveros + fotos',
    paquetes: [
      {
        nombre: 'Stand de llaveros + Fotos',
        corto: 'Stand de llaveros',
        sello: 'Un llavero por invitado',
        foto: '/landing/paquete-llaveros.jpg',
        lema: 'Cada invitado se lleva su foto convertida en llavero, armado ahí mismo en el stand.',
        duracion: 'De 1 a 3 horas, según tus invitados',
        base: 'Incluye:',
        listas: [
          {
            titulo: 'Stand de llaveros',
            items: [
              '<b>Llaveros de acrílico de doble cara</b>: su foto de un lado y el diseño de tu evento del otro',
              'Un llavero por invitado, en paquetes de <b>50 a 200 invitados</b>',
              'Llaveros armados al momento en el stand',
            ],
          },
          {
            titulo: 'Cabina de fotos',
            items: [
              'Cabina inflable con cámara e iluminación',
              'Cada sesión imprime 2 tiras: una se entrega como foto y la otra se convierte en 2 llaveros',
              'Diseño personalizado de la tira a tu temática (lo apruebas antes)',
              'Fotos digitales para descargar',
              'Personal de ECA durante todo el evento',
            ],
          },
        ],
      },
    ],
  },
  {
    id: '360',
    nombre: 'Plataforma 360',
    sub: 'Videos en cámara lenta',
    paquetes: [
      {
        nombre: 'Plata',
        sello: 'Videos ilimitados',
        foto: '/landing/paquete-plata.jpg',
        lema: 'Videos en cámara lenta listos para compartir esa misma noche.',
        duracion: '2 horas',
        base: 'Incluye:',
        listas: [{ titulo: '', items: BASE_360 }],
      },
      {
        nombre: 'Gold',
        sello: 'Videos ilimitados',
        foto: '/landing/paquete-gold.jpg',
        lema: 'La 360 dentro de una cabina inflable con luces de colores.',
        duracion: '2 horas',
        base: 'Todo lo de Plata y:',
        listas: [
          {
            titulo: 'Ambientación',
            items: ['<b>Cabina inflable Deluxe</b>', 'Iluminación interior RGB', 'Alfombra roja'],
          },
        ],
      },
      {
        nombre: 'Platinum',
        sello: 'Videos ilimitados',
        foto: '/landing/paquete-platinum.jpg',
        lema: 'Toda la fiesta: sonido, animación y un personaje sorpresa.',
        duracion: '2 horas',
        base: 'Todo lo de Gold y:',
        listas: [
          {
            titulo: 'Animación',
            items: [
              '<b>Equipo de sonido</b>',
              'Animación con micrófono',
              'Botarga (personaje a elegir entre los disponibles)',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'estelar',
    nombre: 'Experiencia completa',
    sub: 'Todo en uno',
    paquetes: [
      {
        nombre: 'Estelar',
        sello: 'Las dos experiencias',
        foto: '/landing/paquete-estelar.jpg',
        lema: 'Cabina de fotos y Plataforma 360 funcionando al mismo tiempo.',
        duracion: '2 h 30 min',
        base: 'Incluye:',
        listas: [
          {
            titulo: 'Cabina de fotos',
            items: ['Todo lo del paquete Standard', 'Impresiones ilimitadas al instante'],
          },
          {
            titulo: 'Plataforma 360',
            items: ['Todo lo del paquete Gold', 'Cabina inflable Deluxe con luces RGB y alfombra roja'],
          },
          {
            titulo: 'Y además',
            items: [
              'Equipo de sonido',
              'Cortesía: animación con micrófono',
              'Cortesía: álbum digital en PDF',
            ],
          },
        ],
      },
      {
        nombre: 'Diamante',
        sello: 'Las tres experiencias',
        foto: '/landing/paquete-diamante.jpg',
        lema: 'Stand de llaveros, cabina de fotos y Plataforma 360 en un solo paquete.',
        duracion: '2 h 30 min',
        base: 'Incluye:',
        listas: [
          {
            titulo: 'Stand de llaveros + Cabina de fotos',
            items: [
              '<b>100 llaveros de acrílico</b> de doble cara y 50 tiras impresas',
              'Llaveros armados al momento en el stand',
              'Diseño personalizado de la tira a tu temática',
            ],
          },
          {
            titulo: 'Plataforma 360',
            items: ['Todo lo del paquete Gold', 'Cabina inflable Deluxe con luces RGB y alfombra roja'],
          },
          {
            titulo: 'Y además',
            items: ['Equipo de sonido', 'Animación con micrófono', 'Cortesía: álbum digital en PDF'],
          },
        ],
      },
    ],
  },
]

export const EVENTOS_MUESTRA = [
  { titulo: 'XV años', lugar: 'Mérida', servicio: 'Cabina de fotos', foto: '', muestra: true },
  { titulo: 'Boda en hacienda', lugar: 'Yucatán', servicio: 'Plataforma 360', foto: '', muestra: true },
  { titulo: 'Graduación', lugar: 'Mérida', servicio: 'Experiencia Estelar', foto: '', muestra: true },
  { titulo: 'Evento de empresa', lugar: 'Mérida', servicio: 'Cabina de fotos', foto: '', muestra: true },
  { titulo: 'Cumpleaños', lugar: 'Progreso', servicio: 'Plataforma 360', foto: '', muestra: true },
  { titulo: 'Posada', lugar: 'Mérida', servicio: 'Cabina de fotos', foto: '', muestra: true },
]

/** Centro de ayuda (antes "Blog / Ideas y consejos"). Respuestas en HTML simple y fijo. */
export const FAQ_TEMAS = [
  { id: 'top', nombre: 'Lo más preguntado' },
  { id: 'pago', nombre: 'Apartar y pagar' },
  { id: 'lugar', nombre: 'Lugar y espacio' },
  { id: 'dia', nombre: 'El día del evento' },
  { id: 'fotos', nombre: 'Fotos y videos' },
  { id: 'emp', nombre: 'Empresas' },
]

/** Preguntas que salen al abrir la sección ("Lo más preguntado"). */
export const FAQ_TOP = [
  '¿Con cuánto aparto mi fecha?',
  '¿Con cuánta anticipación conviene reservar?',
  '¿Qué espacio necesita la Plataforma 360?',
  '¿Cómo descargan sus fotos y videos mis invitados?',
]

export const FAQ = [
  {
    tema: 'pago',
    pregunta: '¿Con cuánto aparto mi fecha?',
    respuesta:
      '<p>Apartas tu fecha con <strong>$300</strong>, una vez que te confirmamos que está disponible. El resto se liquida antes de iniciar el servicio. Puedes pagar por <strong>transferencia o en efectivo</strong>.</p>',
  },
  {
    tema: 'pago',
    pregunta: '¿Con cuánta anticipación conviene reservar?',
    respuesta:
      '<p>De preferencia con <strong>30 días</strong> de anticipación. También atendemos fechas urgentes sin ningún problema, siempre que la agenda lo permita.</p>',
  },
  {
    tema: 'pago',
    pregunta: '¿Cómo sé si mi fecha está disponible?',
    respuesta:
      '<p>Escríbenos por WhatsApp con la <strong>fecha, horario, lugar y tipo de evento</strong> y te confirmamos. Atendemos como máximo dos eventos por fecha para cuidar cada detalle, así que te recomendamos consultar con tiempo.</p>',
  },
  {
    tema: 'emp',
    pregunta: '¿Pueden darme factura?',
    respuesta: '<p>Sí, <strong>sí facturamos</strong>. Solo avísanos al cotizar para preparar tu factura.</p>',
  },
  {
    tema: 'lugar',
    pregunta: '¿Qué espacio necesita la Plataforma 360?',
    respuesta:
      '<ul><li>Un área de <strong>3 × 3 metros</strong>.</li><li>Altura libre de 2.5 metros. En los paquetes <strong>Gold y Platinum</strong>, por la cabina inflable, se necesitan <strong>2.7 metros como mínimo</strong>.</li><li><strong>Piso firme y plano</strong>: no se instala sobre césped, tierra, arena ni grava.</li><li>Si es al aire libre, de preferencia un área techada. Si no es posible, avísanos al momento de contratar.</li><li>Un contacto de luz de 110 V.</li></ul>',
  },
  {
    tema: 'lugar',
    pregunta: '¿Y la cabina de fotos?',
    respuesta:
      '<p>En todos los paquetes de cabina se necesita un espacio de <strong>3 × 3 metros</strong> con 2.5 metros de altura y un contacto de luz de 110 V. No importa si el contacto queda lejos: llevamos extensión.</p>',
  },
  {
    tema: 'lugar',
    pregunta: '¿Qué espacio necesita el paquete Estelar?',
    respuesta:
      '<p>Como la cabina de fotos y la Plataforma 360 funcionan al mismo tiempo, se necesitan <strong>dos áreas de 3 × 3 metros</strong>, con una altura de <strong>2.7 metros como mínimo</strong>.</p>',
  },
  {
    tema: 'lugar',
    pregunta: '¿Van fuera de Mérida?',
    respuesta:
      '<p>Sí, llevamos la experiencia a <strong>todo Yucatán</strong>. Fuera de Mérida el traslado tiene un costo que te confirmamos según la ubicación.</p>',
  },
  {
    tema: 'dia',
    pregunta: '¿A qué hora llegan?',
    respuesta:
      '<p>Llegamos <strong>una hora antes</strong> para instalar todo, así cuando llegan tus invitados ya está listo.</p>',
  },
  {
    tema: 'dia',
    pregunta: '¿Puedo personalizar el diseño?',
    respuesta:
      '<p>Sí, el diseño es <strong>totalmente personalizado</strong>. Tú nos cuentas qué elementos quieres (tus colores, tu temática, tus nombres, esa frase especial) y nosotros lo hacemos realidad, para que cada foto y cada video lleve la esencia de tu evento.</p>',
  },
  {
    tema: 'dia',
    pregunta: '¿Puedo agregar más tiempo?',
    respuesta:
      '<p>Sí, se puede extender el servicio <strong>según disponibilidad</strong>. Pregúntanos por WhatsApp y te lo cotizamos.</p>',
  },
  {
    tema: 'dia',
    pregunta: '¿Qué accesorios incluye?',
    respuesta: '<p>Pelucas, lentes, sombreros y más para que tus invitados se diviertan. Están sujetos a disponibilidad.</p>',
  },
  {
    tema: 'fotos',
    pregunta: '¿Cómo descargan sus fotos y videos mis invitados?',
    respuesta:
      '<p>Desde <strong>eca360.com.mx</strong>. Los videos de la 360 se pueden descargar al instante durante el evento, y las fotos y videos quedan disponibles <strong>15 días</strong>.</p>',
  },
  {
    tema: 'fotos',
    pregunta: '¿Cuándo recibo el álbum digital y el video?',
    respuesta:
      '<p>En el paquete Plus, el álbum digital y el video conmemorativo te llegan por WhatsApp <strong>de 2 a 3 días</strong> después del evento.</p>',
  },
  {
    tema: 'fotos',
    pregunta: '¿Las fotos se imprimen en el momento?',
    respuesta:
      '<p>Sí. En la cabina de fotos cada toma se imprime <strong>al instante</strong> en tiras de papel fotográfico, y las impresiones son ilimitadas durante el servicio.</p>',
  },
]

export function waUrl(texto) {
  const msg = texto || CONTACTO.mensajeWhatsapp
  return `https://wa.me/${CONTACTO.whatsapp}?text=${encodeURIComponent(msg)}`
}
