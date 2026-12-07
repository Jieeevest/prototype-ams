import { useState, type ReactNode } from 'react'
import { Button as AriaButton, Label, Radio, RadioGroup } from 'react-aria-components'
import { Button } from '../../../../components/ui/Button'
import { DataTable, NameCode, PickTable } from '../../../../components/ui/DataTable'
import { DateField, type DateRangeValue } from '../../../../components/ui/DateRangeField'
import { MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { FormField, FormGrid, LockedValue } from '../../../../components/ui/FormSection'
import { FileField } from '../../../../components/ui/FileField'
import { Icon } from '../../../../components/ui/Icon'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Tag } from '../../../../components/ui/Tag'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { formatDate, nowStamp } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { Mapa, Pat, Project, ProjectDasar } from '../../data/types'
import type { Data } from '../../data'
import { PROTOTYPE_DATE, names, nextNo } from '../../lookups'
import { nextLiniId } from '../../kesiapan'
import { NON_PAT_KIND, PROJECT_KINDS, defaultScoping, mapaOfProject } from '../../project'
import { DONE_REMEDIATION } from '../../workflow'
import { UploadDialog } from '../au/UploadDialog'
import { PeoplePicker } from '../mapa/common'
import {
  REMOVAL_KIND,
  SUBCYCLE_COLUMNS,
  auSubCycleIds,
  duplicatesInOtherPats,
  isItgcProcess,
  mapaOfOtherPats,
  scopingStale,
  subCyclesOf,
  userOptions,
} from './shared'

export function ScopeDialog({ pat, create, onClose }: { pat: Pat; create: boolean; onClose: () => void }) {
  const d = useData()
  const n = names(d)
  const [bc, setBc] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const options: Array<[string, string]> = []
  const seen = new Set<string>()
  for (const au of d.au.filter((a) => a.active === 'Aktif' && a.status === 'Approved'))
    for (const c of au.cycles) {
      if (!seen.has(c)) options.push([c, `${au.name} / ${n.bc(c)}`])
      seen.add(c)
    }
  const pickable = d.subCycles.filter((s) => seen.has(s.bc) && !pat.scope.includes(s.id))
  const inScope = new Set(pat.scope.map((id) => d.subCycles.find((s) => s.id === id)?.bc))
  const cycles = create ? options : options.filter(([c]) => inScope.has(c)).map(([c]): [string, string] => [c, n.bc(c)])
  const duplicates = duplicatesInOtherPats(d, pat, picked).map(([sc, nomor]) => `${sc} (${nomor})`)
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(o) => !o && onClose()}
      title={create ? 'Create Scope Audit' : 'Add Sub-Cycle'}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!picked.length}
            onPress={() => {
              store.update((x) => {
                const p = x.pat.find((p) => p.id === pat.id)
                if (!p) return
                p.scope = [...p.scope, ...picked]
                pushHistory(x, p, 'Add Sub-Cycle', picked.join(', '))
              })
              toast({ tone: 'ok', message: `${picked.length} sub-cycle added.` })
              close()
            }}
          >
            {create ? 'Create' : 'Add'}
          </Button>
        </>
      )}
    >
      <p className="m-0 text-gray-700">Sub-cycle dari Audit Universe yang Approved dan Aktif.</p>
      <Select
        label={create ? 'Audit Universe/Business Cycle' : 'Penambahan Sub-Cycle untuk Business Cycle?'}
        size="md"
        items={[{ id: '', label: 'All' }, ...cycles.map(([id, label]) => ({ id, label }))]}
        value={bc}
        onChange={(k) => {
          const v = String(k ?? '')
          setBc(v)
          setPicked((ids) => ids.filter((id) => !v || d.subCycles.find((s) => s.id === id)?.bc === v))
        }}
      />
      <PickTable
        label="Sub-Cycle"
        rows={pickable.filter((s) => !bc || s.bc === bc)}
        columns={SUBCYCLE_COLUMNS}
        picked={picked}
        onChange={setPicked}
        empty="Tidak ada sub-cycle yang dapat dipilih."
      />
      {duplicates.length > 0 && (
        <Callout tone="warn">
          Sudah direncanakan di PAT lain pada periode yang sama: {duplicates.join(', ')}. Pastikan tidak terjadi duplikasi.
        </Callout>
      )}
      {!create && <FileField label="Upload File Pendukung Justifikasi" />}
    </Dialog>
  )
}

