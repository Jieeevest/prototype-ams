import '@fontsource-variable/inter'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { configureMasterData } from '../../components/master/config'
import { registerApp } from '../../lib/apps'
import { registerReview, type ReviewData } from '../../lib/review'
import { registerTones, registerWorkflowStatuses } from '../../lib/tones'
import '../../styles/index.css'
import { App } from './App'
import type { Data } from './data'
import reviewJson from './data/review.json'
import { ENTITIES, deriveAllMaster, deriveMaster, extraSections } from './pages/master/config'
import { DOC_ICONS } from './workflow'

function gapDoc(id: string) {
  if (/^[ABC]\d/.test(id)) return 'GAP_01 SOP vs BRD Master Data'
  if (/^(AU|PAT|MAPA|KKPA)-/.test(id)) return 'GAP_02 BRD vs UI Simulasi (AU, PAT, MAPA, KKPA)'
  if (/^[DKLPRX]-/.test(id)) return 'GAP_03 BRD vs UI Simulasi (Matriks Defisiensi, RPM, PTD, LHA)'
  if (/^(M4|RCL|DAN)-/.test(id)) return 'GAP_06 SOP ICoFR Modul 4, RCL and Danantara vs Prototype'
  if (/^(BRD|WP|SOP-RCL)-/.test(id)) return 'GAP_07 BRD ICoFR, master data and working papers coverage vs Prototype'
  return 'GAP_04 Tender vs Prototipe'
}

registerApp({
  id: 'icofr',
  prefix: '/icofr',
  servesShared: true,
  home: '/icofr/dashboard',
  inbox: '/icofr/inbox',
  card: {
    sub: 'COSO · Internal Control over Financial Reporting',
    desc: 'Plan the audit universe, run the electronic working papers and follow remediation to closure.',
    inside: [
      ['Audit Universe', 'Auditable business cycles'],
      ['PAT', 'Annual Audit Plan'],
      ['MAPA', 'Audit Planning Memo'],
      ['KKPA', 'Audit Working Paper'],
      ['Matriks Defisiensi', 'Finding Development Paper'],
      ['PTD', 'Deficiency Severity Assessment'],
      ['LHA', 'Audit Report'],
      ['RPM', 'Management Remediation'],
    ],
  },
  tag: (d) => `Audit period ${(d as Data).pat[0]?.periode ?? '2027'}`,
  collIcon: DOC_ICONS,
})

registerWorkflowStatuses(['Validated by ASQ', 'Validated by HOA', 'ToD Approved', 'ToE Approved', 'WP Generated', 'Proceed'])

registerTones(
  {
    Efektif: 'ok',
    Aktif: 'ok',
    Memadai: 'ok',
    Ya: 'ok',
    'Remediasi Telah Selesai Dilakukan': 'ok',
    'ToD Approved': 'ok',
    'ToE Approved': 'ok',
    'Validated by ASQ': 'ok',
    'Validated by HOA': 'ok',
    Proceed: 'rev',
    'WP Generated': 'rev',
    'Sedang Dalam Tahap Remediasi': 'rev',
    'Terkirim ke DiO': 'rev',
    'In Scope': 'rev',
    'Tidak Aktif': 'idle',
    'Belum Diuji': 'idle',
    Tidak: 'idle',
    'Tidak Efektif': 'bad',
    'Non-efektif': 'bad',
    'Tidak Memadai': 'bad',
    'Belum Memadai': 'bad',
    'Tidak Dilakukan Remediasi': 'bad',
  },
  { CD: 'amber', SD: 'orange', MW: 'red', Major: 'red', Moderate: 'orange', Minor: 'amber' },
)

registerReview({ ...(reviewJson as unknown as ReviewData), gapDoc })

configureMasterData({
  entities: () => ENTITIES,
  base: '/icofr/ref',
  derive: deriveMaster,
  deriveAll: deriveAllMaster,
  extraSections,
})

if (location.hash.startsWith('#/')) history.replaceState(null, '', location.hash.slice(1))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
