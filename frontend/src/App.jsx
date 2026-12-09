import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { SiteSettingsProvider, useSiteSettings } from './context/SiteSettingsContext'
import LandingPage from './pages/LandingPage'

const PublicLayout = lazy(() => import('./components/layout/PublicLayout'))
const EventPage = lazy(() => import('./pages/EventPage'))
const SocialsPage = lazy(() => import('./pages/SocialsPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'))
const RequireAuth = lazy(() => import('./components/admin/RequireAuth'))
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'))
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'))
const AdminEventsPage = lazy(() => import('./pages/admin/AdminEventsPage'))
const AdminEventEditorPage = lazy(() => import('./pages/admin/AdminEventEditorPage'))
const AdminCommentsPage = lazy(() => import('./pages/admin/AdminCommentsPage'))
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'))
const AdminMigrateR2Page = lazy(() => import('./pages/admin/AdminMigrateR2Page'))
const AdminImportExportPage = lazy(() => import('./pages/admin/AdminImportExportPage'))
const AdminContractsPage = lazy(() => import('./pages/admin/AdminContractsPage'))
const AdminContractEditorPage = lazy(() => import('./pages/admin/AdminContractEditorPage'))
const SignContractPage = lazy(() => import('./pages/SignContractPage'))

function AppToaster() {
  const { settings } = useSiteSettings()
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        style: { borderRadius: 0, fontSize: 13 },
        success: { iconTheme: { primary: settings.color_brand, secondary: '#fff' } },
      }}
    />
  )
}

/** Normaliza /ADMIN → /admin para que el login siempre abra igual. */
function CanonicalAdminPath() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const path = location.pathname
    if (!/^\/admin/i.test(path)) return
    const lower = path.replace(/^\/admin/i, '/admin')
    if (lower !== path) {
      navigate({ pathname: lower, search: location.search, hash: location.hash }, { replace: true })
    }
  }, [location.pathname, location.search, location.hash, navigate])
  return null
}

function RouteFallback() {
  return <div className="min-h-[40vh]" aria-hidden />
}

export default function App() {
  return (
    <SiteSettingsProvider>
      <BrowserRouter>
        <AppToaster />
        <CanonicalAdminPath />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route index element={<LandingPage />} />
            <Route path="eventos" element={<Navigate to={{ pathname: '/', hash: 'eventos' }} replace />} />
            <Route path="evento/:slug" element={<EventPage />} />
            <Route path="firmar/:token" element={<SignContractPage />} />
            <Route element={<PublicLayout />}>
              <Route path="redes" element={<SocialsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<RequireAuth />}>
              <Route element={<AdminLayout />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="eventos" element={<AdminEventsPage />} />
                <Route path="eventos/nuevo" element={<AdminEventEditorPage />} />
                <Route path="eventos/:id" element={<AdminEventEditorPage />} />
                <Route path="comentarios" element={<AdminCommentsPage />} />
                <Route path="contratos" element={<AdminContractsPage />} />
                <Route path="contratos/:id" element={<AdminContractEditorPage />} />
                <Route path="migrar-r2" element={<AdminMigrateR2Page />} />
                <Route path="importar-exportar" element={<AdminImportExportPage />} />
                <Route path="configuracion" element={<AdminSettingsPage />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </SiteSettingsProvider>
  )
}
