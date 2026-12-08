import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import type { BaseData } from './types'

export interface AppEntry {
  id: string
  name: string
  sub: string
  desc: string
  icon: string
  inside: Array<[string, string]> | string[]
  home?: string
}

export const APPS: AppEntry[] = [
  {
    id: 'it',
    name: 'AMS IT',
    sub: 'Audit Teknologi Informasi (COBIT)',
    desc: 'IT Assurance and IT Advisory, from the audit universe of processes and IT assets to remediation.',
    icon: 'server',
    inside: [
      ['Audit Universe', 'Business processes and IT assets'],
      ['PAT', 'Annual Audit Plan'],
      ['MAPA', 'Audit Planning Memo'],
      ['KKPA', 'Audit Working Paper'],
      ['KKPT', 'Finding Development Paper'],
      ['LHA', 'Audit Report'],
      ['RPM', 'Management Remediation'],
    ],
    home: '/it/dashboard',
  },
  {
    id: 'icofr',
    name: 'AMS ICoFR',
    sub: 'Internal Control over Financial Reporting (COSO)',
    desc: 'Audit Universe, PAT, Project Audit (MAPA, KKPA, KKPT, PTD, LHA), RPM and Reference.',
    icon: 'shield',
    inside: [],
    home: '/icofr/dashboard',
  },
  {
    id: 'nonit',
    name: 'AMS NON-IT',
    sub: 'AMS BRI 2.0.4',
    desc: 'The operational, non-IT audit that runs today, built on the RCM.',
    icon: 'task',
    inside: ['Operational audit', 'RCM'],
  },
]

export interface AppConfig {
  id: string
  prefix: string
  home: string
  inbox: string
  servesShared?: boolean
  card?: { sub: string; desc: string; inside: Array<[string, string]> }
  tag?: (d: BaseData) => string
  collIcon?: Record<string, string>
}

let current: AppConfig = { id: 'icofr', prefix: '/', home: '/', inbox: '/' }

export function registerApp(config: AppConfig) {
  current = config
}

export const currentApp = () => current

export const appHome = (app: AppEntry) => (app.id === current.id ? current.home : app.home)

export const appNames = (apps: AppEntry[]) => apps.map((a) => a.name).join(' and ')

export const liveApps = () => APPS.filter((a) => appHome(a))

export const thisApp = () => APPS.find((a) => a.id === current.id) ?? APPS[0]

export const previewApps = () => APPS.filter((a) => !appHome(a))

const SHARED_PATHS = ['/login', '/apps', '/app']

export function servedHere(href: string, app = current) {
  const path = href.split(/[?#]/)[0]
  if (!path.startsWith('/')) return true
  const under = (p: string) => path === p || path.startsWith(`${p}/`)
  return under(app.prefix) || (!!app.servesShared && (path === '/' || SHARED_PATHS.some(under)))
}

export function useAppNavigate() {
  const navigate = useNavigate()
  return useCallback(
    (href: string, options?: { replace?: boolean }) => {
      if (servedHere(href)) navigate(href, options)
      else if (options?.replace) window.location.replace(href)
      else window.location.assign(href)
    },
    [navigate],
  )
}
