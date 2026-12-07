import { useEffect, useState, type ReactNode } from 'react'
import { Link, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { useNavigate, useParams } from 'react-router'
import { Avatar } from '../components/ui/Avatar'
import { Button, LinkButton } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { IT_STORE_KEY, IT_WORKFLOW_KEYS } from '../apps/it/meta'
import { NotificationsMenu, type ActivityItem, type WaitingItem } from '../components/shell/Notifications'
import { Section } from '../components/ui/Panels'
import { toast, Toasts } from '../components/ui/Toast'
import { APPS, appHome, appNames, currentApp, liveApps, thisApp, useAppNavigate, type AppEntry } from '../lib/apps'
import { cx } from '../lib/cx'
import { formatDate } from '../lib/format'
import { readSeen, writeSeen } from '../lib/prefs'
import { currentRole, currentUser, isSignedIn, roleOf, signOut, useData } from '../lib/store'
import type { BaseData, WfCollection, WorkflowStep } from '../lib/types'
import { docHref, recentActivity, waitingOn, wfKey, type WfEntry, type WfRecord } from '../lib/workflow'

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
}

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
    ? [{ app: { ...own, ...here.card }, data: d, role: currentRole(d), home: here.home, inbox: here.inbox, keyOf: wfKey, waiting: waitingOn(d) }]
    : []
  const it = APPS.find((a) => a.id === 'it')
  if (it?.home && itData) {
    const role = itData.session?.role ?? 'ATA'
    out.push({ app: it, data: itData, role, home: it.home, inbox: it.home, keyOf: itKeyOf, waiting: waitingOn(itData, role, itKeyOf) })
  }
  return out
}

const appShort = (ws: Workspace) => (ws.app.id === 'it' ? 'IT' : 'ICoFR')

const activityKey = (ws: Workspace, key: string) => (ws.app.id === currentApp().id ? key : `${ws.app.id}:${key}`)

function WorkspaceNotifications({ workspaces }: { workspaces: Workspace[] }) {
  const navigate = useAppNavigate()
  const [seen, setSeen] = useState(readSeen)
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
      }
    }),
  )
  const recent = workspaces
    .flatMap((ws) => recentActivity(ws.data).map((e) => ({ ws, e, key: activityKey(ws, e.key) })))
    .sort((a, b) => (a.e.h.at < b.e.h.at ? 1 : a.e.h.at > b.e.h.at ? -1 : 0))
    .slice(0, 24)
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
  }))
  const remember = (keys: string[]) => {
    setSeen(keys)
    writeSeen(keys)
  }
  const roles = [...new Set(workspaces.map((ws) => roleOf(ws.data, ws.role).name))].join(' / ')
  return (
    <NotificationsMenu
      roleName={roles}
      waiting={waiting}
      activity={activity}
      approvalsHref={currentApp().inbox}
      emptyText={`Nothing waits on ${roles} in ${appNames(workspaces.map((ws) => ws.app))}.`}
      onOpen={(href, id) => {
        if (recent.some((r) => r.key === id) && !seen.includes(id)) remember([...seen, id])
        navigate(href)
      }}
      onMarkAllRead={() => {
        remember([...seen, ...recent.map((r) => r.key).filter((k) => !seen.includes(k))])
        toast({ tone: 'info', message: 'All activity marked as read.' })
      }}
    />
  )
}

