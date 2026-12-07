import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { saveDraft } from '../../lib/draft'
import { formatDate, nowStamp } from '../../lib/format'
import type { FieldSpec } from '../../lib/query'
import { byId, isActive, text } from '../../lib/records'
import { collection, currentRole, currentUser, roleOf, store, useData, type Data } from '../../lib/store'
import { canSubmit, listWorkflow, missingFields, pushHistory, setEditLock } from '../../lib/workflow'
import { ListView } from '../list/ListView'
import { Gap } from '../review/Annotations'
import { Button } from '../ui/Button'
import { CheckboxField } from '../ui/CheckboxField'
import { DataTable, PickTable } from '../ui/DataTable'
import { DetailPage, DocLink, NotFound } from '../ui/Detail'
import { Dialog } from '../ui/Dialog'
import { EditSelect, EditText, SaveDraftButton, editLock } from '../ui/Editable'
import { FieldGrid } from '../ui/FieldGrid'
import { Icon } from '../ui/Icon'
import { PageHeader } from '../ui/PageHeader'
import { Callout, Section, Stack } from '../ui/Panels'
import { StatusPill } from '../ui/StatusPill'
import { Meta } from '../ui/Tag'
import { TabPanel, Tabs } from '../ui/Tabs'
import { TextField } from '../ui/TextField'
import { toast } from '../ui/Toast'
import { WorkflowPanel } from '../workflow/WorkflowPanel'
import { listed, masterConfig, masterHref, records, type Entity, type FieldDef, type MapDef, type MdRecord, type Opt } from './config'
import { useRecordDraft } from './useRecordDraft'

function nextNomor(prefix: string, existing: Array<string | undefined>) {
  const max = existing.reduce<number>((top, nomor) => {
    const n = nomor?.startsWith(`${prefix}-`) ? Number(nomor.slice(prefix.length + 1)) : NaN
    return Number.isFinite(n) && n > top ? n : top
  }, 0)
  return `${prefix}-${String(max + 1).padStart(4, '0')}`
}

