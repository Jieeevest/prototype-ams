import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { useNavigate, useParams } from 'react-router'
import { Avatar } from '../components/ui/Avatar'
import { Button, LinkButton } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import type { Data as IcofrData } from '../apps/icofr/data'
import { useActiveProject } from '../apps/icofr/project'
import { icofrSnapshot, icofrTasks } from '../apps/icofr/workspace'
import type { Data as ItData } from '../apps/it/data'
import { IT_STORE_KEY, IT_WORKFLOW_KEYS } from '../apps/it/meta'
import { itSnapshot, itTasks } from '../apps/it/workspace'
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
import { Tasklist } from './apps/Tasklist'

const MAIN = 'max-w-288 my-0 mx-auto py-12 px-8 max-[900px]:py-8 max-[900px]:px-4'

function AppsHeader({ children }: { children: ReactNode }) {
  return (
    <header className="flex items-center gap-3 min-h-17 py-3 px-8 max-[900px]:py-2 max-[900px]:px-4 bg-white border-b border-b-line">
      <Link
        href="/apps"
        className={({ isFocusVisible }) =>
          cx(
            'flex items-center gap-3 rounded-lg text-ink text-14 leading-[20px] font-semibold no-underline outline-none',
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        <span className="grid place-items-center w-8 h-8 rounded-lg bg-brand-600 text-white text-12 font-medium">AMS</span>
        Audit Management System
      </Link>
      <span className="flex-1" />
      {children}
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
        docType: `${appShort(ws)} · ${c.label}`,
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
    docType: `${appShort(ws)} · ${e.c.label}`,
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
  it: 'IT audit · COBIT',
  icofr: 'Financial reporting · COSO',
  nonit: 'Operational audit · RCM',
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
          'group flex items-center gap-4 p-5 rounded-2xl border no-underline outline-none transition-[border-color,box-shadow,background-color] duration-200',
          'bg-white text-ink',
          !live && 'border-dashed',
          isHovered ? (live ? 'border-brand-300 shadow-pop' : 'border-gray-400') : live ? 'border-line shadow-card' : 'border-line-strong',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      <span
        className={cx(
          'shrink-0 grid place-items-center w-12 h-12 rounded-xl',
          live ? 'bg-brand-900 text-white' : 'bg-canvas text-gray-700',
        )}
      >
        <Icon name={app.icon} size={22} />
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <b className="text-18 leading-[26px] font-semibold">{app.name}</b>
        <span className="text-12 leading-[18px] text-gray-700">{CARD_SUB[app.id] ?? app.sub}</span>
        {!live ? (
          <span className="mt-1.5 self-start inline-flex items-center gap-1 h-6 px-2 rounded-full bg-line text-gray-700 text-12 font-medium">
            <Icon name="clock" size={14} />
            Coming soon
          </span>
        ) : waiting > 0 ? (
          <span className="mt-1.5 self-start inline-flex items-center gap-1 h-6 px-2 rounded-full bg-sky-25 text-sky-700 text-12 font-medium">
            <Icon name="clock" size={14} />
            {waiting} waiting on you
          </span>
        ) : null}
      </span>
      <span
        aria-hidden
        className={cx(
          'shrink-0 grid place-items-center w-9 h-9 rounded-full transition-[background-color,color,transform] duration-200 group-hover:[transform:translateX(2px)]',
          live ? 'bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white' : 'bg-canvas text-gray-700',
        )}
      >
        <Icon name="arrow" size={18} />
      </span>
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
  const firstName = user.name.split(/\s+/)[0]
  const total = workspaces.reduce((n, ws) => n + ws.waiting.length, 0)
  const todo = workspaces.reduce((n, ws) => n + ws.tasks.reduce((m, g) => m + g.open.length, 0), 0)

  useEffect(() => {
    isSignedIn(d)
  }, [d])

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink">
      <AppsHeader>
        <WorkspaceNotifications workspaces={workspaces} recent={recent} seen={seen} remember={remember} />
        <div className="flex max-[900px]:hidden items-center gap-3 h-9 py-0 pr-3 pl-1 rounded-full shadow-[inset_0_0_0_1px_var(--color-line)]">
          <Avatar name={user.name} size="md" />
          <span className="flex flex-col min-w-0">
            <b className="text-14 leading-[20px] font-semibold whitespace-nowrap">{user.name}</b>
            <small className="text-12 leading-[18px] text-gray-700">
              {role.name}
              {user.unit ? ` · ${user.unit}` : ''}
            </small>
          </span>
        </div>
        <Button
          variant="secondary"
          icon={<Icon name="logout" size={20} />}
          onPress={() => {
            signOut()
            navigate('/login')
          }}
          aria-label="Sign out"
        >
          <span className="inline max-[900px]:hidden">Sign out</span>
        </Button>
      </AppsHeader>
      <main className={MAIN}>
        <div className="flex flex-col gap-2 mb-8">
          <span className="text-14 leading-[20px] font-medium text-brand-600">One account for your audit applications</span>
          <h1 className="m-0 text-40 leading-[50px] font-semibold tracking-[-.02em]">Where do you want to work, {firstName}?</h1>
          <p className="m-0 text-14 leading-[20px] text-gray-700">
            {todo || total ? 'Pick an application, or start from your tasks below.' : 'Nothing waits on you right now. Pick an application to continue working.'}
          </p>
        </div>
        <div className="grid grid-cols-[repeat(3,_minmax(0,_1fr))] max-[1000px]:grid-cols-[minmax(0,_1fr)] gap-4 items-stretch">
          {APPS.map((a) => {
            const ws = workspaces.find((w) => w.app.id === a.id)
            return <AppCard key={a.id} app={ws?.app ?? a} ws={ws} />
          })}
        </div>
        <div className="mt-10 grid grid-cols-[minmax(0,_2fr)_minmax(0,_1fr)] max-[1000px]:grid-cols-[minmax(0,_1fr)] gap-6 items-start">
          <Tasklist
            apps={workspaces.map((ws) => ({ id: ws.app.id, name: ws.app.name, groups: ws.tasks }))}
            roleName={role.name}
          />
          <MiniDashboard
            cards={workspaces.map((ws) => ({
              id: ws.app.id,
              name: ws.app.name,
              icon: ws.app.icon,
              href: ws.home,
              snapshot: ws.app.id === 'it' ? itSnapshot(ws.data as unknown as ItData, itToday()) : icofrSnapshot(ws.data as unknown as IcofrData, project),
            }))}
          />
        </div>
      </main>
      <Toasts />
    </div>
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
    <div className="min-h-screen bg-canvas font-sans text-ink">
      <AppsHeader>
        <LinkButton href="/apps" variant="ghost" icon={<Icon name="left" size={20} />}>
          Back to applications
        </LinkButton>
      </AppsHeader>
      <main className={MAIN}>
        <section className="flex flex-col items-center gap-3 max-w-160 my-0 mx-auto py-10 px-8 text-center bg-white border border-line rounded-2xl">
          <span className="grid place-items-center w-12 h-12 rounded-2xl bg-brand-100 text-brand-700">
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