export function RemoveScopeDialog({ pat, onClose }: { pat: Pat; onClose: () => void }) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const [why, setWhy] = useState('')
  return (
    <Dialog
      isOpen
      wide
      isDismissable={!why}
      onOpenChange={(o) => !o && onClose()}
      title="Remove Sub-Cycle"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isDisabled={!picked.length || !why.trim()}
            onPress={() => {
              store.update((x) => {
                const list = x.removals
                const user = currentUser(x)
                for (const target of picked)
                  list.push({
                    id: nextNo(list, 'RMV-PAT-'),
                    parent: pat.id,
                    kind: REMOVAL_KIND,
                    target,
                    justification: why.trim(),
                    status: 'In Review',
                    step: 0,
                    history: [{ at: nowStamp(), role: currentRole(x), user: user.name, action: 'Submit for Approval', note: why.trim() }],
                  })
              })
              toast({ tone: 'ok', message: `${picked.length} removal request${picked.length > 1 ? 's' : ''} submitted.` })
              close()
            }}
          >
            Remove
          </Button>
        </>
      )}
    >
      <Callout>Remove mengirim permintaan kepada Kepala Divisi ASQ. Sub-cycle tetap dalam ruang lingkup sampai disetujui.</Callout>
      <PickTable
        label="Sub-Cycle"
        rows={subCyclesOf(d, pat.scope)}
        columns={SUBCYCLE_COLUMNS}
        picked={picked}
        onChange={setPicked}
        empty="Tidak ada sub-cycle yang dapat dipilih."
      />
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={why} onChange={setWhy} />
      <FileField label="Upload File Pendukung Justifikasi" />
    </Dialog>
  )
}

export function RemoveAppDialog({ pat, onClose }: { pat: Pat; onClose: () => void }) {
  const d = useData()
  const n = names(d)
  const bps = d.businessProcesses.filter((b) => pat.scope.includes(b.sc))
  const [bp, setBp] = useState(bps.find((b) => isItgcProcess(d, b.id))?.id ?? bps[0]?.id ?? '')
  const [picked, setPicked] = useState<string[]>([])
  const [why, setWhy] = useState('')
  const [file, setFile] = useState('')
  const removed = new Set((pat.removedApps ?? []).filter((r) => r.bp === bp).map((r) => r.app))
  const apps = (bps.find((b) => b.id === bp)?.apps ?? []).filter((a) => !removed.has(a)).map((a) => ({ id: a, name: n.asset(a) }))
  return (
    <Dialog
      isOpen
      wide
      isDismissable={!why}
      onOpenChange={(o) => !o && onClose()}
      title="Remove Application"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isDisabled={!picked.length || !why.trim()}
            onPress={() => {
              if (!isItgcProcess(d, bp)) {
                toast({
                  tone: 'err',
                  title: 'Not an ITGC process',
                  message: 'Remove Application applies to ITGC business processes only.',
                })
                return
              }
              store.update((x) => {
                const p = x.pat.find((p) => p.id === pat.id)
                if (!p) return
                p.removedApps = [
                  ...(p.removedApps ?? []),
                  ...picked.map((app) => ({ bp, app, justification: why.trim(), file, at: nowStamp() })),
                ]
                pushHistory(x, p, 'Remove Application', `${bp}: ${picked.map((a) => names(x).asset(a)).join(', ')}. ${why.trim()}`)
              })
              toast({ tone: 'ok', message: `${picked.length} application${picked.length > 1 ? 's' : ''} removed from ${bp}.` })
              close()
            }}
          >
            Remove
          </Button>
        </>
      )}
    >
      <Select
        label="Business Process"
        size="md"
        items={bps.map((b) => ({ id: b.id, label: `${b.id} · ${b.name}${isItgcProcess(d, b.id) ? ' (ITGC)' : ''}` }))}
        value={bp}
        onChange={(k) => {
          setBp(String(k ?? ''))
          setPicked([])
        }}
      />
      {bp && !isItgcProcess(d, bp) && (
        <Callout tone="error">{bp} is not an ITGC business process. Remove Application applies to ITGC only.</Callout>
      )}
      <PickTable
        label="Aplikasi"
        rows={apps}
        columns={[{ id: 'name', header: 'Aplikasi', cell: (a) => <NameCode name={a.name} code={a.id} /> }]}
        picked={picked}
        onChange={setPicked}
        empty="Tidak ada aplikasi tersisa."
      />
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={why} onChange={setWhy} />
      <FileField label="Upload File Pendukung Justifikasi" onChange={(files) => setFile(files.join(', '))} />
    </Dialog>
  )
}

