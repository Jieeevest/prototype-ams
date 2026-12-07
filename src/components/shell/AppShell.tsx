import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { Button as AriaButton, Link, ToggleButton } from 'react-aria-components'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { cx } from '../../lib/cx'
import { bridexLabel, reviewMode, toggleBridexMode, useBridexMode, useReviewMode, useStoredState } from '../../lib/prefs'
import { resetData, useData, type Data } from '../../lib/store'
import { docHref, waitingOn } from '../../lib/workflow'
import { ReviewOverlay } from '../review/ReviewOverlay'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { Callout } from '../ui/Panels'
import { PageSkeleton, type SkeletonKind } from '../ui/Skeleton'
import { RailSlotContext } from '../ui/Steps'
import { toast, Toasts } from '../ui/Toast'
import { CommandPalette, type PaletteItem } from './CommandPalette'
import { breadcrumb, flatItems, type NavSection } from './nav'
import { RoleSwitcher } from './RoleSwitcher'
import { Sidebar, SidebarButton } from './Sidebar'

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform)
const SKELETON_MS = 450
const EXPO_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
const QUAD_OUT = 'cubic-bezier(0.5, 1, 0.89, 1)'

export function paletteItems(d: Data, nav: NavSection[], extra: PaletteItem[] = []): PaletteItem[] {
  const pages = nav.flatMap((s) =>
    flatItems(s.items).map((item) => ({ section: 'Pages', label: item.label, href: item.href, icon: item.icon, meta: item.meaning })),
  )
  const waiting = waitingOn(d).map(({ c, rec, step }) => ({
    section: 'Waiting on you',
    label: `${rec.nomor ?? rec.id} · ${rec.name ?? rec.judul ?? c.label}`,
    href: docHref(c, rec),
    icon: 'inbox',
    meta: step.label,
  }))
  return [...pages, ...waiting, ...extra]
}

export function defaultSkeleton(path: string): SkeletonKind {
  const parts = path.split('/').filter(Boolean).slice(1)
  return parts[0] === 'dashboard' ? 'dashboard' : parts.length > 1 ? 'record' : 'list'
}

const visited = new Set<string>()

function useFirstVisit(path: string) {
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const first = !visited.has(path)
  useEffect(() => {
    if (!first) return
    const timer = window.setTimeout(() => {
      visited.add(path)
      rerender()
    }, SKELETON_MS)
    return () => window.clearTimeout(timer)
  }, [path, first])
  return first
}

function ProgressBar({ active }: { active: boolean }) {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ms = (value: number) => (instant ? 0 : value)
    const running = active
      ? [bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(0.9)' }], { duration: ms(8000), easing: EXPO_OUT, fill: 'forwards' })]
      : [
          bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms(250), easing: QUAD_OUT, fill: 'forwards' }),
          bar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(300), delay: ms(250), fill: 'both' }),
        ]
    return () => running.forEach((a) => a.cancel())
  }, [active])

  return (
    <div
      role="progressbar"
      aria-label="Loading the page"
      aria-busy={active}
      className="fixed [inset-inline:0] top-0 h-[3px] z-100 pointer-events-none"
    >
      <div ref={barRef} className="h-full bg-sky-300 [transform-origin:0] [transform:scaleX(0)]" />
    </div>
  )
}

interface PressState {
  isHovered: boolean
  isFocusVisible: boolean
}

const iconButton = ({ isHovered, isFocusVisible }: PressState, display = 'grid') =>
  cx(
    display,
    'place-items-center shrink-0 w-9 h-9 p-0 border-0 rounded-lg cursor-pointer outline-none',
    isHovered ? 'bg-canvas text-brand-600' : 'bg-transparent text-gray-700',
    isFocusVisible && 'shadow-focus',
  )

interface AppShellProps {
  nav: NavSection[]
  navPath?: (path: string) => string
  brand: { mark: string; title: string; sub?: string; href: string }
  notifications: ReactNode
  palette(d: Data): PaletteItem[]
  skeletonOf?: (path: string) => SkeletonKind
}

