import axios from 'axios'

/**
 * Base del API:
 * - DEV sin VITE_API_URL → http://localhost:8000
 * - PROD (build) → .env.production (p. ej. /__api same-origin proxy)
 * - Override puntual → VITE_API_URL en el entorno de build
 * Relative paths (/, /__api) stay same-origin; absolute https://… hit the API host.
 */
const envUrl = import.meta.env.VITE_API_URL
const API_URL =
  envUrl !== undefined && envUrl !== null && String(envUrl).trim().length > 0
    ? String(envUrl).trim().replace(/\/$/, '')
    : import.meta.env.DEV
      ? 'http://localhost:8000'
      : '/__api'

export function getApiBaseUrl() {
  return API_URL
}

/** Página pública de un evento */
export const eventoUrl = (slug) => `/evento/${slug}`

export const mediaUrl = (path) => {
  if (!path) return ''
  if (path.startsWith('http')) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${API_URL}${normalized}`
}

/** Prefer thumbnails/t_{stem}.webp for cards/grids; falls back to full URL if no /images/ path. */
export const thumbUrl = (path) => {
  const url = mediaUrl(path)
  if (!url || url.includes('/thumbnails/')) return url
  const marker = '/images/'
  const idx = url.lastIndexOf(marker)
  if (idx < 0) return url
  const name = url.slice(idx + marker.length).split('?')[0]
  if (!name || name.includes('/')) return url
  const stem = name.replace(/\.[^.]+$/, '')
  if (!stem) return url
  return `${url.slice(0, idx)}/thumbnails/t_${stem}.webp`
}

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('eca360_admin_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const authApi = {
  login: (password) => api.post('/admin/login', { password }),
  me: () => api.get('/admin/me'),
}

export const eventsApi = {
  list: (params) => api.get('/events', { params }),
  adminList: (params) => api.get('/events/admin/list', { params }),
  getBySlug: (slug) => api.get(`/events/slug/${slug}`),
  related: (slug) => api.get(`/events/slug/${slug}/related`),
  getById: (id) => api.get(`/events/${id}`),
  create: (data) => api.post('/events', data),
  update: (id, data) => api.put(`/events/${id}`, data),
  remove: (id) => api.delete(`/events/${id}`),
  duplicate: (id) => api.post(`/events/${id}/duplicate`),
  publish: (id) => api.post(`/events/${id}/publish`),
  hide: (id) => api.post(`/events/${id}/hide`),
  templates: () => api.get('/events/templates'),
  years: () => api.get('/events/years'),
  muralPhotos: (params) => api.get('/events/mural-photos', { params }),
  stats: () => api.get('/events/admin/stats'),
}

export const commentsApi = {
  byEvent: (eventId) => api.get(`/comments/event/${eventId}`),
  recent: (params) => api.get('/comments/recent', { params }),
  /** Todas las reseñas por partes: { items, total, con_texto, promedio, has_more } */
  public: (params) => api.get('/comments/public', { params }),
  create: (data) => api.post('/comments', data),
  adminList: (params) => api.get('/comments/admin/list', { params }),
  approve: (id) => api.patch(`/comments/${id}/approve`),
  disable: (id) => api.patch(`/comments/${id}/disable`),
  remove: (id) => api.delete(`/comments/${id}`),
}

export const uploadApi = {
  upload: (file, onProgress) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: onProgress,
    })
  },
  list: () => api.get('/media'),
}

export const settingsApi = {
  get: () => api.get('/settings'),
  adminGet: () => api.get('/admin/settings'),
  update: (data) => api.put('/admin/settings', data),
}

export const contractsApi = {
  list: () => api.get('/admin/contracts'),
  get: (id) => api.get(`/admin/contracts/${id}`),
  create: ({ file, title, signer_name, signer_email, message }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('title', title)
    form.append('signer_name', signer_name)
    form.append('signer_email', signer_email)
    form.append('message', message || '')
    return api.post('/admin/contracts', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  update: (id, data) => api.put(`/admin/contracts/${id}`, data),
  send: (id) => api.post(`/admin/contracts/${id}/send`, { site_url: window.location.origin }),
  cancel: (id) => api.post(`/admin/contracts/${id}/cancel`),
  remove: (id) => api.delete(`/admin/contracts/${id}`),
  originalPdf: (id) => api.get(`/admin/contracts/${id}/original.pdf`, { responseType: 'arraybuffer' }),
  signedPdf: (id) => api.get(`/admin/contracts/${id}/signed.pdf`, { responseType: 'blob' }),
  getSettings: () => api.get('/admin/contracts/settings'),
  updateSettings: (data) => api.put('/admin/contracts/settings', data),
  // Público (enlace del cliente)
  publicGet: (token) => api.get(`/contracts/sign/${token}`),
  publicPdf: (token) => api.get(`/contracts/sign/${token}/document.pdf`, { responseType: 'arraybuffer' }),
  publicPdfUrl: (token) => `${API_URL}/contracts/sign/${token}/document.pdf`,
  publicSign: (token, data) => api.post(`/contracts/sign/${token}`, data),
}

export const importExportApi = {
  export: () => api.get('/admin/export', { responseType: 'blob' }),
  import: (file, mode = 'merge') => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/admin/import', form, {
      params: { mode },
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

export default api
