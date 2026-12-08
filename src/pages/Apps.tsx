import { useEffect, useState, type ReactNode } from 'react'
import { Button as AriaButton, Link, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components'
import { MotionConfig, motion } from 'motion/react'
import { useNavigate, useParams } from 'react-router'
import { Avatar } from '../components/ui/Avatar'
import { LinkButton } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import type { Data as IcofrData } from '../apps/icofr/data'
import { useActiveProject } from '../apps/icofr/project'
import { icofrSnapshot, icofrTasks } from '../apps/icofr/workspace'
import type { Data as ItData } from '../apps/it/data'
import { IT_STORE_KEY, IT_WORKFLOW_KEYS } from '../apps/it/meta'
import { itSnapshot, itTasks } from '../apps/it/workspace'
import { CommandPalette, type PaletteItem } from '../components/shell/CommandPalette'
import { NotificationsMenu, type ActivityItem, type WaitingItem } from '../components/shell/Notifications'
import { toast, Toasts } from '../components/ui/Toast'
import { APPS, appHome, appNames, currentApp, liveApps, thisApp, useAppNavigate, type AppEntry } from '../lib/apps'
import { cx } from '../lib/cx'
import { readSeen, writeSeen } from '../lib/prefs'
import { currentRole, currentUser, isSignedIn, roleOf, signOut, useData } from '../lib/store'
import type { TaskGroup } from '../lib/tasks'
import type { BaseData, WfCollection, WorkflowStep } from '../lib/types'
import { docHref, recentActivity, waitingOn, wfKey, type WfEntry, type WfRecord } from '../lib/workflow'
import { MiniDashboard } from './apps/MiniDashboard'
import { rise } from './apps/motion'
import { Tasklist } from './apps/Tasklist'

const MAIN = 'max-w-360 my-0 mx-auto pt-8 pb-12 px-8 max-[900px]:pt-6 max-[900px]:px-4'
const PAGE_BG = 'min-h-screen bg-[#f4f6fa] font-sans text-ink'

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform)