export function AppShell({ nav, navPath = (path) => path, brand, notifications, palette, skeletonOf = defaultSkeleton }: AppShellProps) {
  const d = useData()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [mini, setMini] = useStoredState('ams-side-mini', false)
  const [closed, setClosed] = useStoredState<string[]>('ams-side-closed', [])
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [rail, setRail] = useState<HTMLElement | null>(null)
  const review = useReviewMode()
  const bridex = useBridexMode()
  const mainRef = useRef<HTMLElement>(null)
  const crumb = breadcrumb(nav, navPath(pathname), brand.title)
  const loading = useFirstVisit(pathname)

  useEffect(() => setMobileOpen(false), [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const reset = () => {
    resetData()
    setResetOpen(false)
    toast({ tone: 'ok', message: 'Data reset to the sample.' })
  }

  return (
    <div className="flex min-h-screen font-sans bg-white">
      <Sidebar
        brand={brand}
        sections={nav}
        currentHref={navPath(pathname)}
        collapsed={mini}
        onCollapsedChange={setMini}
        closedSections={closed}
        onClosedSectionsChange={setClosed}
        mobileOpen={mobileOpen}
        onMobileOpenChange={setMobileOpen}
        contextRef={setRail}
        search={{ label: 'Quick search...', shortcut: `${IS_MAC ? '⌘' : 'Ctrl '}K`, onPress: () => setPaletteOpen(true) }}
        footer={
          <SidebarButton icon="refresh" label="Reset data" collapsed={mini && !mobileOpen} onPress={() => setResetOpen(true)} />
        }
      />
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-40 flex flex-nowrap max-[900px]:flex-wrap items-center gap-2 min-h-[calc(64px_+_1px)] py-3 px-12 max-[900px]:py-2 max-[900px]:px-4 bg-white border-b border-b-line">
          <AriaButton
            aria-label="Menu"
            aria-expanded={mobileOpen}
            onPress={() => setMobileOpen(!mobileOpen)}
            className={(s) => iconButton(s, 'hidden max-[900px]:grid')}
          >
            <Icon name="menu" size={20} />
          </AriaButton>
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0 text-14 leading-[20px]">
            {crumb.section && (
              <>
                <span className="text-gray-700 whitespace-nowrap inline max-[900px]:hidden">{crumb.section}</span>
                <span aria-hidden className="inline-flex max-[900px]:hidden text-gray-400 [transform:rotate(-90deg)]">
                  <Icon name="chev" size={12} />
                </span>
              </>
            )}
            <span aria-current="page" className="text-ink font-medium overflow-hidden text-ellipsis whitespace-nowrap">
              {crumb.page}
            </span>
          </nav>
          <AriaButton aria-label="Quick search" onPress={() => setPaletteOpen(true)} className={(s) => iconButton(s, 'hidden max-[900px]:grid')}>
            <Icon name="search" size={20} />
          </AriaButton>
          <span className="flex-[1_1_0] max-[900px]:flex-[0_0_0]" />
          <ToggleButton
            isSelected={review}
            onChange={(on) => reviewMode.set(on)}
            aria-label="Review mode"
            className={({ isSelected, isHovered, isFocusVisible }) =>
              cx(
                'h-9 py-0 px-3 max-[900px]:px-2 border-0 rounded-full font-sans text-12 leading-[18px] font-medium whitespace-nowrap cursor-pointer outline-none',
                isSelected ? 'bg-brand-100 text-brand-600' : cx(isHovered ? 'bg-line' : 'bg-canvas', 'text-gray-700'),
                isFocusVisible && 'shadow-focus',
              )
            }
          >
            {({ isSelected }) => (
              <span title="Show or hide BRD, wireframe and gap annotations" className="inline-flex items-center gap-2">
                <span
                  aria-hidden
                  className={cx(
                    'relative block w-7 h-4 rounded-full transition-[background-color] duration-150',
                    isSelected ? 'bg-brand-600' : 'bg-gray-400',
                  )}
                >
                  <i
                    className={cx(
                      'absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-[transform] duration-150',
                      isSelected && '[transform:translateX(12px)]',
                    )}
                  />
                </span>
                <span className="inline max-[900px]:hidden">Review mode</span>
              </span>
            )}
          </ToggleButton>
          <AriaButton
            aria-label={`Switch BRIDex mode, now ${bridexLabel(bridex)}`}
            onPress={() => toast({ tone: 'info', title: 'Display', message: `BRIDex mode: ${bridexLabel(toggleBridexMode())}.` })}
            className={(s) => iconButton(s)}
          >
            <span title={`BRIDex mode: ${bridexLabel(bridex)}`} className="grid place-items-center">
              <Icon name="sparkle" size={20} />
            </span>
          </AriaButton>
          <Link href="/apps" aria-label="Switch application" className={(s) => iconButton(s, 'grid max-[900px]:hidden')}>
            <Icon name="apps" size={20} />
          </Link>
          {notifications}
          <RoleSwitcher />
        </header>
        <main ref={mainRef} className="flex-1 min-w-0 pt-6 px-12 pb-10 max-[900px]:pt-4 max-[900px]:px-4 max-[900px]:pb-8">
          <RailSlotContext.Provider value={rail}>
            {loading ? (
              <PageSkeleton kind={skeletonOf(pathname)} />
            ) : (
              <div
                key={pathname}
                className="[animation-name:ams-page-in] motion-reduce:[animation-name:none] [animation-duration:360ms] [animation-timing-function:var(--ease-standard)]"
              >
                <Outlet />
              </div>
            )}
          </RailSlotContext.Provider>
        </main>
        <ProgressBar active={loading} />
        <ReviewOverlay root={mainRef} />
        <Toasts />
      </div>
      <CommandPalette
        isOpen={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={paletteOpen ? palette(d) : []}
        onSelect={(item) => navigate(item.href)}
        placeholder="Search pages, waiting documents or MAPA"
        label="Quick search"
      />
      <Dialog
        isOpen={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset prototype data"
        footer={(close) => (
          <>
            <Button variant="secondary" onPress={close}>
              Cancel
            </Button>
            <Button variant="danger" onPress={reset}>
              Reset
            </Button>
          </>
        )}
      >
        <Callout tone="warn">
          Every change (submissions, approvals, new records) goes back to the sample data. This cannot be undone.
        </Callout>
      </Dialog>
    </div>
  )
}
