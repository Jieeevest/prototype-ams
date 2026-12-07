import '@fontsource-variable/inter'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { configureMasterData } from '../../components/master/config'
import { registerApp } from '../../lib/apps'
import { registerReview, type ReviewData } from '../../lib/review'
import '../../styles/index.css'
import { App } from './App'
import reviewJson from './data/review.json'
import { itMasterConfig } from './masterData'
import './workflow'

registerApp({ id: 'it', prefix: '/it', home: '/it/dashboard', inbox: '/it/dashboard' })

configureMasterData(itMasterConfig)

registerReview({ ...(reviewJson as unknown as ReviewData), gapDoc: () => 'GAP_08 BRD Audit TI vs SOP' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