function carryFromInterim(x: Data, interimMapa: Mapa, target: Mapa) {
  const bps = new Set(target.bps)
  const kept = interimMapa.controls.filter((c) => bps.has(x.controls.find((k) => k.id === c.ctl)?.bp ?? ''))
  target.controls = kept.map((c) => {
    const { work: _work, ...rest } = structuredClone(c)
    return rest
  })
  const ctls = new Set(kept.map((c) => c.ctl))
  const lini = x.liniData.filter((l) => l.mapa === interimMapa.id && ctls.has(l.ctl))
  for (const l of lini)
    x.liniData.push({
      ...l,
      id: nextLiniId(x),
      mapa: target.id,
      klasifikasi: l.klasifikasi === 'Baru' || l.klasifikasi === 'Berubah' ? 'Tidak Berubah' : l.klasifikasi,
      verifiedBy: '',
      verifiedAt: '',
      carriedFrom: interimMapa.id,
    })
  target.carriedFindings = x.kkpt
    .filter((t) => t.mapa === interimMapa.id && t.status !== 'Canceled' && t.remediasi !== DONE_REMEDIATION && ctls.has(t.ctl))
    .map((t) => t.id)
  return { controls: kept.length, lini: lini.length, findings: target.carriedFindings.length }
}

const THIS_YEAR = Number(PROTOTYPE_DATE.slice(0, 4))

const patOpen = (pat: Pat) => !(pat.status === 'New' || pat.status === 'Rejected' || (pat.status === 'In Review' && pat.step === 0))

type StepId = 'source' | 'project' | 'team' | 'scope'

const STEP_LABEL: Record<StepId, string> = { source: 'Source', project: 'Project', team: 'Team', scope: 'Scope' }

const KIND_TEXT: Record<string, string> = {
  Interim: 'ToD and ToE during the fiscal year.',
  'Year-End': 'Roll-forward to 31 December and PTD; carries the Interim data.',
  DCP: 'Disclosure Controls and Procedures.',
}

const radioCard = ({ isSelected, isHovered, isFocusVisible, isDisabled }: { isSelected: boolean; isHovered: boolean; isFocusVisible: boolean; isDisabled: boolean }) =>
  cx(
    'flex items-start gap-3 p-3 rounded-xl border font-sans outline-none transition-[border-color,background-color] duration-120',
    isDisabled ? 'cursor-not-allowed opacity-60 border-line bg-gray-50' : 'cursor-pointer',
    !isDisabled && (isSelected ? 'border-brand-600 bg-brand-50' : isHovered ? 'border-gray-400 bg-white' : 'border-line bg-white'),
    isFocusVisible && 'shadow-focus',
  )

function RadioDot({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cx('shrink-0 mt-0.5 grid place-items-center w-4 h-4 rounded-full border', on ? 'border-brand-600' : 'border-gray-400 bg-white')}>
      {on && <span className="w-2 h-2 rounded-full bg-brand-600" />}
    </span>
  )
}

function Choice({ value, title, text, isDisabled, children }: { value: string; title: ReactNode; text?: ReactNode; isDisabled?: boolean; children?: ReactNode }) {
  return (
    <Radio value={value} isDisabled={isDisabled} className={radioCard}>
      {({ isSelected }) => (
        <>
          <RadioDot on={isSelected} />
          <span className="flex-1 flex flex-col gap-0.5 min-w-0">
            <b className="text-14 leading-[20px] font-semibold text-ink">{title}</b>
            {text && <span className="text-12 leading-[18px] text-gray-700">{text}</span>}
            {children}
          </span>
        </>
      )}
    </Radio>
  )
}

function GroupLabel({ children }: { children: ReactNode }) {
  return <Label className="text-14 leading-[20px] font-medium text-ink font-sans">{children}</Label>
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="m-0 text-12 leading-[18px] font-semibold tracking-[.06em] uppercase text-gray-700">{title}</h3>
      {children}
    </section>
  )
}