function duplicateName(name: string, rows: MdRecord[], selfId?: string) {
  const norm = (value?: string) => (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  const same = rows.find((r) => r.id !== selfId && norm(r.name) === norm(name) && norm(name) !== '')
  return same ? `${same.id} already has the name "${same.name}".` : undefined
}

function parentConflicts(ids: string[], parentOf: (id: string) => string | undefined, selfId: string) {
  return ids.flatMap((id) => {
    const parent = parentOf(id)
    return parent && parent !== selfId ? [`${id} is already mapped to ${parent}. Unmap it there first.`] : []
  })
}

function unmapFirst(children: Array<{ label: string; ids: string[] }>, warnings: string[] = []) {
  return {
    errors: children
      .filter((c) => c.ids.length)
      .map((c) => `Unmap ${c.ids.length} ${c.label} first: ${c.ids.join(', ')}.`),
    warnings,
  }
}

function approvalRoles(d: Data) {
  return d.workflows.md.steps.map((step) => roleOf(d, step.role).name).join(', then ')
}

function CreateDialog({ entity, onClose }: { entity: Entity; onClose: () => void }) {
  const d = useData()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const rows = records(d, entity.coll)
  const codeTaken = rows.some((r) => r.id.toLowerCase() === code.trim().toLowerCase())
  const duplicate = duplicateName(name, rows)
  const create = () => {
    const id = code.trim()
    store.update((data) => {
      const list = records(data, entity.coll)
      const rec = {
        ...structuredClone(entity.blank ?? {}),
        id,
        name: name.trim(),
        nomor: nextNomor(
          entity.prefix,
          list.map((r) => r.nomor),
        ),
        status: 'New',
        step: -1,
        active: 'Aktif',
        source: 'BRISMA',
        history: [],
      } as MdRecord
      pushHistory(data, rec, 'Create', `Dibuat di BRISMA${duplicate ? ` · peringatan: ${duplicate}` : ''}`)
      ;((data as unknown as Record<string, MdRecord[]>)[entity.coll] ??= []).push(rec)
    })
    toast({
      tone: 'ok',
      title: `${entity.title} created`,
      message: `${id} is a draft. Fill in the fields, map it, then Submit for Approval.`,
    })
    onClose()
    navigate(masterHref(entity.key, id))
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Create MD ${entity.title}`}
      isDismissable={!code && !name}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button isDisabled={!code.trim() || !name.trim() || codeTaken} onPress={create}>
            Create draft
          </Button>
        </>
      )}
    >
      <TextField
        label={entity.key === 'user' ? 'ID' : `Kode ${entity.title}`}
        isRequired
        size="md"
        value={code}
        onChange={setCode}
        autoFocus
        errorMessage={codeTaken ? 'This code is already used.' : undefined}
        isInvalid={codeTaken}
      />
      <TextField label={`Nama ${entity.title}`} isRequired size="md" value={name} onChange={setName} />
      {duplicate && <Callout tone="warn">{duplicate} You can still create it.</Callout>}
      <Callout>
        Nomor is given by the system. The new record goes through {approvalRoles(d)} before it is used.
      </Callout>
    </Dialog>
  )
}

type ActiveState = 'Aktif' | 'Tidak Aktif'

function ActiveDialog({
  entity,
  rec,
  to,
  onClose,
}: {
  entity: Entity
  rec: MdRecord
  to: ActiveState
  onClose: () => void
}) {
  const d = useData()
  const [reason, setReason] = useState('')
  const reactivate = to === 'Aktif'
  const check = reactivate
    ? { errors: [] as string[], warnings: [] as string[] }
    : unmapFirst(entity.children?.(d, rec) ?? [], entity.reuse?.(d, rec) ?? [])
  return (
    <Dialog
      isOpen
      isDismissable={!reason}
      onOpenChange={(open) => !open && onClose()}
      title={`${reactivate ? 'Reactivate' : 'Deactivate'} ${text(rec.nomor ?? rec.id)}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            variant={reactivate ? 'primary' : 'danger'}
            isDisabled={!reason.trim() || check.errors.length > 0}
            onPress={() => {
              store.update((data) => {
                const target = records(data, entity.coll).find((r) => r.id === rec.id)
                if (target) {
                  target.pendingActive = to
                  target.activeReason = reason.trim()
                  target.status = 'In Review'
                  target.step = 0
                  pushHistory(
                    data,
                    target,
                    `Submit for Approval (${reactivate ? 'Reactivate' : 'Deactivate'})`,
                    reason.trim(),
                  )
                }
              })
              toast({
                tone: 'ok',
                title: 'Submitted for approval',
                message: `${text(rec.id)} ${reactivate ? 'reactivates' : 'deactivates'} once the approval chain approves it.`,
              })
              close()
            }}
          >
            {reactivate ? 'Reactivate' : 'Deactivate'}
          </Button>
        </>
      )}
    >
      {check.errors.map((message) => (
        <Callout key={message} tone="error">
          {message}
        </Callout>
      ))}
      {check.warnings.map((message) => (
        <Callout key={message} tone="warn">
          {message}
        </Callout>
      ))}
      {reactivate && entity.maps.some((m) => m.set) && (
        <Callout>After reactivation, map the related records again with Lookup (BRD Reaktivasi).</Callout>
      )}
      <Callout>The request goes to {approvalRoles(d)}; the status changes when it is approved.</Callout>
      <TextField label="Justifikasi" isRequired rows={3} value={reason} onChange={setReason} autoFocus />
    </Dialog>
  )
}

