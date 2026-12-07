import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable, NameCode, PickTable } from '../../../../components/ui/DataTable'
import { DateField, DateRangeField, type DateRangeValue } from '../../../../components/ui/DateRangeField'
import { Dialog } from '../../../../components/ui/Dialog'
import { FileField } from '../../../../components/ui/FileField'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { formatDate, nowStamp } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { Mapa, Pat, Project, ProjectDasar } from '../../data/types'
import type { Data } from '../../data'
import { PROTOTYPE_DATE, names, nextNo } from '../../lookups'
import { nextLiniId } from '../../kesiapan'
import { NON_PAT_KIND, PROJECT_KINDS, mapaOfProject } from '../../project'
import { DONE_REMEDIATION } from '../../workflow'
import { UploadDialog } from '../au/UploadDialog'
import {
  REMOVAL_KIND,
  SUBCYCLE_COLUMNS,
  auSubCycleIds,
  duplicatesInOtherPats,
  isItgcProcess,
  mapaOfOtherPats,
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

export function CreateProjectDialog({ pat, onClose }: { pat?: Pat; onClose: () => void }) {
  const d = useData()
  const n = names(d)
  const taken = new Set(pat ? d.projects.filter((p) => p.pat === pat.id).map((p) => p.kind) : [])
  const kinds = pat ? PROJECT_KINDS.filter((k) => !taken.has(k)) : [NON_PAT_KIND]
  const [kind, setKind] = useState(kinds[0] ?? '')
  const [tahun, setTahun] = useState(pat?.periode ?? String(THIS_YEAR))
  const [dasar, setDasar] = useState<ProjectDasar>({ nomor: '', tanggal: '', pemohon: '', alasan: '' })
  const setDasarField = (key: keyof ProjectDasar) => (value: string) => setDasar((x) => ({ ...x, [key]: value }))
  const [latar, setLatar] = useState(pat?.latar ?? '')
  const [tujuan, setTujuan] = useState(pat?.latar ?? '')
  const [sumber, setSumber] = useState(pat ? [pat.nomor, pat.sumber].filter(Boolean).join(', ') : '')
  const [period, setPeriod] = useState<DateRangeValue>({ start: '', end: '' })
  const [ma, setMa] = useState(pat?.ma ?? '')
  const [ktas, setKtas] = useState<string[]>(pat?.kta ? [pat.kta] : [])
  const [team, setTeam] = useState<string[]>([])
  const [picked, setPicked] = useState<string[]>(pat?.scope ?? [])
  const elsewhere = pat ? mapaOfOtherPats(d, pat, kind) : new Map<string, string>()
  const interimOf = pat && d.projects.find((p) => p.pat === pat.id && p.kind === 'Interim')
  const free = subCyclesOf(d, pat ? pat.scope : auSubCycleIds(d))
  const people = (roles: string[]) =>
    d.users.filter((u) => roles.includes(u.role)).map((u) => ({ id: u.id, name: u.name, jabatan: u.jabatan }))
  const past = !!period.start && period.start < PROTOTYPE_DATE
  const dasarReady = !!pat || Object.values(dasar).every((v) => v.trim())
  const ready = kind && picked.length && ma && ktas.length && period.start && period.end && !past && dasarReady
  const create = (close: () => void) => {
    const clash = picked.filter((s) => elsewhere.has(s))
    if (clash.length) {
      toast({
        tone: 'err',
        title: `Sub-cycle already in another ${kind} project`,
        message: clash.map((s) => `${s} is in ${elsewhere.get(s)}`).join('; '),
      })
      return
    }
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
        ktaInisiator: ktas[0],
        ma,
        kta: ktas[0],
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
  return (
    <Dialog
      isOpen
      wide
      isDismissable={false}
      onOpenChange={(o) => !o && onClose()}
      title={pat ? `Create Project · ${pat.nomor}` : 'Create Project · Non-PAT'}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button isDisabled={!ready} onPress={() => create(close)}>
            Create
          </Button>
        </>
      )}
    >
      {pat ? (
        <Select
          label="Jenis project"
          isRequired
          size="md"
          items={PROJECT_KINDS.map((k) => ({ id: k, label: k, isDisabled: taken.has(k) }))}
          value={kind || null}
          onChange={(k) => setKind(String(k ?? ''))}
          description="Satu PAT punya paling banyak satu project per jenis. Setiap project punya satu MAPA untuk seluruh siklus."
        />
      ) : (
        <>
          <Callout>
            Project Non-PAT adalah penugasan {NON_PAT_KIND} di luar PAT, misalnya atas permintaan Direksi atau regulator. Ruang lingkupnya dipilih langsung dari Audit Universe.
          </Callout>
          <Select
            label="Tahun buku"
            isRequired
            size="md"
            items={[THIS_YEAR, THIS_YEAR + 1].map((y) => ({ id: String(y), label: String(y) }))}
            value={tahun}
            onChange={(k) => setTahun(String(k ?? THIS_YEAR))}
          />
          <TextField label="Nomor dasar penugasan" isRequired value={dasar.nomor} onChange={setDasarField('nomor')} description="Nomor memo atau surat permintaan." />
          <DateField label="Tanggal dasar penugasan" isRequired size="md" value={dasar.tanggal} onChange={setDasarField('tanggal')} />
          <TextField label="Pemohon" isRequired value={dasar.pemohon} onChange={setDasarField('pemohon')} description="Pihak yang meminta penugasan, misalnya Direktur Keuangan." />
          <TextField label="Alasan penugasan" isRequired rows={2} value={dasar.alasan} onChange={setDasarField('alasan')} />
        </>
      )}
      <TextField label="Latar Belakang" rows={3} value={latar} onChange={setLatar} description={pat ? 'Default dari PAT; dapat diubah.' : undefined} />
      <TextField label="Tujuan" rows={2} value={tujuan} onChange={setTujuan} description={pat ? 'Default dari Latar Belakang dan Tujuan PAT.' : undefined} />
      <TextField label="Sumber Informasi" rows={2} value={sumber} onChange={setSumber} />
      <DateRangeField
        label="Periode proyek"
        isRequired
        size="md"
        value={period}
        onChange={setPeriod}
        errorMessage={past ? `Start date cannot be before today (${formatDate(PROTOTYPE_DATE)}).` : undefined}
      />
      <Select
        label="Manajer Audit (satu)"
        isRequired
        size="md"
        items={userOptions(d, ['MA']).map(([id, label]) => ({ id, label }))}
        value={ma || null}
        onChange={(k) => setMa(String(k ?? ''))}
      />
      <PickTable
        label="Ketua Tim Audit (satu atau lebih)"
        rows={people(['KTA'])}
        picked={ktas}
        onChange={setKtas}
        columns={[{ id: 'kta', header: 'Ketua Tim Audit', cell: (u) => <b>{u.name}</b> }]}
      />
      <PickTable
        label="Anggota Tim Audit"
        rows={people(['ATA', 'ATA2'])}
        picked={team}
        onChange={setTeam}
        columns={[
          {
            id: 'ata',
            header: 'Anggota Tim Audit',
            cell: (u) => (
              <>
                <b>{u.name}</b> <span className="m-0 text-gray-700">{u.jabatan}</span>
              </>
            ),
          },
        ]}
      />
      <PickTable
        label="Sub-Cycle"
        rows={free}
        picked={picked}
        onChange={setPicked}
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
      {pat && (
        <Callout>Default-nya seluruh ruang lingkup PAT; pembagian per siklus dilakukan di KKPA. Sub-cycle yang sudah ada di project {kind} PAT lain ditolak saat Create.</Callout>
      )}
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