function ApprovalRow({ ws, entry }: { ws: Workspace; entry: Workspace['waiting'][number] }) {
  const { c, rec, step } = entry
  const since = rec.history?.[0]?.at
  return (
    <Link
      href={docHref(c, rec)}
      className={({ isHovered, isFocusVisible }) =>
        cx(
          'flex items-center gap-3 py-3 px-3 rounded-xl border text-ink no-underline outline-none transition-[border-color,background-color] duration-120',
          isHovered ? 'border-brand-300 bg-gray-25' : 'border-line bg-white',
          isFocusVisible && 'shadow-focus',
        )
      }
    >
      <span className="shrink-0 grid place-items-center w-10 h-10 rounded-xl bg-brand-50 text-brand-600">
        <Icon name={currentApp().collIcon?.[c.type] ?? 'file'} size={20} />
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="flex items-center gap-2 min-w-0 text-12 leading-[18px] text-gray-700">
          <span className="shrink-0 inline-flex items-center h-5 px-1.5 rounded-md bg-canvas text-10 font-semibold tracking-[.04em] text-ink">
            {appShort(ws)}
          </span>
          <span className="overflow-hidden text-ellipsis whitespace-nowrap">
            {c.label} · {rec.nomor ?? rec.id}
          </span>
        </span>
        <b className="text-14 leading-[20px] font-semibold overflow-hidden text-ellipsis whitespace-nowrap">
          {rec.name ?? rec.judul ?? `${c.label}${rec.ctl ? `, ${rec.ctl}` : ''}`}
        </b>
        <span className="text-12 leading-[18px] text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap">
          {step.label}
          {since ? ` · since ${formatDate(since.slice(0, 10))}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-gray-700">
        <Icon name="right" size={16} />
      </span>
    </Link>
  )
}

function Approvals({ workspaces }: { workspaces: Workspace[] }) {
  const [filter, setFilter] = useState('all')
  const shown = workspaces.filter((ws) => filter === 'all' || ws.app.id === filter)
  const rows = shown.flatMap((ws) => ws.waiting.map((entry) => ({ ws, entry })))
  const total = workspaces.reduce((n, ws) => n + ws.waiting.length, 0)
  return (
    <Section
      title="My approvals"
      actions={
        <ToggleButtonGroup
          aria-label="Filter approvals by application"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[filter]}
          onSelectionChange={(keys) => setFilter(String([...keys][0]))}
          className="flex gap-0.5 p-0.5 rounded-lg bg-canvas"
        >
          {[{ id: 'all', label: 'All', n: total }, ...workspaces.map((ws) => ({ id: ws.app.id, label: ws.app.id === 'it' ? 'IT' : 'ICoFR', n: ws.waiting.length }))].map(
            (t) => (
              <ToggleButton
                key={t.id}
                id={t.id}
                className={({ isSelected, isHovered, isFocusVisible }) =>
                  cx(
                    'inline-flex items-center gap-1.5 h-7 px-2.5 border-0 rounded-md font-sans text-12 font-medium cursor-pointer outline-none',
                    isSelected ? 'bg-white text-ink shadow-card' : cx('bg-transparent', isHovered ? 'text-ink' : 'text-gray-700'),
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                {t.label}
                <span className="tabular-nums text-gray-700">{t.n}</span>
              </ToggleButton>
            ),
          )}
        </ToggleButtonGroup>
      }
    >
      {rows.length ? (
        <div className="grid grid-cols-2 max-[900px]:grid-cols-1 gap-2">
          {rows.map(({ ws, entry }) => (
            <ApprovalRow key={`${ws.app.id}:${entry.c.coll}:${entry.rec.id}`} ws={ws} entry={entry} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <span className="grid place-items-center w-10 h-10 rounded-full bg-green-50 text-green-600">
            <Icon name="tick" size={20} />
          </span>
          <b className="text-14 leading-[20px] font-semibold">Nothing waits on you</b>
          <span className="text-12 leading-[18px] text-gray-700">Approvals for your role show here as soon as a document reaches you.</span>
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
        {shown.map((ws) => (
          <Link
            key={ws.app.id}
            href={ws.inbox}
            className={({ isHovered, isFocusVisible }) =>
              cx(
                'inline-flex items-center gap-1 text-brand-600 text-14 font-semibold outline-none rounded-sm',
                isHovered ? 'underline' : 'no-underline',
                isFocusVisible && 'shadow-focus',
              )
            }
          >
            Open the {ws.app.name} approval desk
            <Icon name="arrow" size={16} />
          </Link>
        ))}
      </div>
    </Section>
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
  const firstName = user.name.split(/\s+/)[0]
  const total = workspaces.reduce((n, ws) => n + ws.waiting.length, 0)

  useEffect(() => {
    isSignedIn(d)
  }, [d])

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink">
      <AppsHeader>
        <WorkspaceNotifications workspaces={workspaces} />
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
          <span className="text-14 leading-[20px] font-medium text-brand-600">One account, three audit applications</span>
          <h1 className="m-0 text-40 leading-[50px] font-semibold tracking-[-.02em]">Where do you want to work, {firstName}?</h1>
          <p className="m-0 text-14 leading-[20px] text-gray-700">
            {total
              ? `${total} document${total === 1 ? '' : 's'} wait${total === 1 ? 's' : ''} on you. Pick an application, or go straight to an approval below.`
              : 'Nothing waits on you right now. Pick an application to continue working.'}
          </p>
        </div>
        <div className="grid grid-cols-[repeat(3,_minmax(0,_1fr))] max-[1000px]:grid-cols-[minmax(0,_1fr)] gap-4 items-stretch">
          {APPS.map((a) => {
            const ws = workspaces.find((w) => w.app.id === a.id)
            return <AppCard key={a.id} app={ws?.app ?? a} ws={ws} />
          })}
        </div>
        <div className="mt-10">
          <Approvals workspaces={workspaces} />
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