function AppsHeader({ greeting, children }: { greeting?: ReactNode; children: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 bg-white">
      <div className="max-w-360 mx-auto flex items-center gap-4 h-16 px-8 max-[900px]:px-4 max-[900px]:gap-2">
      <Link
        href="/apps"
        className={({ isFocusVisible }) =>
          cx(
            'flex items-center gap-3 rounded-lg text-ink text-14 leading-[20px] font-semibold no-underline outline-none',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span className="grid place-items-center w-9 h-9 rounded-[10px] bg-[linear-gradient(135deg,var(--color-brand-700),var(--color-brand-900))] text-white text-12 font-semibold tracking-[.02em]">
          AMS
        </span>
        <span className="flex flex-col max-[640px]:hidden">
          <span className="text-14 leading-[18px] font-semibold">Audit Management</span>
          <span className="text-12 leading-[16px] font-normal text-gray-700">System</span>
        </span>
      </Link>
      {greeting && (
        <>
          <span aria-hidden className="w-px h-8 bg-line-strong max-[1100px]:hidden" />
          <div className="min-w-0 max-[1100px]:hidden">{greeting}</div>
        </>
      )}
      <span className="flex-1" />
      {children}
      </div>
    </header>
  )
}

interface Workspace {
  app: AppEntry
  data: BaseData
  role: string
  home: string
  inbox: string
  keyOf: (c: WfCollection, rec: WfRecord) => string
  waiting: Array<WfEntry & { step: WorkflowStep }>
  tasks: TaskGroup[]
}

const itToday = () => new Date().toISOString().slice(0, 10)

const itKeyOf = (c: WfCollection, rec: WfRecord) => (IT_WORKFLOW_KEYS as Record<string, (rec: WfRecord) => string>)[c.type]?.(rec) ?? c.type

function useItData(skip: boolean) {
  const [data, setData] = useState<BaseData | null>(null)
  useEffect(() => {
    if (skip) return
    const raw = localStorage.getItem(IT_STORE_KEY)
    if (raw) {
      setData(JSON.parse(raw) as BaseData)
      return
    }
    import('../apps/it/data/seed.json').then((m) => setData(m.default as unknown as BaseData))
  }, [skip])
  return data
}

function useWorkspaces(d: BaseData): Workspace[] {
  const here = currentApp()
  const itData = useItData(here.id === 'it')
  const own = APPS.find((a) => a.id === here.id)
  const out: Workspace[] = own
    ? [
        {
          app: { ...own, ...here.card },
          data: d,
          role: currentRole(d),
          home: here.home,
          inbox: here.inbox,
          keyOf: wfKey,
          waiting: waitingOn(d),
          tasks: icofrTasks(d as unknown as IcofrData, currentUser(d).id),
        },
      ]
    : []
  const it = APPS.find((a) => a.id === 'it')
  if (it?.home && itData) {
    const role = itData.session?.role ?? 'ATA'
    const me = itData.users.find((u) => u.role === role)?.name ?? ''
    out.push({
      app: it,
      data: itData,
      role,
      home: it.home,
      inbox: it.home,
      keyOf: itKeyOf,
      waiting: waitingOn(itData, role, itKeyOf),
      tasks: itTasks(itData as unknown as ItData, me, itToday()),
    })
  }
  return out
}

const appShort = (ws: Workspace) => (ws.app.id === 'it' ? 'IT' : 'ICoFR')

const activityKey = (ws: Workspace, key: string) => (ws.app.id === currentApp().id ? key : `${ws.app.id}:${key}`)

type Recent = ReturnType<typeof useRecent>['recent']

function useRecent(workspaces: Workspace[]) {
  const [seen, setSeen] = useState(readSeen)
  const recent = workspaces
    .flatMap((ws) => recentActivity(ws.data).map((e) => ({ ws, e, key: activityKey(ws, e.key) })))
    .sort((a, b) => (a.e.h.at < b.e.h.at ? 1 : a.e.h.at > b.e.h.at ? -1 : 0))
    .slice(0, 24)
  const remember = (keys: string[]) => {
    setSeen(keys)
    writeSeen(keys)
  }
  return { recent, seen, remember }
}

function WorkspaceNotifications({
  workspaces,
  recent,
  seen,
  remember,
}: {
  workspaces: Workspace[]
  recent: Recent
  seen: string[]
  remember: (keys: string[]) => void
}) {
  const navigate = useAppNavigate()
  const waiting: WaitingItem[] = workspaces.flatMap((ws) =>
    ws.waiting.map(({ c, rec, step }) => {
      const last = rec.history?.[0]
      return {
        id: `${ws.app.id}:${c.coll}:${rec.id}`,
        docType: `${c.label} (${appShort(ws)})`,
        docNo: rec.nomor ?? rec.id,
        title: rec.name ?? rec.judul ?? `${c.label}${rec.ctl ? `, ${rec.ctl}` : ''}`,
        step: step.label ?? 'Approval',
        stepAt: (rec.step || 0) + 1,
        stepCount: ws.data.workflows[ws.keyOf(c, rec)]?.steps.length ?? 1,
        icon: currentApp().collIcon?.[c.type] ?? 'file',
        from: last?.user,
        at: last?.at,
        href: docHref(c, rec),
        app: ws.app.id,
      }
    }),
  )
  const activity: ActivityItem[] = recent.map(({ ws, e, key }) => ({
    id: key,
    user: e.h.user,
    action: e.h.action,
    docType: `${e.c.label} (${appShort(ws)})`,
    docNo: e.rec.nomor ?? e.rec.id,
    note: e.h.note || undefined,
    at: e.h.at,
    href: docHref(e.c, e.rec),
    unread: !seen.includes(key),
    app: ws.app.id,
  }))
  const roles = [...new Set(workspaces.map((ws) => roleOf(ws.data, ws.role).name))].join(' / ')
  return (
    <NotificationsMenu
      roleName={roles}
      waiting={waiting}
      activity={activity}
      approvalsHref={currentApp().inbox}
      emptyText={`Nothing waits on ${roles} in ${appNames(workspaces.map((ws) => ws.app))}.`}
      apps={workspaces.map((ws) => ({ id: ws.app.id, label: appShort(ws) }))}
      onOpen={(href, id) => {
        if (recent.some((r) => r.key === id) && !seen.includes(id)) remember([...seen, id])
        navigate(href)
      }}
      onMarkAllRead={(app) => {
        const keys = recent.filter((r) => !app || r.ws.app.id === app).map((r) => r.key)
        remember([...seen, ...keys.filter((k) => !seen.includes(k))])
        toast({ tone: 'info', message: app ? `${appShort(recent.find((r) => r.ws.app.id === app)!.ws)} activity marked as read.` : 'All activity marked as read.' })
      }}
    />
  )
}

const CARD_SUB: Record<string, string> = {
  it: 'IT audit (COBIT)',
  icofr: 'Financial reporting (COSO)',
  nonit: 'Operational audit (RCM)',
}

const CARD_ACCENT: Record<string, string> = {
  it: 'bg-[linear-gradient(135deg,var(--color-brand-800),var(--color-brand-950))]',
  icofr: 'bg-[linear-gradient(135deg,var(--color-brand-500),var(--color-brand-700))]',
}

function AppCard({ app, ws }: { app: AppEntry; ws?: Workspace }) {
  const live = !!ws
  const waiting = ws?.waiting.length ?? 0
  return (
    <Link
      href={ws ? ws.home : `/app/${app.id}`}
      aria-label={ws ? `Open ${app.name}${waiting ? `, ${waiting} waiting on you` : ''}` : `${app.name}, coming soon`}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'relative overflow-hidden flex items-center gap-4 min-h-24 p-5 rounded-xl border no-underline outline-none',
          'transition-[border-color,box-shadow,transform] duration-150 ease-standard',
          live
            ? 'bg-[linear-gradient(160deg,var(--color-white)_55%,var(--color-brand-50)_140%)] text-ink'
            : 'bg-[linear-gradient(160deg,var(--color-white)_55%,var(--color-gray-50)_140%)] text-ink',
          isHovered
            ? cx('shadow-[0_6px_16px_#181c2114]', live ? 'border-brand-300 -translate-y-px' : 'border-gray-300')
            : 'border-line-strong shadow-card',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      {({ isHovered }) => (
        <>
          <span
            className={cx(
              'shrink-0 grid place-items-center w-12 h-12 rounded-[10px]',
              live ? cx(CARD_ACCENT[app.id] ?? CARD_ACCENT.icofr, 'text-white shadow-[inset_0_0_0_1px_#ffffff1f]') : 'bg-gray-50 text-gray-500 shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
            )}
          >
            <Icon name={app.icon} size={22} />
          </span>
          <span className="flex-1 min-w-0 flex flex-col gap-0.5">
            <b className="text-16 leading-[24px] font-semibold tracking-[-.005em]">{app.name}</b>
            <span className="text-14 leading-[20px] text-gray-700">{CARD_SUB[app.id] ?? app.sub}</span>
            {!live ? (
              <span className="mt-2 self-start inline-flex items-center gap-1 h-6 px-2 rounded-md bg-gray-50 text-gray-700 text-12 font-medium shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
                <Icon name="clock" size={14} />
                Coming soon
              </span>
            ) : waiting > 0 ? (
              <span className="mt-2 self-start inline-flex items-center gap-1 h-6 px-2 rounded-md bg-sky-25 text-sky-700 text-12 font-medium shadow-[inset_0_0_0_1px_var(--color-sky-200)]">
                <Icon name="clock" size={14} />
                {waiting} waiting on you
              </span>
            ) : null}
          </span>
          <span
            aria-hidden
            className={cx(
              'shrink-0 grid place-items-center w-8 h-8 rounded-full transition-[background-color,color] duration-150',
              isHovered && live ? 'bg-brand-600 text-white' : 'bg-white text-gray-700 shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
            )}
          >
            <Icon name="arrow" size={16} />
          </span>
        </>
      )}
    </Link>
  )
}

export function Apps() {
  const d = useData()
  const navigate = useNavigate()
  const user = currentUser(d)
  const role = roleOf(d, currentRole(d))
  const workspaces = useWorkspaces(d)
  const { recent, seen, remember } = useRecent(workspaces)
  const project = useActiveProject(d as unknown as IcofrData)

  const goto = useAppNavigate()
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    isSignedIn(d)
  }, [d])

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

  const palette = (): PaletteItem[] => [
    ...workspaces.map((ws) => ({ section: 'Applications', label: ws.app.name, href: ws.home, icon: ws.app.icon, meta: CARD_SUB[ws.app.id] })),
    ...workspaces.flatMap((ws) =>
      ws.tasks.flatMap((g) =>
        [...g.open, ...g.inReviewItems, ...g.completed].map((t) => ({
          section: `${appShort(ws)} tasks`,
          label: t.title,
          href: t.href,
          icon: g.icon,
          meta: `${g.label}, ${t.status}`,
        })),
      ),
    ),
  ]

  return (
    <MotionConfig reducedMotion="user">
    <div className={PAGE_BG}>
      <AppsHeader
        greeting={
          <>
            <p className="m-0 text-14 leading-[20px] text-gray-700">
              Welcome, <b className="font-semibold text-ink">{user.name}</b>
            </p>
            <p className="m-0 text-12 leading-[18px] text-gray-700">Tasks and progress across your audit applications.</p>
          </>
        }
      >
        <AriaButton
          aria-label="Search projects, tasks or documents"
          onPress={() => setPaletteOpen(true)}
          className={({ isHovered, isFocusVisible }) =>
            cx(
              'flex items-center gap-2 w-80 max-[1100px]:w-60 max-[900px]:w-10 h-10 py-0 px-3 max-[900px]:px-0 max-[900px]:justify-center border-0 rounded-[10px] text-gray-700 font-sans text-14 cursor-pointer outline-none transition-[background-color,box-shadow] duration-150',
              isHovered ? 'bg-white shadow-[inset_0_0_0_1px_var(--color-brand-300)]' : 'bg-[#f4f6fa] shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
              isFocusVisible && 'shadow-focus',
            )
          }
        >
          <Icon name="search" size={18} />
          <span className="flex-1 text-start max-[900px]:hidden">Search</span>
          <kbd className="max-[900px]:hidden font-sans text-12 leading-[18px] font-medium text-gray-700 bg-white rounded-md py-0.5 px-1.5 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
            {IS_MAC ? '⌘' : 'Ctrl '}K
          </kbd>
        </AriaButton>
        <span className="grid place-items-center w-10 h-10 rounded-[10px] shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
          <WorkspaceNotifications workspaces={workspaces} recent={recent} seen={seen} remember={remember} />
        </span>
        <span aria-hidden className="w-px h-8 bg-line-strong max-[900px]:hidden" />
        <MenuTrigger>
          <AriaButton
            aria-label={`${user.name}, account menu`}
            className={({ isHovered, isFocusVisible }) =>
              cx(
                'flex items-center gap-2.5 h-11 py-0 pr-2 pl-1 border-0 rounded-[10px] bg-transparent font-sans text-ink cursor-pointer outline-none transition-[background-color] duration-150',
                isHovered && 'bg-canvas',
                isFocusVisible && 'shadow-focus',
              )
            }
          >
            <Avatar name={user.name} size="md" />
            <span className="flex max-[900px]:hidden flex-col min-w-0 text-start">
              <b className="text-14 leading-[20px] font-semibold whitespace-nowrap">{user.name}</b>
              <small className="text-12 leading-[18px] text-gray-700">
                {role.name}
                {user.unit ? `, ${user.unit}` : ''}
              </small>
            </span>
            <span className="text-gray-700">
              <Icon name="chev" size={14} />
            </span>
          </AriaButton>
          <Popover placement="bottom end" offset={6} className="min-w-50 bg-white border border-line-strong rounded-xl shadow-pop outline-none">
            <Menu
              aria-label="Account"
              onAction={(key) => {
                if (key !== 'out') return
                signOut()
                navigate('/login')
              }}
              className="flex flex-col p-1 font-sans outline-none"
            >
              <MenuItem
                id="out"
                textValue="Sign out"
                className={({ isFocused }) =>
                  cx('flex items-center gap-2 py-1.5 px-2 rounded-lg text-14 leading-[20px] text-ink cursor-pointer outline-none', isFocused && 'bg-canvas')
                }
              >
                <Icon name="logout" size={16} />
                Sign out
              </MenuItem>
            </Menu>
          </Popover>
        </MenuTrigger>
      </AppsHeader>
      <main className={MAIN}>
        <motion.div {...rise()} className="flex items-end justify-between gap-4 mb-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="m-0 text-20 leading-[28px] font-semibold tracking-[-.01em]">Applications</h1>
            <p className="m-0 text-14 leading-[20px] text-gray-700">
              {workspaces.length} of {APPS.length} available in this prototype
            </p>
          </div>
        </motion.div>
        <div className="grid grid-cols-[repeat(3,_minmax(0,_1fr))] max-[1000px]:grid-cols-[minmax(0,_1fr)] gap-4 items-stretch">
          {APPS.map((a, i) => {
            const ws = workspaces.find((w) => w.app.id === a.id)
            return (
              <motion.div key={a.id} {...rise(0.05 + i * 0.05)} className="flex flex-col [&>*]:flex-1">
                <AppCard app={ws?.app ?? a} ws={ws} />
              </motion.div>
            )
          })}
        </div>
        <div className="mt-8 grid grid-cols-[minmax(0,_2fr)_minmax(0,_1fr)] max-[1000px]:grid-cols-[minmax(0,_1fr)] gap-6 items-start">
          <motion.div {...rise(0.2)} className="min-w-0">
          <Tasklist
            apps={workspaces.map((ws) => ({ id: ws.app.id, name: ws.app.name, icon: ws.app.icon, groups: ws.tasks }))}
            roleName={role.name}
          />
          </motion.div>
          <motion.div {...rise(0.26)} className="min-w-0">
          <MiniDashboard
            cards={workspaces.map((ws) => ({
              id: ws.app.id,
              name: ws.app.name,
              icon: ws.app.icon,
              href: ws.home,
              snapshot: ws.app.id === 'it' ? itSnapshot(ws.data as unknown as ItData, itToday()) : icofrSnapshot(ws.data as unknown as IcofrData, project),
            }))}
          />
          </motion.div>
        </div>
      </main>
      <CommandPalette
        isOpen={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={paletteOpen ? palette() : []}
        onSelect={(item) => goto(item.href)}
        placeholder="Search projects, tasks or documents"
        label="Search projects, tasks or documents"
      />
      <Toasts />
    </div>
    </MotionConfig>
  )
}

export function AppPreview() {
  const { id } = useParams()
  const navigate = useAppNavigate()
  const app = APPS.find((a) => a.id === id) ?? APPS[0]
  const home = appHome(app)

  useEffect(() => {
    if (home) navigate(home, { replace: true })
  }, [home, navigate])

  if (home) return null
  return (
    <div className={PAGE_BG}>
      <AppsHeader>
        <LinkButton href="/apps" variant="ghost" icon={<Icon name="left" size={20} />}>
          Back to applications
        </LinkButton>
      </AppsHeader>
      <main className={MAIN}>
        <section className="flex flex-col items-center gap-3 max-w-160 my-0 mx-auto py-10 px-8 text-center bg-white border border-line rounded-lg">
          <span className="grid place-items-center w-12 h-12 rounded-lg bg-brand-100 text-brand-700">
            <Icon name={app.icon} size={24} />
          </span>
          <h1 className="m-0 text-20 leading-[28px] font-semibold">{app.name} is not part of the prototype</h1>
          <p className="m-0 text-14 leading-[20px] text-gray-700">
            {app.desc}
            <br />
            This prototype builds {appNames(liveApps())}.{' '}
            <Link
              href={currentApp().home}
              className={({ isHovered, isFocusVisible }) =>
                cx(
                  'text-brand-600 font-medium outline-none rounded-sm',
                  isHovered ? 'underline' : 'no-underline',
                  isFocusVisible && 'shadow-focus',
                )
              }
            >
              Open {thisApp().name}
            </Link>
          </p>
        </section>
      </main>
    </div>
  )
}