function MappingDialog({
  map,
  target,
  coll,
  rec,
  onClose,
}: {
  map: MapDef
  target: Entity
  coll: string
  rec: MdRecord
  onClose: () => void
}) {
  const d = useData()
  const [picked, setPicked] = useState(map.get(d, rec))
  const candidates = listed(d, target.coll).filter(
    (r) => r.id !== rec.id && (isActive(r) || picked.includes(r.id)) && (!map.filter || map.filter(r, rec)),
  )
  const conflicts = map.parentOf ? parentConflicts(picked, (id) => map.parentOf?.(d, id), rec.id) : []
  const tooMany = map.one && picked.length > 1
  const save = () => {
    store.update((data) => {
      const target = records(data, coll).find((r) => r.id === rec.id)
      if (target) {
        map.set?.(data, target, picked)
        masterConfig().deriveAll?.(data)
        pushHistory(data, target, `Mapping ${map.title}`, picked.join(', ') || 'semua dilepas (unmapping)')
      }
    })
    setEditLock(rec.id, false)
    toast({ tone: 'ok', title: 'Mapping saved', message: `${map.title}: ${picked.length} mapped.` })
    onClose()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Lookup ${map.title}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button isDisabled={conflicts.length > 0 || !!tooMany} onPress={save}>
            Save mapping
          </Button>
        </>
      )}
    >
      <Callout>Only active records are listed. Tick to map, untick to unmap.</Callout>
      {conflicts.map((message) => (
        <Callout key={message} tone="error">
          {message}
        </Callout>
      ))}
      {tooMany && <Callout tone="error">Pick one {map.title}.</Callout>}
      <PickTable
        label={`Lookup ${map.title}`}
        rows={candidates as Array<MdRecord & { name?: string }>}
        picked={picked}
        onChange={setPicked}
        empty="No active record to map."
        columns={[
          { id: 'id', header: 'Kode', cell: (r) => r.id },
          { id: 'name', header: 'Nama', cell: (r) => text(r.name ?? r.desc) },
          { id: 'nomor', header: 'Nomor', cell: (r) => text(r.nomor ?? '-') },
        ]}
      />
    </Dialog>
  )
}

function viewValue(field: FieldDef, rec: MdRecord, d: Data) {
  if (field.view) return field.view(rec, d)
  const value = rec[field.k]
  const options = field.opts?.(d) ?? []
  const label = (key: string) => {
    const match = options.find((o) => (Array.isArray(o) ? o[0] === key : o === key)) ?? key
    return Array.isArray(match) ? match[1] : match
  }
  return Array.isArray(value)
    ? value.length
      ? value.map((v) => label(String(v))).join(', ')
      : '-'
    : value == null || value === ''
      ? '-'
      : label(String(value))
}

function FieldValue({
  field,
  d,
  edit,
  cur,
  set,
}: {
  field: FieldDef
  d: Data
  edit: boolean
  cur: MdRecord
  set: (key: string, value: unknown) => void
}) {
  if (!edit) return <>{viewValue(field, cur, d)}</>
  const value = cur[field.k]
  if (field.kind === 'multi') {
    const options: Opt[] = field.opts?.(d) ?? []
    return (
      <CheckboxField
        label={field.label}
        columns={2}
        value={(Array.isArray(value) ? value : []).map(String)}
        onChange={(next) => set(field.k, field.k === 'cosoPrinciples' ? next.map(Number) : next)}
        items={options.map((o) => (Array.isArray(o) ? { id: o[0], label: o[1] } : { id: o, label: o }))}
      />
    )
  }
  return field.kind === 'select' ? (
    <EditSelect
      edit
      label={field.label}
      value={value == null ? undefined : String(value)}
      options={field.opts?.(d) ?? []}
      onChange={(next) => set(field.k, next)}
    />
  ) : (
    <EditText
      edit
      label={field.label}
      rows={field.kind === 'area' ? 3 : undefined}
      type={field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : undefined}
      value={text(value)}
      onChange={(next) => set(field.k, next)}
    />
  )
}

type Pending = { to: ActiveState } | { map: MapDef } | null