function formFor(pat: Pat | undefined, taken: Set<string>) {
  return {
    kind: pat ? (PROJECT_KINDS.find((k) => !taken.has(k)) ?? '') : NON_PAT_KIND,
    tahun: pat?.periode ?? String(THIS_YEAR),
    erl: '',
    dasar: { nomor: '', tanggal: '', pemohon: '', alasan: '' } as ProjectDasar,
    latar: pat?.latar ?? '',
    tujuan: pat?.latar ?? '',
    sumber: pat ? [pat.nomor, pat.sumber].filter(Boolean).join(', ') : '',
    period: { start: '', end: '' } as DateRangeValue,
    ma: pat?.ma ?? '',
    ktas: pat?.kta ? [pat.kta] : ([] as string[]),
    inisiator: '',
    team: [] as string[],
    picked: pat?.scope ?? ([] as string[]),
  }
}

type ProjectForm = ReturnType<typeof formFor>

export function CreateProjectDialog({ pat: fixedPat, chooseSource, onClose }: { pat?: Pat; chooseSource?: boolean; onClose: () => void }) {
  const d = useData()
  const n = names(d)
  const pats = d.pat.filter(patOpen).sort((a, b) => b.periode.localeCompare(a.periode))
  const kindsOf = (p?: Pat) => new Set(p ? d.projects.filter((x) => x.pat === p.id).map((x) => x.kind) : [])
  const full = (p: Pat) => PROJECT_KINDS.every((k) => kindsOf(p).has(k))
  const [source, setSource] = useState<'PAT' | 'Non-PAT'>('PAT')
  const [patId, setPatId] = useState(fixedPat?.id ?? pats.find((p) => !full(p))?.id ?? '')
  const pat = source === 'PAT' ? (fixedPat ?? d.pat.find((p) => p.id === patId)) : undefined
  const taken = kindsOf(pat)
  const [f, setF] = useState<ProjectForm>(() => formFor(pat, taken))
  const set = <K extends keyof ProjectForm>(key: K) => (value: ProjectForm[K]) => setF((x) => ({ ...x, [key]: value }))
  const setDasar = (key: keyof ProjectDasar) => (value: string) => setF((x) => ({ ...x, dasar: { ...x.dasar, [key]: value } }))
  const setKtas = (ktas: string[]) => setF((x) => ({ ...x, ktas, inisiator: ktas.includes(x.inisiator) ? x.inisiator : '' }))
  const pickSource = (src: 'PAT' | 'Non-PAT', id: string) => {
    const next = src === 'PAT' ? d.pat.find((p) => p.id === id) : undefined
    setSource(src)
    setPatId(id)
    setF(formFor(next, kindsOf(next)))
  }
  const steps: StepId[] = [...(chooseSource ? (['source'] as StepId[]) : []), 'project', 'team', 'scope']
  const [at, setAt] = useState(0)
  const step = steps[at]
  const kind = f.kind
  const tahun = f.tahun
  const erl = pat ? '' : f.erl || defaultScoping(d, tahun)
  const elsewhere = pat ? mapaOfOtherPats(d, pat, kind) : new Map<string, string>()
  const interimOf = pat && d.projects.find((p) => p.pat === pat.id && p.kind === 'Interim')
  const free = subCyclesOf(d, pat ? pat.scope : auSubCycleIds(d))
  const past = !!f.period.start && f.period.start < PROTOTYPE_DATE
  const reversed = !!f.period.start && !!f.period.end && f.period.end < f.period.start
  const missingOf = (s: StepId): string[] =>
    s === 'source'
      ? source === 'PAT' && !pat ? ['PAT'] : []
      : s === 'project'
        ? [
            !kind && 'jenis project',
            !pat && !Object.values(f.dasar).every((v) => v.trim()) && 'dasar penugasan',
            !f.period.start && 'tanggal mulai',
            !f.period.end && 'tanggal selesai',
            past && 'tanggal mulai sebelum hari ini',
            reversed && 'tanggal selesai sebelum tanggal mulai',
          ].filter((x): x is string => !!x)
        : s === 'team'
          ? [!f.ma && 'MA', !f.ktas.length && 'KTA', f.ktas.length > 1 && !f.inisiator && 'KTA Inisiator'].filter((x): x is string => !!x)
          : !f.picked.length ? ['sub-cycle'] : []
  const missing = missingOf(step)
  const ready = steps.every((s) => !missingOf(s).length)
  const create = (close: () => void) => {
    const { dasar, latar, tujuan, sumber, period, ma, ktas, team, picked } = f
    const clash = picked.filter((s) => elsewhere.has(s))
    if (clash.length) {
      toast({
        tone: 'err',
        title: `Sub-cycle already in another ${kind} project`,
        message: clash.map((s) => `${s} is in ${elsewhere.get(s)}`).join('; '),
      })
      return
    }
    const inisiator = ktas.length === 1 ? ktas[0] : f.inisiator
    let nomor = ''
    let carried: ReturnType<typeof carryFromInterim> | undefined
    store.update((x) => {
      const no = String(x.mapa.length + 1).padStart(3, '0')
      const id = `MAPA-${tahun}-${no}`
      nomor = `MAPA/${tahun}/ICOFR/${no}`
      let project: Project
      if (pat) {
        const code = kind === 'Year-End' ? 'YE' : kind === 'Interim' ? 'INT' : kind
        const base = `PRJ-${tahun}-${code}`
        const projectId = x.projects.some((p) => p.id === base) ? `${base}-${x.projects.length + 1}` : base
        const interim = x.projects.find((p) => p.pat === pat.id && p.kind === 'Interim')
        project = {
          id: projectId,
          nomor: `PRJ/${tahun}/ICOFR/${projectId.slice(base.length - code.length)}`,
          pat: pat.id,
          kind,
          tahun,
          name: `ICoFR ${kind} ${tahun}`,
          ...(kind === 'Year-End' && interim ? { dari: interim.id } : {}),
        }
      } else {
        const seq = x.projects.filter((p) => !p.pat && p.tahun === tahun).length + 1
        const code = `NP-${String(seq).padStart(2, '0')}`
        project = {
          id: `PRJ-${tahun}-${code}`,
          nomor: `PRJ/${tahun}/ICOFR/${code}`,
          dasar,
          kind,
          tahun,
          name: `ICoFR ${kind} ${tahun}${seq > 1 ? ` ${code}` : ''}`,
          ...(erl ? { scoping: erl } : {}),
        }
      }
      x.projects.push(project)
      const projectId = project.id
      const mapa: Mapa = {
        id,
        nomor,
        ...(pat ? { pat: pat.id } : {}),
        project: projectId,
        name: project.name,
        kind: 'MAPA Awal',
        version: 1,
        ktaInisiator: inisiator,
        ma,
        kta: inisiator || ktas[0],
        ktas,
        team,
        start: period.start,
        end: period.end,
        latar,
        tujuan,
        sumber,
        tipePengujian: kind === 'DCP' ? 'DCP' : 'Non-DCP',
        scope: picked,
        bps: x.businessProcesses.filter((b) => picked.includes(b.sc)).map((b) => b.id),
        controls: [],
        milestones: (x.milestoneNames ?? []).map((name) => ({ name, start: '', end: '' })),
        budget: { rencana: [], realisasi: [] },
        manning: null,
        entrance: null,
        status: 'New',
        step: -1,
        history: [],
      }
      pushHistory(x, mapa, 'Create Project', pat ? `${kind} dari ${pat.nomor}` : `${kind} Non-PAT, dasar ${dasar.nomor}`)
      x.mapa.push(mapa)
      if (!pat) return
      const interim = project.dari ? x.projects.find((p) => p.id === project.dari) : undefined
      const interimMapa = interim ? mapaOfProject(x, interim.id) : undefined
      if (kind === 'Year-End' && interimMapa) {
        carried = carryFromInterim(x, interimMapa, mapa)
        pushHistory(x, mapa, 'Dibawa dari Interim', `${carried.controls} kontrol, ${carried.lini} data Lini 1 & 2, ${carried.findings} temuan terbuka dari ${interimMapa.nomor}`)
      }
      const p = x.pat.find((p) => p.id === pat.id)
      if (p) p.projects = [...(p.projects ?? []), projectId]
    })
    toast({
      tone: 'ok',
      message: `Project ${kind} created with MAPA ${nomor}.${carried ? ` Carried from Interim: ${carried.controls} controls, ${carried.lini} Lini 1 & 2 records, ${carried.findings} open findings.` : ''}`,
    })
    close()
  }
  const sourceStep = (
    <>
      <RadioGroup value={source} onChange={(v) => pickSource(v === 'Non-PAT' ? 'Non-PAT' : 'PAT', patId)} className="flex flex-col gap-2">
        <GroupLabel>Project source</GroupLabel>
        <div className="grid grid-cols-2 max-[640px]:grid-cols-1 gap-2">
          <Choice value="PAT" title="From PAT" text="Interim, Year-End or DCP from a validated annual audit plan." />
          <Choice value="Non-PAT" title="Non-PAT" text={`${NON_PAT_KIND} outside the annual plan, based on a memo or request letter.`} />
        </div>
      </RadioGroup>
      {source === 'PAT' &&
        (pats.length ? (
          <RadioGroup value={patId} onChange={(v) => pickSource('PAT', v)} className="flex flex-col gap-2">
            <GroupLabel>PAT</GroupLabel>
            {pats.map((p) => {
              const kinds = kindsOf(p)
              return (
                <Choice
                  key={p.id}
                  value={p.id}
                  isDisabled={full(p)}
                  title={
                    <span className="flex items-center justify-between gap-2">
                      {p.nomor}
                      <StatusPill label={p.status} size="sm" />
                    </span>
                  }
                  text={`Periode ${p.periode} · ${p.scope.length} sub-cycle`}
                >
                  <span className="flex flex-wrap gap-1.5 pt-1">
                    {PROJECT_KINDS.map((k) => (
                      <Tag key={k} label={kinds.has(k) ? `${k} created` : `${k} available`} tone={kinds.has(k) ? 'grey' : 'green'} size="sm" />
                    ))}
                  </span>
                </Choice>
              )
            })}
            <span className="text-12 leading-[18px] text-gray-700 font-sans">Only PATs validated by the Kepala Divisi ASQ. A PAT holds one project per kind.</span>
          </RadioGroup>
        ) : (
          <Callout>No PAT is validated yet. Use Non-PAT, or wait for the Kepala Divisi ASQ to validate a PAT.</Callout>
        ))}
    </>
  )
  const projectStep = (
    <>
      {pat ? (
        <RadioGroup value={kind} onChange={set('kind')} className="flex flex-col gap-2">
          <GroupLabel>Project kind</GroupLabel>
          <div className="grid grid-cols-3 max-[640px]:grid-cols-1 gap-2">
            {PROJECT_KINDS.map((k) => (
              <Choice key={k} value={k} isDisabled={taken.has(k)} title={k} text={taken.has(k) ? 'Already created for this PAT.' : KIND_TEXT[k]} />
            ))}
          </div>
        </RadioGroup>
      ) : (
        <Part title="Dasar penugasan">
          <FormGrid>
            <Select label="Tahun Project" isRequired size="md" placeholder="Pilih tahun project" items={[THIS_YEAR, THIS_YEAR + 1].map((y) => ({ id: String(y), label: String(y) }))} value={tahun} onChange={(k) => set('tahun')(String(k ?? THIS_YEAR))} />
            <Select
              label="Evaluasi Ruang Lingkup (ERL)"
              size="md"
              placeholder="Pilih ERL"
              items={d.scoping.filter((s) => s.status === 'Approved').map((s) => ({ id: s.id, label: s.nomor }))}
              value={erl || null}
              onChange={(k) => set('erl')(String(k ?? ''))}
              description={erl && scopingStale(tahun, d.scoping.find((s) => s.id === erl)?.tahun ?? tahun) ? 'More than one fiscal year older than the project.' : 'Materiality reference for KKPE and PTD.'}
            />
            <TextField label="Nomor dasar penugasan" isRequired value={f.dasar.nomor} onChange={setDasar('nomor')} placeholder="Nomor memo atau surat" />
            <DateField label="Tanggal dasar penugasan" isRequired size="md" value={f.dasar.tanggal} onChange={setDasar('tanggal')} />
            <div className="col-[1/-1]">
              <TextField label="Pemohon" isRequired value={f.dasar.pemohon} onChange={setDasar('pemohon')} placeholder="Misalnya Direktur Keuangan" />
            </div>
            <div className="col-[1/-1]">
              <TextField label="Alasan penugasan" isRequired rows={3} placeholder="Mengapa penugasan ini diperlukan" value={f.dasar.alasan} onChange={setDasar('alasan')} />
            </div>
          </FormGrid>
        </Part>
      )}
      <Part title="Uraian">
        <FormGrid>
          <DateField
            label="Tanggal mulai project"
            isRequired
            size="md"
            value={f.period.start}
            onChange={(v) => set('period')({ ...f.period, start: v })}
            errorMessage={past ? `Cannot be before today (${formatDate(PROTOTYPE_DATE)}).` : undefined}
          />
          <DateField
            label="Tanggal selesai project"
            isRequired
            size="md"
            value={f.period.end}
            onChange={(v) => set('period')({ ...f.period, end: v })}
            errorMessage={reversed ? 'Must be after the start date.' : undefined}
          />
        </FormGrid>
        <TextField label="Latar belakang" rows={3} placeholder="Konteks dan alasan audit dilakukan" value={f.latar} onChange={set('latar')} description={pat ? 'From the PAT; can be changed.' : undefined} />
        <FormGrid>
          <TextField label="Tujuan" rows={3} placeholder="Hasil yang ingin dicapai audit" value={f.tujuan} onChange={set('tujuan')} />
          <TextField label="Sumber informasi" rows={3} placeholder="Dokumen atau data acuan, misalnya PAT, RCM" value={f.sumber} onChange={set('sumber')} />
        </FormGrid>
      </Part>
    </>
  )
  const teamStep = (
    <>
      <FormGrid>
        <Select label="Manajer Audit (MA)" isRequired size="md" placeholder="Pilih Manajer Audit" items={userOptions(d, ['MA']).map(([id, label]) => ({ id, label }))} value={f.ma || null} onChange={(k) => set('ma')(String(k ?? ''))} />
        {f.ktas.length > 1 ? (
          <Select
            label="KTA Inisiator"
            isRequired
            size="md"
            placeholder="Pilih KTA Inisiator"
            items={f.ktas.map((id) => ({ id, label: n.user(id) }))}
            value={f.inisiator || null}
            onChange={(k) => set('inisiator')(String(k ?? ''))}
            description="Drafts and submits the MAPA."
          />
        ) : (
          <LockedValue label="KTA Inisiator" reason="One KTA: becomes the KTA Inisiator.">
            {f.ktas[0] ? n.user(f.ktas[0]) : '-'}
          </LockedValue>
        )}
      </FormGrid>
      <FormField label="Ketua Tim Audit (KTA)" required hint="One or more KTAs.">
        <PeoplePicker roles={['KTA']} noun="KTA" value={f.ktas} onChange={setKtas} badge={f.ktas.length > 1 && f.inisiator ? { id: f.inisiator, label: 'Inisiator' } : undefined} />
      </FormField>
      <FormField label="Anggota Tim Audit (ATA)" hint="Can also be added later in the MAPA.">
        <PeoplePicker roles={['ATA', 'ATA2']} noun="ATA" value={f.team} onChange={set('team')} />
      </FormField>
    </>
  )
  const scopeStep = (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3 p-3 rounded-xl bg-gray-50 border border-line text-12 leading-[18px]">
        {(
          [
            ['Project', `${kind} ${tahun}${pat ? '' : ' · Non-PAT'}`],
            ['Periode', f.period.start ? `${formatDate(f.period.start)} – ${formatDate(f.period.end)}` : '-'],
            ['MA', f.ma ? n.user(f.ma) : '-'],
            ['KTA', f.ktas.map((u) => n.user(u)).join(', ') || '-'],
          ] as Array<[string, string]>
        ).map(([k, v]) => (
          <span key={k} className="flex flex-col min-w-0">
            <span className="text-gray-700">{k}</span>
            <b className="font-semibold text-ink overflow-hidden text-ellipsis">{v}</b>
          </span>
        ))}
      </div>
      <PickTable
        label="Sub-Cycle"
        rows={free}
        picked={f.picked}
        onChange={set('picked')}
        empty={pat ? 'PAT ini belum punya ruang lingkup sub-cycle.' : 'Belum ada Audit Universe yang Approved.'}
        columns={[
          { id: 'bc', header: 'Business Cycle', cell: (s) => n.bc(s.bc) },
          { id: 'sc', header: 'Sub-Cycle', cell: (s) => <NameCode name={s.name} code={s.id} /> },
          ...(pat ? [{ id: 'other', header: `Project ${kind} PAT lain`, cell: (s: (typeof free)[number]) => elsewhere.get(s.id) ?? '-' }] : []),
        ]}
      />
      {kind === 'Year-End' && interimOf && (
        <Callout tone="info">
          Kontrol MAPA Interim, data Lini 1 & 2 dan temuan Matriks Defisiensi yang belum diremediasi dibawa ke MAPA Year-End ini. Klasifikasi Baru atau Berubah menjadi Tidak Berubah; KTA memverifikasi ulang datanya.
        </Callout>
      )}
      {pat && <MutedText>Default: the whole PAT scope; the split per cycle happens in KKPA. A sub-cycle already in another {kind} project of another PAT is refused.</MutedText>}
    </>
  )
  return (
    <Dialog
      isOpen
      wide
      isDismissable={false}
      onOpenChange={(o) => !o && onClose()}
      title={
        <span className="flex flex-col">
          Create Project
          <span className="text-12 leading-[18px] font-normal text-gray-700">{pat ? pat.nomor : source === 'Non-PAT' ? `Non-PAT · ${NON_PAT_KIND}` : 'Choose the source'}</span>
        </span>
      }
      footer={(close) => (
        <>
          {at > 0 ? (
            <Button variant="secondary" onPress={() => setAt(at - 1)}>
              Back
            </Button>
          ) : (
            <Button variant="secondary" onPress={close}>
              Cancel
            </Button>
          )}
          {step === 'scope' ? (
            <Button isDisabled={!ready} onPress={() => create(close)}>
              Create project
            </Button>
          ) : (
            <Button isDisabled={missing.length > 0} onPress={() => setAt(at + 1)}>
              Next
            </Button>
          )}
        </>
      )}
    >
      <ol aria-label="Steps" className="m-0 p-0 list-none flex items-center gap-3 pb-1">
        {steps.map((s, i) => {
          const state = i < at ? 'done' : i === at ? 'current' : 'todo'
          const mark = (
            <>
              <span
                aria-hidden
                className={cx(
                  'shrink-0 grid place-items-center w-7 h-7 rounded-full text-12 leading-[18px] font-semibold tabular-nums transition-colors duration-200',
                  state === 'done' && 'bg-brand-600 text-white',
                  state === 'current' && 'bg-brand-50 text-brand-700 shadow-[inset_0_0_0_2px_var(--color-brand-600)]',
                  state === 'todo' && 'bg-white text-gray-500 shadow-[inset_0_0_0_1px_var(--color-gray-300)]',
                )}
              >
                {state === 'done' ? <Icon name="check" size={14} /> : i + 1}
              </span>
              <span className={cx('text-14 leading-[20px] whitespace-nowrap', state === 'current' ? 'font-semibold text-ink' : state === 'done' ? 'text-ink' : 'text-gray-500')}>
                {STEP_LABEL[s]}
              </span>
            </>
          )
          return (
            <li key={s} aria-current={state === 'current' ? 'step' : undefined} className="flex items-center gap-3 min-w-0 flex-1 last:flex-none">
              {state === 'done' ? (
                <AriaButton
                  aria-label={`${STEP_LABEL[s]}, done. Go back to this step`}
                  onPress={() => setAt(i)}
                  className={({ isHovered, isFocusVisible }) =>
                    cx('flex items-center gap-2 m-0 p-0 border-0 bg-transparent rounded-lg font-sans cursor-pointer outline-none', isHovered && 'underline', isFocusVisible && 'shadow-focus')
                  }
                >
                  {mark}
                </AriaButton>
              ) : (
                <span className="flex items-center gap-2">{mark}</span>
              )}
              {i < steps.length - 1 && <span aria-hidden className={cx('flex-1 h-0.5 min-w-4 rounded-full', i < at ? 'bg-brand-600' : 'bg-line')} />}
            </li>
          )
        })}
      </ol>
      {step === 'source' ? sourceStep : step === 'project' ? projectStep : step === 'team' ? teamStep : scopeStep}
    </Dialog>
  )
}

