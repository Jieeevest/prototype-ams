import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { CheckList, DocSheet } from '../../../../components/ui/Doc'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { formatDate, rupiah } from '../../../../lib/format'
import { collection, currentRole, currentUser } from '../../../../lib/store'
import type { WfRecord } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { HistoryEntry } from '../../../../lib/types'
import type { Ap, Kkpt, Tema } from '../../data/types'
import { RiskPill } from '../../fieldwork'
import { PROTOTYPE_DATE, controlLineage, names } from '../../lookups'
import { temaLabel } from '../../tema'
import { CONFIRMED, temasOf } from './scoring'

interface BaDefisiensi extends WfRecord {
  nomor: string
  mapa: string
  tanggal: string
  kkpts: string[]
  history: HistoryEntry[]
}

const ROOT_CAUSE_GROUPS = ['People', 'Process', 'System']

const rootCauseGroup = (kategori: string) => (kategori === 'Technology' ? 'System' : kategori)

export function actionPlansOf(d: ReturnType<typeof useData>, kkptId: string): Ap[] {
  const rekIds = d.rekomendasi.filter((r) => r.kkpt === kkptId).map((r) => r.id)
  return d.ap.filter((a) => rekIds.includes(a.rek))
}

export function TemaRegister() {
  const d = useData()
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const canCreate = ['ATA', 'KTA'].includes(currentRole(d))
  const kkptOf = (temaId: string) => d.kkpt.filter((k) => k.tema === temaId)
  return (
    <Section
      title="Tema Defisiensi"
      actions={
        canCreate && (
          <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setCreating(true)}>
            Create Tema Defisiensi
          </Button>
        )
      }
    >
      <DataTable
        label="Tema Defisiensi"
        rowKey={(t) => t.id}
        rows={temasOf(d)}
        empty="No deficiency theme yet."
        columns={[
          {
            id: 'kode',
            header: 'Kode',
            nowrap: true,
            cell: (t) => (
              <Button size="sm" variant="ghost" onPress={() => setOpenId(t.id)}>
                {t.kode}
              </Button>
            ),
          },
          { id: 'judul', header: 'Judul Tema', isRowHeader: true, cell: (t) => t.judul },
          { id: 'risk', header: 'Risiko', cell: (t) => <RiskPill level={t.risiko} /> },
          { id: 'ctl', header: 'Kontrol', cell: (t) => t.controls.join(', ') },
          { id: 'kkpt', header: 'Matriks Defisiensi', align: 'end', cell: (t) => kkptOf(t.id).length },
          {
            id: 'ap',
            header: 'Action Plan',
            align: 'end',
            cell: (t) => kkptOf(t.id).flatMap((k) => actionPlansOf(d, k.id)).length,
          },
          { id: 'kkpe', header: 'KKPE', align: 'end', cell: (t) => d.kkpe.filter((e) => e.tema === t.id).length },
        ]}
      />
      {openId && <TemaDialog id={openId} onClose={() => setOpenId(null)} />}
      {creating && <CreateTemaDialog onClose={() => setCreating(false)} />}
    </Section>
  )
}

function TemaDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useData()
  const tema = temasOf(d).find((t) => t.id === id)
  if (!tema) return null
  const kkpts = d.kkpt.filter((k) => k.tema === id)
  const plans = kkpts.flatMap((k) => actionPlansOf(d, k.id))
  const kkpes = d.kkpe.filter((e) => e.tema === id)
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title={`${tema.kode} · ${tema.judul}`}
      footer={(close) => <Button onPress={close}>Close</Button>}
    >
      <p className="m-0">
        Risiko <RiskPill level={tema.risiko} /> · Kontrol{' '}
        {tema.controls.map((c, i) => (
          <span key={c}>
            {i > 0 && ', '}
            <DocLink href={`/icofr/ref/ctl/${c}`}>{c}</DocLink>
          </span>
        ))}
      </p>
      <DataTable
        label="Matriks Defisiensi pada tema ini"
        rowKey={(k) => k.id}
        rows={kkpts}
        empty="No Matriks Defisiensi linked yet."
        columns={[
          {
            id: 'no',
            header: 'Nomor Matriks Defisiensi',
            nowrap: true,
            cell: (k) => <DocLink href={`/icofr/kkpt/${k.id}`}>{k.nomor}</DocLink>,
          },
          { id: 'name', header: 'Nama Matriks Defisiensi', isRowHeader: true, cell: (k) => k.name },
          { id: 'st', header: 'Status Remediasi', cell: (k) => <StatusPill label={k.remediasi} size="sm" /> },
        ]}
      />
      <DataTable
        label="Action Plan pada tema ini"
        rowKey={(a) => a.id}
        rows={plans}
        empty="No action plan yet."
        columns={[
          {
            id: 'id',
            header: 'Action Plan',
            nowrap: true,
            cell: (a) => <DocLink href={`/icofr/rpm/ap/${a.id}`}>{a.id}</DocLink>,
          },
          { id: 'name', header: 'Judul', isRowHeader: true, cell: (a) => a.name },
          { id: 'st', header: 'Status Remediasi', cell: (a) => <StatusPill label={a.remediasi} size="sm" /> },
        ]}
      />
      <DataTable
        label="KKPE pada tema ini"
        rowKey={(e) => e.id}
        rows={kkpes}
        empty="No quantification scenario yet."
        columns={[
          {
            id: 'id',
            header: 'KKPE',
            nowrap: true,
            cell: (e) => <DocLink href={`/icofr/kkpe/${e.id}`}>{e.id}</DocLink>,
          },
          { id: 'judul', header: 'Judul Skenario DA', isRowHeader: true, cell: (e) => String(e.judul ?? '') },
        ]}
      />
    </Dialog>
  )
}

