import { useEffect } from 'react'
import { RouterProvider } from 'react-aria-components'
import { Navigate, Route, Routes, useHref } from 'react-router'
import { AppShell, paletteItems } from '../../components/shell/AppShell'
import { useAppNavigate } from '../../lib/apps'
import { isSignedIn } from '../../lib/store'
import { useData } from './data'
import { MODULES } from './lookups'
import { NAV } from './nav'
import { AuDetail, AuList } from './pages/AuditUniverse'
import { ApprovalChains } from './pages/Chains'
import { Dashboard } from './pages/Dashboard'
import { KkpaDetail, KkpaList } from './pages/Kkpa'
import { KkptDetail, KkptList } from './pages/Kkpt'
import { LhaDetail, LhaList } from './pages/Lha'
import { MapaDetail, MapaList } from './pages/Mapa'
import { MasterData, MasterRecord } from './pages/MasterData'
import { NotBuilt } from './pages/NotBuilt'
import { PatDetail, PatList } from './pages/Pat'
import { LhmDetail, RpmDetail, RpmList } from './pages/Rpm'

function Layout() {
  const signedIn = isSignedIn(useData())
  useEffect(() => {
    if (!signedIn) window.location.replace('/login')
  }, [signedIn])
  if (!signedIn) return null
  return (
    <AppShell
      nav={NAV}
      brand={{ mark: 'AMS', title: 'IT', sub: 'Audit Teknologi Informasi', href: '/apps' }}
      notifications={null}
      palette={(d) => paletteItems(d, NAV)}
    />
  )
}

export function App() {
  const navigate = useAppNavigate()
  return (
    <RouterProvider navigate={navigate} useHref={useHref}>
      <Routes>
        <Route path="/it" element={<Layout />}>
          <Route index element={<Navigate to="/it/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="chains" element={<ApprovalChains />} />
          <Route path="au" element={<AuList />} />
          <Route path="au/:id" element={<AuDetail />} />
          <Route path="pat" element={<PatList />} />
          <Route path="pat/:id" element={<PatDetail />} />
          <Route path="mapa" element={<MapaList />} />
          <Route path="mapa/:id" element={<MapaDetail />} />
          <Route path="kkpa" element={<KkpaList />} />
          <Route path="kkpa/:id" element={<KkpaDetail />} />
          <Route path="kkpt" element={<KkptList />} />
          <Route path="kkpt/:id" element={<KkptDetail />} />
          <Route path="lha" element={<LhaList />} />
          <Route path="lha/:id" element={<LhaDetail />} />
          <Route path="rpm" element={<RpmList />} />
          <Route path="rpm/lhm/:id" element={<LhmDetail />} />
          <Route path="rpm/:id" element={<RpmDetail />} />
          <Route path="ref" element={<MasterData />} />
          <Route path="ref/:type" element={<MasterData />} />
          <Route path="ref/:type/:id" element={<MasterRecord />} />
          {MODULES.filter((m) => !m.built).map((m) => (
            <Route key={m.slug} path={`${m.slug}/*`} element={<NotBuilt />} />
          ))}
          <Route path="*" element={<Navigate to="/it/dashboard" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/it/dashboard" replace />} />
      </Routes>
    </RouterProvider>
  )
}