export function UploadScopeDialog({ pat, onClose }: { pat: Pat; onClose: () => void }) {
  const d = useData()
  const cycles = new Set(d.au.filter((a) => a.status === 'Approved' && a.active === 'Aktif').flatMap((a) => a.cycles))
  const rows = d.subCycles.filter((s) => cycles.has(s.bc) && !pat.scope.includes(s.id)).slice(0, 3)
  return (
    <UploadDialog
      kind="scope"
      onClose={onClose}
      onUpload={() => {
        if (!rows.length) {
          toast({ tone: 'info', message: 'Every sub-cycle in the file is already in scope.' })
          return
        }
        store.update((x) => {
          const p = x.pat.find((p) => p.id === pat.id)
          if (!p) return
          p.scope = [...p.scope, ...rows.map((s) => s.id)]
          pushHistory(x, p, 'Upload File Scope Audit', rows.map((s) => s.id).join(', '))
        })
        toast({ tone: 'ok', message: `${rows.length} sub-cycle added from the file.` })
      }}
      preview={() => (
        <DataTable
          label="Sub-Cycle dari file"
          rowKey={(s) => s.id}
          rows={rows}
          columns={SUBCYCLE_COLUMNS}
          empty="Seluruh sub-cycle di file sudah ada di ruang lingkup."
        />
      )}
    />
  )
}