function CreateTemaDialog({ onClose }: { onClose: () => void }) {
  const d = useData()
  const [cycle, setCycle] = useState(d.businessCycles[0]?.id ?? '')
  const [judul, setJudul] = useState('')
  const [risiko, setRisiko] = useState('Medium')
  const [controls, setControls] = useState<string[]>([])
  const cycleControls = d.controls.filter((c) => controlLineage(d, c.id).bc?.id === cycle)
  const nextKode = () => {
    let i = 1
    while (temasOf(d).some((t) => t.kode === `${cycle}.${String(i).padStart(2, '0')}`)) i++
    return `${cycle}.${String(i).padStart(2, '0')}`
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Create Tema Defisiensi"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!judul.trim() || !controls.length}
            onPress={() => {
              const kode = nextKode()
              store.update((draft) => {
                const list = (draft.tema ??= [])
                list.push({
                  id: `TD-${String(list.length + 1).padStart(2, '0')}`,
                  kode,
                  judul: judul.trim(),
                  risiko,
                  controls,
                } as Tema)
              })
              toast({ tone: 'ok', message: `Tema ${kode} created.` })
              close()
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <Select
        label="Segmen (Business Cycle)"
        size="md"
        items={d.businessCycles.map((c) => ({ id: c.id, label: `${c.id} · ${c.name}` }))}
        value={cycle || null}
        onChange={(v) => {
          setCycle(String(v ?? ''))
          setControls([])
        }}
        description={`Kode otomatis: ${nextKode()}`}
      />
      <TextField label="Judul Tema" isRequired size="md" value={judul} onChange={setJudul} />
      <Select
        label="Risiko"
        size="md"
        items={['High', 'Medium', 'Low'].map((r) => ({ id: r, label: r }))}
        value={risiko}
        onChange={(v) => setRisiko(String(v ?? 'Medium'))}
      />
      <CheckList
        label="Kontrol"
        isRequired
        items={cycleControls.map((c) => ({ id: c.id, label: c.id, hint: c.name }))}
        value={controls}
        onChange={setControls}
        empty="No control in this segment."
      />
    </Dialog>
  )
}

export function MatrixRegister({ initial }: { initial?: string }) {
  const d = useData()
  const nm = names(d)
  const mapas = d.mapa.filter((m) => d.kkpt.some((k) => k.mapa === m.id))
  const [mapaId, setMapaId] = useState(initial && d.mapa.some((m) => m.id === initial) ? initial : (mapas[0]?.id ?? ''))
  const inMapa = d.kkpt.filter((k) => k.mapa === mapaId && k.status !== 'Canceled')
  const confirmed = inMapa.filter((k) => k.konfirmasi === CONFIRMED)
  const unconfirmed = inMapa.length - confirmed.length
  const ba = collection<BaDefisiensi>(d, 'baDefisiensi').find((b) => b.mapa === mapaId)
  const ratified = ba?.status === 'Approved'
  const generate = () => {
    if (currentRole(d) !== 'ATA')
      return toast({
        tone: 'err',
        message: 'The Berita Acara is prepared by an Anggota Tim Audit. Switch role in the top bar.',
      })
    if (!confirmed.length) return toast({ tone: 'err', message: 'No confirmed Matriks Defisiensi on this MAPA yet.' })
    store.update((draft) => {
      const list = ((draft as { baDefisiensi?: BaDefisiensi[] }).baDefisiensi ??= [])
      const seq = String(list.length + 1).padStart(3, '0')
      list.push({
        id: `BAKD-${mapaId}`,
        nomor: `BAKD/2027/${seq}`,
        mapa: mapaId,
        tanggal: PROTOTYPE_DATE,
        kkpts: confirmed.map((k) => k.id),
        status: 'New',
        step: -1,
        history: [],
      })
    })
    toast({ tone: 'ok', message: 'Berita Acara Kesepakatan Defisiensi generated.' })
  }
  const refresh = () =>
    store.update((draft) => {
      const rec = collection<BaDefisiensi>(draft, 'baDefisiensi').find((b) => b.mapa === mapaId)
      if (rec) rec.kkpts = confirmed.map((k) => k.id)
    })
  return (
    <>
      <Section
        title="Tampilan Matriks"
        actions={
          <Select
            label="MAPA"
            labelHidden
            size="md"
            items={mapas.map((m) => ({ id: m.id, label: m.nomor }))}
            value={mapaId || null}
            onChange={(v) => setMapaId(String(v ?? ''))}
          />
        }
      >
        {unconfirmed > 0 && (
          <Callout tone="warn">
            {unconfirmed} Matriks Defisiensi on this MAPA {unconfirmed === 1 ? 'is' : 'are'} not yet confirmed with the auditee and stay out of
            the matrix and the LHA (Status Konfirmasi Defisiensi).
          </Callout>
        )}
        <DataTable
          label="Tampilan Matriks"
          rowKey={(k) => k.id}
          rows={confirmed}
          empty="No confirmed Matriks Defisiensi on this MAPA."
          columns={[
            { id: 'sc', header: 'Siklus', cell: (k) => controlLineage(d, k.ctl).sc?.name ?? '-' },
            {
              id: 'no',
              header: 'Nomor Matriks Defisiensi',
              nowrap: true,
              isRowHeader: true,
              cell: (k) => <DocLink href={`/icofr/kkpt/${k.id}`}>{k.nomor}</DocLink>,
            },
            {
              id: 'ctl',
              header: 'Kontrol / Atribut',
              cell: (k) => (
                <>
                  {k.ctl}
                  <br />
                  <MutedText>{k.attrDefisien || '-'}</MutedText>
                </>
              ),
            },
            {
              id: 'tema',
              header: 'Tema',
              nowrap: true,
              cell: (k) => temasOf(d).find((t) => t.id === k.tema)?.kode ?? '-',
            },
            { id: 'kondisi', header: 'Kondisi Defisiensi', cell: (k) => k.kondisi ?? '-' },
            {
              id: 'fsli',
              header: 'FSLI / Nilai Terdampak',
              cell: (k) => (
                <>
                  {d.fsli.find((f) => f.id === k.akunTerkait)?.name ?? '-'}
                  <br />
                  <MutedText>{k.nilaiTerdampak ? rupiah(k.nilaiTerdampak) : '-'}</MutedText>
                </>
              ),
            },
            { id: 'tipe', header: 'Tipe Defisiensi', cell: (k) => (k.tipeDefisiensi === 'OD' ? 'Desain' : 'Operasi') },
            ...ROOT_CAUSE_GROUPS.map((group) => ({
              id: `akar-${group}`,
              header: `Akar Penyebab ${group}`,
              cell: (k: Kkpt) =>
                (k.penyebab ?? [])
                  .filter((p) => p.l1 === group)
                  .map((p, i) => (
                    <div key={i}>
                      {temaLabel(p.l3 || p.l2)}
                      {p.desc ? `: ${p.desc}` : ''}
                    </div>
                  )),
            })),
            ...ROOT_CAUSE_GROUPS.map((group) => ({
              id: `rtl-${group}`,
              header: `Rencana Tindak Lanjut ${group}`,
              cell: (k: Kkpt) =>
                actionPlansOf(d, k.id)
                  .filter((a) => rootCauseGroup(a.kategori) === group)
                  .map((a) => <div key={a.id}>{a.name}</div>),
            })),
            {
              id: 'tenggat',
              header: 'Tenggat',
              nowrap: true,
              cell: (k) => {
                const deadlines = actionPlansOf(d, k.id)
                  .map((a) => a.deadline)
                  .sort()
                return deadlines.length ? formatDate(deadlines[deadlines.length - 1]) : '-'
              },
            },
            {
              id: 'ok',
              header: 'Disepakati',
              cell: () => <StatusPill label={ratified ? 'Ya' : 'Belum'} tone={ratified ? 'green' : 'grey'} size="sm" />,
            },
          ]}
        />
      </Section>
      <Section
        title="Berita Acara Kesepakatan Defisiensi"
        actions={
          <>
            {!ba && (
              <Button size="sm" icon={<Icon name="file" size={16} />} onPress={generate}>
                Generate Berita Acara
              </Button>
            )}
            {ba && ['New', 'Rejected'].includes(ba.status) && currentRole(d) === 'ATA' && (
              <Button size="sm" variant="secondary" onPress={refresh}>
                Refresh from the matrix
              </Button>
            )}
          </>
        }
      >
        {ba ? (
          <div className="flex flex-col gap-4">
            <WorkflowPanel coll="baDefisiensi" rec={ba} title="Berita Acara" />
            <DocSheet
              title="BERITA ACARA KESEPAKATAN DEFISIENSI"
              sub={
                <>
                  {ba.nomor} · {nm.mapaNo(ba.mapa)} · {formatDate(ba.tanggal)}
                </>
              }
              parts={[
                {
                  title: 'Defisiensi yang disepakati',
                  body: ba.kkpts
                    .map((id, i) => {
                      const k = d.kkpt.find((x) => x.id === id)
                      return `${i + 1}. ${k?.nomor ?? id}: ${k?.name ?? ''}`
                    })
                    .join('\n'),
                },
                {
                  title: 'Penandatangan',
                  body: 'Group Head auditee dan Internal Audit Head, setelah reviu Ketua Tim Audit dan persetujuan Manajer Audit.',
                },
              ]}
              foot={ratified ? 'Disahkan' : `Status ${ba.status}`}
            />
          </div>
        ) : (
          <Callout>
            Generate the Berita Acara once the deficiencies in the matrix are agreed with the auditee. It is reviewed by the KTA,
            approved by the MA and ratified by the Internal Audit Head.
          </Callout>
        )}
      </Section>
    </>
  )
}

export function RclRegister() {
  const d = useData()
  const rows = d.kkpt.filter((k) => k.usulanRcl || (['Approved', 'Closed'].includes(k.status) && k.tipeDefisiensi === 'OD'))
  return (
    <Section title="Usulan pemutakhiran RCL">
      <Callout>
        Approved findings and ICoFR test results go to ORD/DRD as input for updating the RCL (SOP Modul 6). Design deficiencies are
        the usual candidates.
      </Callout>
      <DataTable
        label="Usulan pemutakhiran RCL"
        rowKey={(k) => k.id}
        rows={rows}
        empty="No proposal yet."
        columns={[
          {
            id: 'no',
            header: 'Nomor Matriks Defisiensi',
            nowrap: true,
            isRowHeader: true,
            cell: (k) => <DocLink href={`/icofr/kkpt/${k.id}`}>{k.nomor}</DocLink>,
          },
          {
            id: 'ctl',
            header: 'Kontrol',
            nowrap: true,
            cell: (k) => <DocLink href={`/icofr/ref/ctl/${k.ctl}`}>{k.ctl}</DocLink>,
          },
          {
            id: 'tipe',
            header: 'Tipe Defisiensi',
            cell: (k) => (k.tipeDefisiensi === 'OD' ? 'Desain (ToD)' : 'Operasi (ToE)'),
          },
          {
            id: 'note',
            header: 'Usulan',
            cell: (k) => k.usulanRcl?.note ?? <MutedText>Not proposed yet: open the Matriks Defisiensi to propose</MutedText>,
          },
          { id: 'by', header: 'Diajukan', cell: (k) => (k.usulanRcl ? `${k.usulanRcl.by} · ${k.usulanRcl.at}` : '-') },
          {
            id: 'st',
            header: 'Status',
            cell: (k) => <StatusPill label={k.usulanRcl?.status ?? 'Kandidat'} tone={k.usulanRcl ? 'blue' : 'grey'} size="sm" />,
          },
        ]}
      />
    </Section>
  )
}

export function RclDialog({ kkpt, onClose }: { kkpt: Kkpt; onClose: () => void }) {
  const d = useData()
  const [note, setNote] = useState('')
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Usulan pemutakhiran RCL"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!note.trim()}
            onPress={() => {
              store.update((draft) => {
                const rec = draft.kkpt.find((k) => k.id === kkpt.id)
                if (!rec) return
                const at = `${PROTOTYPE_DATE} ${new Date().toTimeString().slice(0, 5)}`
                rec.usulanRcl = { at, by: currentUser(d).name, note: note.trim(), status: 'Diajukan ke ORD/DRD' }
                rec.history = [
                  { at, role: currentRole(d), user: currentUser(d).name, action: 'Usulan pemutakhiran RCL', note: note.trim() },
                  ...(rec.history ?? []),
                ]
              })
              toast({
                tone: 'ok',
                title: 'Sent to ORD/DRD (simulated)',
                message: `${kkpt.nomor} proposed as input to the RCL update.`,
              })
              close()
            }}
          >
            Propose
          </Button>
        </>
      )}
    >
      <p className="m-0">
        {kkpt.nomor} · Kontrol {kkpt.ctl} · {kkpt.tipeDefisiensi === 'OD' ? 'design deficiency' : 'operating deficiency'}
      </p>
      <TextField label="Usulan perubahan RCL" isRequired rows={3} value={note} onChange={setNote} />
    </Dialog>
  )
}
