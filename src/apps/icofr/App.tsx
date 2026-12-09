import { useEffect } from 'react'
import { RouterProvider } from 'react-aria-components'
import { Navigate, Route, Routes, useHref, useLocation } from 'react-router'
import { AppShell, paletteItems } from '../../components/shell/AppShell'
import { ReviewBar } from '../../components/workflow/ReviewBar'
import { useAppNavigate } from '../../lib/apps'
import { isSignedIn } from '../../lib/store'
import { waitingOn } from '../../lib/workflow'
import { PROTOTYPE_DATE } from './lookups'
import { DONE_REMEDIATION } from './workflow'
import { AppPreview, Apps } from '../../pages/Apps'
import { Login } from '../../pages/Login'
import { useData, type Data } from './data'
import { NAV, navFor, navPath, skeletonOf } from './nav'
import { Notifications } from './Notifications'
import { followProjectOf, ProjectPicker, useActiveProject } from './project'
import { AuditeeDetail, AuditeeList } from './pages/Auditee'
import { AuDetail, AuList } from './pages/AuditUniverse'
import { Dashboard } from './pages/Dashboard'
import { Inbox } from './pages/Inbox'
import { KkeDetail } from './pages/Kke'
import { SampleDetail } from './pages/kke/SampleDetail'
import { KkpaDetail, KkpaList } from './pages/Kkpa'
import { KkpeDetail } from './pages/Kkpe'
import { KkptDetail, KkptList } from './pages/Kkpt'
import { LhaDetail, LhaList } from './pages/Lha'
import { AuditTrail, Catalog, Dashboards, Itgc, Playground, Trace } from './pages/Library'
import { MapaDetail, MapaList } from './pages/mapa'
import { MasterData, MasterRecord } from './pages/MasterData'
import { MapaMeetingPage, MeetingDetail, MeetingList } from './pages/Meeting'
import { PatDetail, PatList } from './pages/Pat'
import { Projects } from './pages/Projects'
import { KesiapanList } from './pages/Kesiapan'
import { PtdDetail, PtdList } from './pages/Ptd'
import { ApDetail, Monitoring, RekDetail, RpmList } from './pages/Rpm'
import { ScopingDetail, ScopingList } from './pages/Scoping'
import { LetterDetail, LetterList } from './pages/Letters'
import { ExitMeetingDetail, ExitMeetingList } from './pages/ExitMeeting'

const palette = (d: Data) =>
  paletteItems(
    d,
    NAV,
    d.mapa.map((m) => ({ section: 'MAPA', label: `${m.nomor}: ${m.name}`, href: `/icofr/mapa/${m.id}`, icon: 'file', meta: m.status })),
  )

function Layout() {
  const d = useData()
  const project = useActiveProject(d)
  const { pathname } = useLocation()
  useEffect(() => followProjectOf(d, pathname), [pathname])
  return (
    <AppShell
      nav={navFor(project?.kind, <ProjectPicker />, {
        inbox: waitingOn(d).length,
        overdue: d.ap.filter((a) => a.remediasi !== DONE_REMEDIATION && !!a.deadline && a.deadline < PROTOTYPE_DATE).length,
      })}
      navPath={navPath}
      brand={{ mark: 'AMS', title: 'ICoFR', sub: `Audit period ${d.pat[0]?.periode ?? '2027'}`, href: '/apps' }}
      notifications={<Notifications />}
      palette={palette}
      skeletonOf={skeletonOf}
      banner={<ReviewBar />}
    />
  )
}

function Home() {
  const d = useData()
  return <Navigate to={isSignedIn(d) ? '/icofr/dashboard' : '/login'} replace />
}

export function App() {
  const navigate = useAppNavigate()
  return (
    <RouterProvider navigate={navigate} useHref={useHref}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/apps" element={<Apps />} />
        <Route path="/app/:id" element={<AppPreview />} />
        <Route path="/icofr" element={<Layout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="au" element={<AuList />} />
          <Route path="au/:id" element={<AuDetail />} />
          <Route path="pat" element={<PatList />} />
          <Route path="pat/:id" element={<PatDetail />} />
          <Route path="scoping" element={<ScopingList />} />
          <Route path="scoping/:id" element={<ScopingDetail />} />
          <Route path="projects" element={<Projects />} />
          <Route path="mapa" element={<MapaList />} />
          <Route path="mapa/:id" element={<MapaDetail />} />
          <Route path="letters" element={<LetterList />} />
          <Route path="letters/:id" element={<LetterDetail />} />
          <Route path="kesiapan" element={<KesiapanList />} />
          <Route path="kkpa" element={<KkpaList />} />
          <Route path="kkpa/:id" element={<KkpaDetail />} />
          <Route path="kke/:id" element={<KkeDetail />} />
          <Route path="kke/:id/sampel/:scope/:ref" element={<SampleDetail />} />
          <Route path="kkpt" element={<KkptList />} />
          <Route path="kkpt/:id" element={<KkptDetail />} />
          <Route path="ptd" element={<PtdList />} />
          <Route path="ptd/:id" element={<PtdDetail />} />
          <Route path="kkpe/:id" element={<KkpeDetail />} />
          <Route path="lha" element={<LhaList />} />
          <Route path="lha/:id" element={<LhaDetail />} />
          <Route path="exit-meeting" element={<ExitMeetingList />} />
          <Route path="exit-meeting/:id" element={<ExitMeetingDetail />} />
          <Route path="meeting" element={<MeetingList />} />
          <Route path="meeting/mapa/:mapaId" element={<MapaMeetingPage />} />
          <Route path="meeting/:id" element={<MeetingDetail />} />
          <Route path="rpm" element={<RpmList />} />
          <Route path="rpm/rek/:id" element={<RekDetail />} />
          <Route path="rpm/ap/:id" element={<ApDetail />} />
          <Route path="rpm/monitoring" element={<Monitoring />} />
          <Route path="distribusi" element={<AuditeeList />} />
          <Route path="distribusi/:id" element={<AuditeeDetail />} />
          <Route path="ref" element={<MasterData />} />
          <Route path="ref/:type" element={<MasterData />} />
          <Route path="ref/:type/:id" element={<MasterRecord />} />
          <Route path="audit-trail" element={<AuditTrail />} />
          <Route path="dashboards" element={<Dashboards />} />
          <Route path="catalog" element={<Catalog />} />
          <Route path="trace" element={<Trace />} />
          <Route path="itgc" element={<Itgc />} />
          <Route path="playground" element={<Playground />} />
          <Route path="*" element={<Navigate to="/icofr/dashboard" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/icofr/dashboard" replace />} />
      </Routes>
    </RouterProvider>
  )
}
