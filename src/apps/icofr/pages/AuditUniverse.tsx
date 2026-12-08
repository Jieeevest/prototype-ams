import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { ProposalNote } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { DataTable, Muted, NameCode, PickTable, type TableColumn } from '../../../components/ui/DataTable'
import { DetailPage, MultiLine, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { EditSelect, EditText, SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { DocNo, InfoNote, InfoPair, InfoStack, InfoTile, InfoTiles } from '../../../components/ui/Info'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { ScopeTree } from '../../../components/ui/ScopeTree'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { ApprovalRoutes } from '../../../components/workflow/ApprovalRoutes'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import type { Au, BusinessCycle } from '../data/types'
import { saveDraft, useDraft } from '../../../lib/draft'
import { isKeyControl, names } from '../lookups'
import { collection, currentRole, roleOf } from '../../../lib/store'
import { store, useData, type Data } from '../data'
import type { Tone } from '../../../lib/tones'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { DONE_REMEDIATION } from '../workflow'
import { UploadDialog, canUpload } from './au/UploadDialog'

const CYCLE_COLUMNS: TableColumn<BusinessCycle>[] = [
  { id: 'name', header: 'Nama Business Cycle', cell: (b) => <NameCode name={b.name} code={b.id} /> },
  { id: 'desc', header: 'Deskripsi Business Cycle', cell: (b) => b.desc },
]

function auStats(d: Data, au: Au) {
  let sc = 0
  let ctls = 0
  let key = 0
  for (const bc of au.cycles) {
    const scs = d.subCycles.filter((s) => s.bc === bc).map((s) => s.id)
    const bps = d.businessProcesses.filter((b) => scs.includes(b.sc)).map((b) => b.id)
    const controls = d.controls.filter((c) => bps.includes(c.bp))
    sc += scs.length
    ctls += controls.length
    key += controls.filter((c) => isKeyControl(c.key)).length
  }
  return { sc, ctls, key }
}

const RATING_SCORE: Record<string, number> = { Rendah: 2, Sedang: 3, Tinggi: 4 }

function riskScore(r: Data['risks'][number]) {
  if (r.rating) return RATING_SCORE[r.rating] ?? 3
  return r.impact != null && r.likelihood != null ? (r.impact + r.likelihood) / 2 : 0
}

function cycleRisk(d: Data, bc: string) {
  const scs = d.subCycles.filter((s) => s.bc === bc).map((s) => s.id)
  const bps = d.businessProcesses.filter((b) => scs.includes(b.sc)).map((b) => b.id)
  const risks = (d.risks ?? []).filter((r) => (r.bps ?? [r.bp]).some((b) => bps.includes(b)))
  const score = risks.length ? risks.reduce((sum, r) => sum + riskScore(r), 0) / risks.length : 0
  return { sc: scs.length, bp: bps.length, risks: risks.length, ctls: d.controls.filter((c) => bps.includes(c.bp)).length, score }
}

const riskBand = (score: number): [string, Tone] => (score >= 3.5 ? ['High', 'red'] : score >= 2.5 ? ['Moderate', 'amber'] : ['Low', 'green'])

function openKkpt(d: Data, au: Au) {
  const cycleOf = (ctlId: string) => {
    const bp = d.businessProcesses.find((b) => b.id === d.controls.find((c) => c.id === ctlId)?.bp)
    return d.subCycles.find((s) => s.id === bp?.sc)?.bc
  }
  return d.kkpt.filter(
    (k) => k.remediasi !== DONE_REMEDIATION && k.status !== 'Closed' && au.cycles.includes(String(cycleOf(String(k.ctl)))),
  ).length
}

function canCreate(d: Data) {
  if (currentRole(d) === 'TLASQ') return true
  toast({
    tone: 'err',
    message: 'The PIC Audit Universe (Team Leader ASQ) creates an Audit Universe. Switch role in the top bar.',
  })
  return false
}

function canToggle(d: Data, au: Au) {
  if (currentRole(d) !== 'TLASQ') {
    toast({
      tone: 'err',
      message: 'The PIC Audit Universe (Team Leader ASQ) deactivates or reactivates an Audit Universe. Switch role in the top bar.',
    })
    return false
  }
  if (au.step >= 0) {
    toast({ tone: 'err', message: `${au.nomor} is in review; wait for the approval to finish.` })
    return false
  }
  return true
}

function CreateAuDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const d = useData()
  const [type, setType] = useState('')
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  return (
    <Dialog
      isOpen
      isDismissable={!name && !desc}
      onOpenChange={(open) => !open && onClose()}
      title="Create New Audit Universe"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!name.trim() || !type}
            onPress={() => {
              const no = String(d.au.length + 1).padStart(3, '0')
              const id = `AU-2027-${no}`
              store.update((x) => {
                const rec: Au = {
                  id,
                  nomor: `AU/ICOFR/2027/${no}`,
                  name: name.trim(),
                  type,
                  desc,
                  cycles: [],
                  active: 'Aktif',
                  status: 'New',
                  step: -1,
                  history: [],
                }
                pushHistory(x, rec, 'Create')
                x.au.push(rec)
              })
              close()
              navigate(`/icofr/au/${id}`)
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <Select
        label="Tipe Audit Universe"
        isRequired
        size="md"
        items={d.lov.auTypes.map((t) => ({ id: t, label: t }))}
        value={type || null}
        onChange={(k) => setType(String(k ?? ''))}
      />
      <TextField label="Nama Audit Universe" isRequired size="md" value={name} onChange={setName} />
      <TextField label="Deskripsi" rows={3} value={desc} onChange={setDesc} />
    </Dialog>
  )
}

function ToggleActiveDialog({ au, to, onClose }: { au: Au; to: string; onClose: () => void }) {
  const d = useData()
  const [why, setWhy] = useState('')
  const on = to === 'Aktif'
  const open = openKkpt(d, au)
  return (
    <Dialog
      isOpen
      isDismissable={!why}
      onOpenChange={(o) => !o && onClose()}
      title={`${on ? 'Reactivate' : 'Deactivate'} ${au.nomor}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            variant={on ? 'primary' : 'danger'}
            isDisabled={!why.trim()}
            onPress={() => {
              store.update((x) => {
                const rec = x.au.find((a) => a.id === au.id)
                if (rec) {
                  rec.pendingActive = to
                  rec.inactiveReason = on ? '' : why.trim()
                  rec.status = 'In Review'
                  rec.step = 0
                  pushHistory(x, rec, `Submit for Approval (${on ? 'Reactivate' : 'Deactivate'})`, why.trim())
                }
              })
              toast({
                tone: 'ok',
                title: 'Submitted for approval',
                message: `${au.nomor} ${on ? 'reactivates' : 'deactivates'} once the approval chain approves it.`,
              })
              close()
            }}
          >
            {on ? 'Reactivate' : 'Deactivate'}
          </Button>
        </>
      )}
    >
      {!on && open > 0 && (
        <Callout tone="warn">
          Terdapat {open} Matriks Defisiensi dengan status Tidak Dilakukan Remediasi atau Sedang Dalam Tahap Remediasi pada objek terkait. Pastikan tindak
          lanjut tetap dipantau.
        </Callout>
      )}
      <Callout>
        The request goes to {d.workflows.au.steps.map((s) => roleOf(d, s.role).name).join(', then ')}; the status changes when it is
        approved.
      </Callout>
      <TextField label="Justifikasi" isRequired rows={3} value={why} onChange={setWhy} autoFocus />
    </Dialog>
  )
}

const TEMPLATE_CREATE = {
  name: 'Audit Universe ICoFR Non-ITGC 2028',
  type: 'Internal Control over Financial Reporting - Non-ITGC',
  desc: 'Diunggah dari Template Create New.',
  cycles: ['KR', 'DJS', 'KA'],
}

const TEMPLATE_REVISION = {
  id: 'AU-2027-002',
  desc: 'Pengendalian umum TI atas aplikasi pendukung pelaporan keuangan, termasuk Aplikasi Treasury.',
  cycles: ['OPS'],
}

function UploadPreview({ mode }: { mode: string }) {
  const d = useData()
  const n = names(d)
  const au = d.au.find((a) => a.id === TEMPLATE_REVISION.id)
  const row =
    mode === 'rev'
      ? {
          nomor: au?.nomor ?? TEMPLATE_REVISION.id,
          name: au?.name ?? '',
          type: au?.type ?? '',
          cycles: TEMPLATE_REVISION.cycles,
          act: 'Revision: deskripsi diperbarui, kembali New untuk persetujuan',
        }
      : { nomor: 'Automated by system', ...TEMPLATE_CREATE, act: 'Create New: status New' }
  return (
    <DataTable
      label="Data yang disimpan"
      rowKey={(r) => r.nomor}
      rows={[row]}
      columns={[
        { id: 'nomor', header: 'Nomor', cell: (r) => r.nomor },
        {
          id: 'name',
          header: 'Nama Audit Universe',
          cell: (r) => (
            <>
              <b>{r.name}</b>
              <Muted>{r.type}</Muted>
            </>
          ),
        },
        { id: 'bc', header: 'Business Cycle', cell: (r) => r.cycles.map((c) => n.bc(c)).join(', ') },
        { id: 'act', header: 'Hasil', cell: (r) => r.act },
      ]}
    />
  )
}

function AuUploadDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  return (
    <UploadDialog
      kind="au"
      onClose={onClose}
      onUpload={(mode) => {
        let id = TEMPLATE_REVISION.id
        store.update((x) => {
          if (mode === 'rev') {
            const rec = x.au.find((a) => a.id === TEMPLATE_REVISION.id)
            if (!rec) return
            rec.desc = TEMPLATE_REVISION.desc
            rec.cycles = TEMPLATE_REVISION.cycles
            rec.status = 'New'
            rec.step = -1
            pushHistory(x, rec, 'Upload Template Revision', 'Revisi_Audit_Universe.xlsx')
            return
          }
          const no = String(x.au.length + 1).padStart(3, '0')
          id = `AU-2028-${no}`
          const rec: Au = {
            id,
            nomor: `AU/ICOFR/2028/${no}`,
            ...TEMPLATE_CREATE,
            cycles: [...TEMPLATE_CREATE.cycles],
            active: 'Aktif',
            status: 'New',
            step: -1,
            history: [],
          }
          pushHistory(x, rec, 'Upload Template Create New', 'Audit_Universe_Baru.xlsx')
          x.au.push(rec)
        })
        toast({
          tone: 'ok',
          title: 'Upload saved',
          message:
            mode === 'rev'
              ? 'The Audit Universe was revised and is New again for approval.'
              : 'A new Audit Universe was created with status New.',
        })
        navigate(`/icofr/au/${id}`)
      }}
      preview={(mode) => <UploadPreview mode={mode} />}
    />
  )
}

export function AuList() {
  const d = useData()
  const n = names(d)
  const [open, setOpen] = useState<null | 'upload' | 'new' | { au: Au; to: string }>(null)
  return (
    <ListPage
      title="Audit Universe"
      sub="The ICoFR audit population per type, built from the business cycles in Master Data."
      actions={
        <>
          <Button variant="secondary" icon={<Icon name="upload" size={20} />} onPress={() => canUpload(d) && setOpen('upload')}>
            Download & Upload
          </Button>
          <Button icon={<Icon name="plus" size={20} />} onPress={() => canCreate(d) && setOpen('new')}>
            Create New Audit Universe
          </Button>
        </>
      }
    >
      <ListView
        id="au"
        rows={d.au}
        fields={[
          { k: 'nomor', label: 'Nomor', get: (a) => a.nomor },
          { k: 'name', label: 'Nama Audit Universe', get: (a) => a.name },
          { k: 'type', label: 'Tipe Audit Universe', type: 'enum', get: (a) => a.type },
          { k: 'cycle', label: 'Business Cycle', type: 'enum', get: (a) => a.cycles, fmt: (v) => n.bc(String(v)) },
          { k: 'cycles', label: 'Jumlah Business Cycle', type: 'number', get: (a) => a.cycles.length },
          { k: 'ctls', label: 'Kontrol', type: 'number', get: (a) => auStats(d, a).ctls },
          { k: 'status', label: 'Status Dokumen', type: 'enum', get: (a) => a.status },
          { k: 'active', label: 'Status', type: 'enum', get: (a) => (a.active === 'Aktif' ? 'Aktif' : 'Inactive') },
        ]}
        noun={['audit universe', 'audit universes']}
        href={(a) => `/icofr/au/${a.id}`}
        {...listWorkflow(d, 'au')}
        card={(a) => {
          const s = auStats(d, a)
          return {
            code: a.nomor,
            title: a.name,
            sub: a.type,
            icon: 'nv-universe',
            status: ['status', 'active'],
            tags: ['cycle'],
            facts: [
              ['Business Cycle', a.cycles.length],
              ['Sub-Cycle', s.sc],
              [
                'Kontrol',
                <>
                  {s.ctls} <span style={{ fontWeight: 400 }}>({s.key} key)</span>
                </>,
              ],
            ],
            actions: (
              <Button
                variant="ghost"
                size="sm"
                onPress={() => canToggle(d, a) && setOpen({ au: a, to: a.active === 'Aktif' ? 'Inactive' : 'Aktif' })}
              >
                {a.active === 'Aktif' ? 'Deactivate' : 'Reactivate'}
              </Button>
            ),
          }
        }}
      />
      {open === 'upload' && <AuUploadDialog onClose={() => setOpen(null)} />}
      {open === 'new' && <CreateAuDialog onClose={() => setOpen(null)} />}
      {open && typeof open === 'object' && <ToggleActiveDialog au={open.au} to={open.to} onClose={() => setOpen(null)} />}
    </ListPage>
  )
}

function AddCyclesDialog({ au, onClose }: { au: Au; onClose: () => void }) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const options = d.businessCycles.filter((b) => !au.cycles.includes(b.id) && b.status === 'Approved')
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(o) => !o && onClose()}
      title="Add Business Cycle"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!picked.length}
            onPress={() => {
              store.update((x) => {
                const rec = x.au.find((a) => a.id === au.id)
                if (rec) {
                  rec.cycles = [...rec.cycles, ...picked]
                  pushHistory(x, rec, 'Add Business Cycle', picked.join(', '))
                }
              })
              toast({ tone: 'ok', message: `${picked.length} Business Cycle added.` })
              close()
            }}
          >
            Add
          </Button>
        </>
      )}
    >
      {options.length ? (
        <PickTable label="Business Cycle" rows={options} columns={CYCLE_COLUMNS} picked={picked} onChange={setPicked} />
      ) : (
        <p className="m-0">Seluruh Business Cycle sudah masuk ruang lingkup.</p>
      )}
    </Dialog>
  )
}

function RemoveCyclesDialog({ au, onClose }: { au: Au; onClose: () => void }) {
  const d = useData()
  const [picked, setPicked] = useState<string[]>([])
  const [why, setWhy] = useState('')
  const rows = au.cycles.map((id) => d.businessCycles.find((b) => b.id === id)).filter((b): b is BusinessCycle => !!b)
  return (
    <Dialog
      isOpen
      wide
      isDismissable={!why}
      onOpenChange={(o) => !o && onClose()}
      title="Remove Business Cycle"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isDisabled={!why.trim() || !picked.length}
            onPress={() => {
              store.update((x) => {
                const rec = x.au.find((a) => a.id === au.id)
                if (!rec) return
                rec.cycles = rec.cycles.filter((c) => !picked.includes(c))
                pushHistory(x, rec, 'Remove Business Cycle', why.trim())
              })
              close()
            }}
          >
            Remove {picked.length || ''} business cycle{picked.length === 1 ? '' : 's'}
          </Button>
        </>
      )}
    >
      <PickTable label="Business Cycle" rows={rows} columns={CYCLE_COLUMNS} picked={picked} onChange={setPicked} />
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={why} onChange={setWhy} />
    </Dialog>
  )
}

function submitErrors(au: { name: string; type: string; cycles: string[]; inactiveCycles: string[] }) {
  const errors: string[] = []
  if (!au.name.trim()) errors.push('Nama Audit Universe is required.')
  if (!au.type) errors.push('Tipe Audit Universe is required.')
  if (/Financial Reporting/.test(au.type) && !au.cycles.length) errors.push('Add at least one Business Cycle to the scope.')
  if (au.inactiveCycles.length) errors.push(`Business Cycle not active in Master Data: ${au.inactiveCycles.join(', ')}.`)
  return { errors }
}

export function AuDetail() {
  const { id } = useParams()
  const d = useData()
  const au = collection<Au & WfRecord>(d, 'au').find((a) => a.id === id)
  const draft = useDraft(au)
  const [open, setOpen] = useState<null | 'add' | 'rm'>(null)
  if (!au) return <NotFound what="Audit Universe" back="/icofr/au" />

  const n = names(d)
  const edit = canSubmit(d, 'au', au)
  const active = au.active === 'Aktif' ? 'Aktif' : 'Inactive'
  const save = () => {
    if (!draft.get('name')?.trim() || !draft.get('type')) {
      toast({ tone: 'err', message: 'Nama Audit Universe and Tipe Audit Universe are required.' })
      return
    }
    saveDraft('au', au.id, draft.draft)
    draft.clear()
  }
  const scs = d.subCycles.filter((s) => au.cycles.includes(s.bc))
  const bps = d.businessProcesses.filter((b) => scs.some((s) => s.id === b.sc))

  const info = edit ? (
    <FieldGrid
      fields={[
        {
          label: 'Nama Audit Universe',
          value: <EditText edit={edit} label="Nama Audit Universe" value={draft.get('name')} onChange={(v) => draft.set('name', v)} />,
        },
        {
          label: 'Status Audit Universe',
          value: (
            <>
              <StatusPill label={au.status} /> <StatusPill label={active} />
            </>
          ),
        },
        {
          label: 'Nomor Audit Universe',
          full: true,
          value: (
            <>
              {au.nomor} <MutedText>Automated by system</MutedText>
            </>
          ),
        },
        {
          label: 'Deskripsi Audit Universe',
          full: true,
          value: (
            <EditText edit={edit} label="Deskripsi Audit Universe" rows={4} value={draft.get('desc', '')} onChange={(v) => draft.set('desc', v)} />
          ),
        },
        {
          label: 'Tipe Audit Universe',
          full: true,
          value: (
            <EditSelect
              edit={edit}
              label="Tipe Audit Universe"
              value={draft.get('type')}
              options={d.lov.auTypes}
              onChange={(v) => draft.set('type', v)}
            />
          ),
        },
        ...(au.inactiveReason ? [{ label: 'Alasan nonaktif', full: true, value: <MultiLine>{au.inactiveReason}</MultiLine> }] : []),
      ]}
    />
  ) : (
    <InfoStack>
      <InfoTiles>
        <InfoTile icon="file" label="Nomor Audit Universe" value={<DocNo value={au.nomor} />} sub={<StatusPill label={au.status} size="sm" solid />} />
        <InfoTile icon="nv-universe" label="Tipe Audit Universe" value={au.type || '-'} sub="Audit population per type" />
        <InfoTile
          icon="check"
          label="Keaktifan"
          value={active}
          sub={active === 'Aktif' ? 'In use for the PAT' : 'Not offered to a new PAT'}
        />
        <InfoTile
          icon="shield"
          label="Scope"
          value={`${au.cycles.length} business cycles`}
          sub={`${scs.length} sub-cycles, ${bps.length} business processes`}
        />
      </InfoTiles>
      {au.inactiveReason ? (
        <InfoPair>
          <InfoNote icon="book" label="Deskripsi Audit Universe">
            {au.desc || '-'}
          </InfoNote>
          <InfoNote icon="alert" label="Alasan nonaktif">
            {au.inactiveReason}
          </InfoNote>
        </InfoPair>
      ) : (
        <InfoNote icon="book" label="Deskripsi Audit Universe">
          {au.desc || '-'}
        </InfoNote>
      )}
    </InfoStack>
  )

  const scope = (
    <ScopeTree
      title="Ruang Lingkup Audit Universe"
      bcs={au.cycles.map((bc) => ({
        name: n.bc(bc),
        scs: scs
          .filter((s) => s.bc === bc)
          .map((s) => ({
            id: s.id,
            name: s.name,
            desc: s.desc,
            bps: bps
              .filter((b) => b.sc === s.id)
              .map((b) => ({ id: b.id, name: b.name, owner: b.bpo || s.owner || '-', apps: b.apps.map((a) => n.asset(a)) })),
          })),
      }))}
      empty={<Callout>Belum ada Business Cycle.</Callout>}
      actions={
        edit && (
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<Icon name="trash" size={16} />}
              isDisabled={!au.cycles.length}
              onPress={() => setOpen('rm')}
            >
              Remove Business Cycle
            </Button>
            <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setOpen('add')}>
              Add Business Cycle
            </Button>
          </>
        )
      }
    />
  )

  const riskRows = au.cycles.map((bc) => ({ id: bc, bc: d.businessCycles.find((b) => b.id === bc), r: cycleRisk(d, bc) }))
  const risk = (
    <Section title="Indikasi risiko per Business Cycle (usulan, bukan dari UI Simulasi)">
      <DataTable
        label="Indikasi risiko per Business Cycle"
        rowKey={(r) => r.id}
        rows={riskRows}
        columns={[
          { id: 'bc', header: 'Business Cycle', cell: (r) => <b>{r.bc?.name ?? r.id}</b> },
          { id: 'sc', header: 'Sub-Cycle', align: 'end', cell: (r) => r.r.sc },
          { id: 'bp', header: 'Business Process', align: 'end', cell: (r) => r.r.bp },
          { id: 'rk', header: 'Risiko / Kontrol', align: 'end', cell: (r) => `${r.r.risks} / ${r.r.ctls}` },
          {
            id: 'lvl',
            header: 'Indikasi tingkat risiko',
            cell: (r) => {
              const [label, tone] = riskBand(r.r.score)
              return (
                <>
                  <StatusPill label={label} tone={tone} size="sm" /> <MutedText>{r.r.score.toFixed(1)}</MutedText>
                </>
              )
            },
          },
        ]}
      />
      <ProposalNote>
        Usulan: rata-rata skor risiko (dari IRMS, Lini 2) atas risiko di bawah siklus. SOP Modul 6 menyatakan Audit Universe disusun
        berdasarkan profil risiko; BRD tidak memuatnya.
      </ProposalNote>
    </Section>
  )

  const inactiveCycles = au.cycles.filter((c) => {
    const bc = d.businessCycles.find((b) => b.id === c)
    return !bc || bc.status !== 'Approved' || (bc.active ?? 'Aktif') !== 'Aktif'
  })

  return (
    <DetailPage
      kicker={au.nomor}
      title={au.name}
      statuses={[au.status, active]}
      meta={<MutedText>{au.nomor}</MutedText>}
      actions={edit && <SaveDraftButton dirty={draft.dirty} onSave={save} />}
    >
      <SteppedPage
        label="Audit Universe steps"
        lock={editLock(d, 'au', edit, au, 'Audit Universe')}
        approval={
          <WorkflowPanel
            coll="au"
            rec={au}
            checks={() => submitErrors({ name: au.name, type: au.type, cycles: au.cycles, inactiveCycles })}
          />
        }
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: au.type || '',
            content: (
              <>
                <Section title="Audit Universe Information">{info}</Section>
                {!edit && (
                  <Section title="Rute persetujuan">
                    <ApprovalRoutes
                      current="au"
                      currentLabel="This Audit Universe"
                      routes={[{ key: 'au', label: 'Audit Universe', wf: d.workflows.au }]}
                    />
                  </Section>
                )}
              </>
            ),
          },
          { id: 'scope', label: 'Ruang Lingkup', sub: `${au.cycles.length} business cycle`, content: scope },
          { id: 'risk', label: 'Indikasi Risiko', sub: 'Usulan dari profil risiko', content: risk },
        ]}
      />
      {open === 'add' && <AddCyclesDialog au={au} onClose={() => setOpen(null)} />}
      {open === 'rm' && <RemoveCyclesDialog au={au} onClose={() => setOpen(null)} />}
    </DetailPage>
  )
}