function RecordPage({ entity, rec }: { entity: Entity; rec: MdRecord }) {
  const d = useData()
  const entities = masterConfig().entities()
  const draft = useRecordDraft(rec)
  const [pending, setPending] = useState<Pending>(null)
  const role = currentRole(d)
  const canEdit = canSubmit(d, 'md', rec)
  const cur: MdRecord = { ...rec, ...draft.draft }
  const external = rec.source !== 'BRISMA'
  const visible = (field: FieldDef) => !field.when || field.when(cur, d)
  const editable = (field: FieldDef) => canEdit && !field.auto && !(field.ext && external)
  const maps = entity.maps.filter((m) => !m.when || m.when(cur, d))
  const save = () => {
    if (!text(cur.name).trim()) return toast({ tone: 'err', message: `Nama ${entity.title} is required.` })
    saveDraft<MdRecord>(entity.coll, rec.id, draft.draft, (target, values) => {
      Object.assign(target, values)
      masterConfig().derive?.(d, entity.key, target)
    })
    draft.clear()
  }
  const reopen = () => {
    store.update((data) => {
      const target = records(data, entity.coll).find((r) => r.id === rec.id)
      if (target) {
        target.status = 'Draft'
        target.step = -1
        pushHistory(data, target, 'Open change', 'Perubahan master data dibuka oleh Admin BRISMA.')
      }
    })
    toast({ tone: 'info', message: `${rec.id} is a draft again. Change it, save, then Submit for Approval.` })
  }
  const checks = () => {
    const errors: string[] = []
    if (draft.dirty) errors.push('Save the draft first.')
    const missing = missingFields(
      rec,
      entity.sections
        .flatMap((s) => s.fields)
        .filter((f) => f.required && !f.auto && visible(f))
        .map((f): [string, string] => [f.k, f.label]),
    )
    if (missing.length) errors.push(`Wajib diisi: ${missing.join(', ')}.`)
    for (const map of maps) {
      if (map.set && map.required?.(rec, d) && !map.get(d, rec).length) errors.push(`Map at least one ${map.title} (Lookup).`)
    }
    const duplicate = duplicateName(text(rec.name), records(d, entity.coll), rec.id)
    return { errors, warnings: duplicate ? [`Nama duplikat: ${duplicate}`] : [] }
  }
  const isAdmin = role === 'ADM'
  const settled = rec.status === 'Approved' && !rec.pendingActive
  const actions = isAdmin && (
    <>
      {canEdit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
      {canEdit && draft.dirty && (
        <Button variant="ghost" onPress={draft.clear}>
          Discard
        </Button>
      )}
      {settled && isActive(rec) && (
        <Button variant="secondary" icon={<Icon name="edit" size={18} />} onPress={reopen}>
          Change
        </Button>
      )}
      {settled && (
        <Button
          variant={isActive(rec) ? 'danger' : 'secondary'}
          onPress={() => setPending({ to: isActive(rec) ? 'Tidak Aktif' : 'Aktif' })}
        >
          {isActive(rec) ? 'Deactivate' : 'Reactivate'}
        </Button>
      )}
    </>
  )
  const lock = !canEdit && isAdmin ? editLock(d, entity.coll, canEdit, rec, `${entity.title} ${rec.id}`) : undefined
  return (
    <DetailPage
      kicker={`Master Data · ${entity.title} · ${text(rec.nomor) || rec.id}`}
      title={text(rec.name || rec.desc || rec.id)}
      statuses={[text(rec.status), text(rec.active) || 'Aktif'].filter(Boolean)}
      meta={<Meta icon="link">Sumber: {text(rec.source) || entity.source}</Meta>}
      actions={actions}
    >
      <Stack>
        <WorkflowPanel coll={entity.coll} rec={rec} checks={checks} />
        {lock && <Callout>{lock}</Callout>}
        {!!rec.activeReason && (
          <Callout tone={rec.pendingActive ? 'warn' : 'info'}>
            Justifikasi {rec.pendingActive ? `${text(rec.pendingActive)} (menunggu persetujuan)` : 'status'}:{' '}
            {text(rec.activeReason)}
          </Callout>
        )}
        {entity.sections.map((section) => {
          const fields = section.fields.filter(visible)
          return fields.length ? (
            <Section key={section.title} title={section.title}>
              <FieldGrid
                columns="auto"
                fields={fields.map((f) => ({
                  label: `${f.label}${editable(f) && f.required ? ' *' : ''}`,
                  full: f.full || (editable(f) && f.kind === 'multi'),
                  value: <FieldValue field={f} d={d} edit={editable(f)} cur={cur} set={draft.set} />,
                }))}
              />
            </Section>
          ) : null
        })}
        {maps.map((map) => (
          <MapSection
            key={map.title}
            map={map}
            target={entities[map.target]}
            d={d}
            rec={rec}
            edit={canEdit && !!map.set}
            onLookup={() => setPending({ map })}
          />
        ))}
        {masterConfig().extraSections?.(d, entity.key, rec, canEdit, draft.get, draft.set)}
      </Stack>
      {pending && 'to' in pending && (
        <ActiveDialog entity={entity} rec={rec} to={pending.to} onClose={() => setPending(null)} />
      )}
      {pending && 'map' in pending && (
        <MappingDialog
          map={pending.map}
          target={entities[pending.map.target]}
          coll={entity.coll}
          rec={rec}
          onClose={() => setPending(null)}
        />
      )}
    </DetailPage>
  )
}

function MapSection({
  map,
  target,
  d,
  rec,
  edit,
  onLookup,
}: {
  map: MapDef
  target: Entity
  d: Data
  rec: MdRecord
  edit: boolean
  onLookup: () => void
}) {
  const ids = map.get(d, rec)
  const rows = ids.map((id) => listed(d, target.coll).find((r) => r.id === id) ?? ({ id, name: '(tidak ditemukan)' } as MdRecord))
  return (
    <Section
      title={`${map.title}${map.set ? '' : ' (view only)'}`}
      actions={
        edit && (
          <Button variant="secondary" size="sm" icon={<Icon name="search" size={16} />} onPress={onLookup}>
            Lookup {map.title}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3 min-w-0">
        {edit && map.required?.(rec, d) && !ids.length && (
          <Callout tone="warn">Map at least one {map.title} before Submit for Approval.</Callout>
        )}
        <DataTable
          label={map.title}
          rowKey={(r) => r.id}
          rows={rows}
          empty={`Belum ada ${map.title} yang dipetakan.`}
          columns={[
            { id: 'nomor', header: 'Nomor', nowrap: true, cell: (r) => text(r.nomor) || '-' },
            { id: 'kode', header: 'Kode', nowrap: true, cell: (r) => <DocLink href={masterHref(target.key, r.id)}>{r.id}</DocLink> },
            { id: 'name', header: 'Nama / Deskripsi', cell: (r) => text(r.name || r.desc) },
            { id: 'st', header: 'Status', cell: (r) => <StatusPill label={text(r.active) || 'Aktif'} size="sm" /> },
          ]}
        />
      </div>
    </Section>
  )
}

function syncMaster(d: Data, entity: Entity) {
  const rows = listed(d, entity.coll)
  const rejected = rows.filter((r) => !text(r.name).trim())
  const entry = {
    at: nowStamp(),
    coll: entity.coll,
    source: entity.source,
    received: rows.length,
    errors: rejected.length,
    user: currentUser(d).name,
  }
  store.update((data) => {
    const withSync = data as Data & { mdSync?: MdSync[] }
    withSync.mdSync = [entry, ...(withSync.mdSync ?? [])]
  })
  toast({
    tone: rejected.length ? 'err' : 'ok',
    title: `Sync from ${entity.source}`,
    message: rejected.length
      ? `${rows.length - rejected.length} of ${rows.length} records received; ${rejected.length} rejected (Nama kosong). Logged.`
      : `${rows.length} records received and kept active. Logged in the sync log.`,
  })
}

interface MdSync {
  at: string
  coll: string
  source: string
  received: number
  errors: number
  user: string
}

export interface ListSpec {
  noun: [string, string]
  title: string | ((rec: MdRecord) => string)
  sub?: string | ((rec: MdRecord) => string)
  quick?: string
  pins?: string[]
  tags?: string[]
  avatar?: boolean
  fields: FieldSpec<MdRecord>[]
  cols: Array<{ h: string; f: (rec: MdRecord) => ReactNode }>
}

interface ExtraTab {
  id: string
  label: string
  sub: string
  render(d: Data): ReactNode
}

export function MasterListPage({
  order,
  lists,
  notes = {},
  tabGaps = {},
  sourceLabel = (source) => source,
  headGap,
  extraTab,
  icon = 'nv-data',
}: {
  order: string[]
  lists(d: Data): Record<string, ListSpec>
  notes?: Partial<Record<string, ['info' | 'warn', string]>>
  tabGaps?: Partial<Record<string, Array<[string, string]>>>
  sourceLabel?: (source: string) => string
  headGap?: ReactNode
  extraTab?: ExtraTab
  icon?: string
}) {
  const params = useParams()
  const navigate = useNavigate()
  const d = useData()
  const [adding, setAdding] = useState(false)
  const onExtra = !!extraTab && params.type === extraTab.id
  const entities = masterConfig().entities()
  const key = params.type && params.type in entities ? params.type : order[0]
  const entity = entities[key]
  const spec = lists(d)[key]
  const cell = (field: string | ((rec: MdRecord) => string) | undefined, rec: MdRecord) =>
    typeof field === 'function' ? field(rec) : field ? text(rec[field]) : ''
  const workflow = listWorkflow(d, entity.coll)
  const note = notes[key]
  const synced = collection<MdSync>(d, 'mdSync').find((s) => s.coll === entity.coll)
  const isAdmin = currentRole(d) === 'ADM'
  return (
    <div>
      <PageHeader
        kicker="Library and reference"
        title="Reference: Master Data"
        sub={
          onExtra ? (
            extraTab.sub
          ) : (
            <>
              {`${entity.brd}${entity.sop ? ` · ${entity.sop}` : ''} · Sumber data: ${sourceLabel(entity.source)}`}
              {synced ? ` · Sinkron terakhir ${formatDate(synced.at)} (${synced.received} record, ${synced.errors} error)` : ''}{' '}
              {headGap}
            </>
          )
        }
        actions={
          !onExtra && (
            <>
              <Button variant="secondary" icon={<Icon name="refresh" size={20} />} onPress={() => syncMaster(d, entity)}>
                Sync from {entity.source === 'Sistem eksternal' ? 'external system' : entity.source}
              </Button>
              <Button
                icon={<Icon name="plus" size={20} />}
                onPress={() =>
                  isAdmin
                    ? setAdding(true)
                    : toast({ tone: 'err', message: 'The Admin BRISMA manages master data. Switch role in the top bar.' })
                }
              >
                Add {entity.title}
              </Button>
            </>
          )
        }
      />
      <Tabs
        label="Master data"
        items={[
          ...order.map((k) => ({ id: k, label: entities[k].title, count: listed(d, entities[k].coll).length })),
          ...(extraTab ? [{ id: extraTab.id, label: extraTab.label }] : []),
        ]}
        selectedKey={onExtra ? extraTab.id : key}
        onSelectionChange={(selected) => navigate(masterHref(String(selected)))}
      >
        {[...order, ...(extraTab ? [extraTab.id] : [])].map((tab) => (
          <TabPanel key={tab} id={tab}>
            {extraTab && tab === extraTab.id && onExtra && <div className="pt-4">{extraTab.render(d)}</div>}
            {tab === key && !onExtra && (
              <div className="flex flex-col gap-4 min-w-0 pt-4">
                {note && <Callout tone={note[0]}>{note[1]}</Callout>}
                {tabGaps[key]?.map(([ids, gap]) => <Gap key={ids} ids={ids} note={gap} />)}
                <ListView
                  key={key}
                  id={`ref-${key}`}
                  rows={listed(d, entity.coll)}
                  fields={spec.fields}
                  noun={spec.noun}
                  quick={spec.quick}
                  pins={spec.pins}
                  href={(rec) => masterHref(key, rec.id)}
                  {...workflow}
                  card={(rec) => ({
                    code: rec.id,
                    title: cell(spec.title, rec),
                    sub: cell(spec.sub, rec),
                    icon,
                    tags: spec.tags,
                    people: spec.avatar ? [text(rec.name)] : undefined,
                    status: [
                      ...(spec.quick && spec.fields.some((f) => f.k === spec.quick && f.tone) ? [spec.quick] : []),
                      'aktif',
                      'status',
                    ],
                    facts: [
                      ['Nomor', text(rec.nomor) || '-'],
                      ...spec.cols.map((c): [string, ReactNode] => [c.h, c.f(rec)]),
                    ],
                  })}
                />
              </div>
            )}
          </TabPanel>
        ))}
      </Tabs>
      {adding && <CreateDialog entity={entity} onClose={() => setAdding(false)} />}
    </div>
  )
}

export function MasterRecord() {
  const { type, id } = useParams()
  const d = useData()
  const entities = masterConfig().entities()
  const entity = type && type in entities ? entities[type] : undefined
  const rec = entity ? byId(collection<MdRecord>(d, entity.coll), id) : undefined
  return !entity || !rec ? (
    <NotFound what="Master data record" back={masterHref(entity ? entity.key : '')} />
  ) : (
    <RecordPage key={rec.id} entity={entity} rec={rec} />
  )
}
