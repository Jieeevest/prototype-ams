import { useState } from 'react'
import { useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout, Section, Stack } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { formatDate } from '../../../lib/format'
import { currentRole, currentUser } from '../../../lib/store'
import { pushHistory } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Lha, LhaPengiriman } from '../data/types'
import { LhaPreview } from './lha/Preview'

const CHANNELS = ['DiO', 'Email', 'Surat fisik', 'Diserahkan langsung']

const STATUSES = ['Terkirim', 'Diterima', 'Didisposisikan']

const STATUS_TONE: Record<string, 'blue' | 'green' | 'amber'> = { Terkirim: 'blue', Diterima: 'green', Didisposisikan: 'amber' }

const RECORDER_ROLES = ['ATA', 'KTA']

const finalReports = (d: Data) => d.lha.filter((l) => l.status === 'Approved')

const reportTitle = (tipe: string) => (tipe === 'DCP' ? 'LHA DCP' : `LHA ${tipe}`)

const deliveries = (l: Lha) => l.pengiriman ?? []

const distributionStatus = (l: Lha) => {
  const list = deliveries(l)
  if (!list.length) return 'Belum didistribusikan'
  return list.every((p) => p.status !== 'Terkirim') ? 'Seluruhnya diterima' : 'Menunggu penerimaan'
}

const DISTRIBUTION_TONE: Record<string, 'grey' | 'amber' | 'green'> = {
  'Belum didistribusikan': 'grey',
  'Menunggu penerimaan': 'amber',
  'Seluruhnya diterima': 'green',
}

export function AuditeeList() {
  const d = useData()
  return (
    <div>
      <PageHeader
        kicker="3 · Follow-up"
        title="Distribusi LHA"
        sub="Lini 3 records who received each final audit report, when it was sent and when it was received."
      />
      <ListView
        id="distribusi"
        rows={finalReports(d)}
        noun={['report', 'reports']}
        quick="distribusi"
        empty="Belum ada LHA final."
        href={(l) => `/icofr/distribusi/${l.id}`}
        fields={[
          { k: 'nomor', label: 'Nomor LHA', get: (l) => l.nomor },
          { k: 'laporan', label: 'Laporan', type: 'enum', get: (l) => l.tipe, fmt: (v) => reportTitle(String(v)) },
          { k: 'mapa', label: 'MAPA', get: (l) => d.mapa.find((m) => m.id === l.mapa)?.name ?? l.mapa },
          { k: 'dio', label: 'Nomor Surat DiO', get: (l) => l.dio },
          { k: 'penerima', label: 'Penerima', type: 'number', get: (l) => deliveries(l).length },
          {
            k: 'distribusi',
            label: 'Status distribusi',
            type: 'enum',
            get: distributionStatus,
            tone: (v) => DISTRIBUTION_TONE[String(v)],
          },
        ]}
        card={(l) => ({
          code: l.nomor,
          title: reportTitle(l.tipe),
          sub: d.mapa.find((m) => m.id === l.mapa)?.name ?? l.mapa,
          icon: 'nv-report',
          status: ['distribusi'],
          facts: [
            ['Nomor Surat DiO', l.dio ?? '-'],
            ['Penerima', deliveries(l).length],
            ['Diterima', deliveries(l).filter((p) => p.status !== 'Terkirim').length],
          ],
          people: deliveries(l).map((p) => p.penerima),
        })}
      />
    </div>
  )
}

export function AuditeeDetail() {
  const { id } = useParams()
  const d = useData()
  const [dialog, setDialog] = useState<{ edit?: LhaPengiriman } | null>(null)
  const lha = d.lha.find((l) => l.id === id)
  if (!lha || lha.status !== 'Approved') return <NotFound what="Report" back="/icofr/distribusi" />
  const canRecord = RECORDER_ROLES.includes(currentRole(d))
  const mapa = d.mapa.find((m) => m.id === lha.mapa)
  const list = deliveries(lha)
  return (
    <DetailPage
      kicker={`Distribusi LHA · ${lha.nomor}`}
      title={`${reportTitle(lha.tipe)} · ${mapa?.name ?? ''}`}
      statuses={[distributionStatus(lha)]}
      actions={
        canRecord && (
          <Button icon={<Icon name="plus" size={18} />} onPress={() => setDialog({})}>
            Catat Pengiriman
          </Button>
        )
      }
    >
      <Stack>
        {!canRecord && <Callout>The ATA or KTA records the distribution. Switch role in the top bar.</Callout>}
        <Section title="Informasi LHA">
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Nomor LHA', value: lha.nomor },
              { label: 'Tipe', value: reportTitle(lha.tipe) },
              { label: 'Nomor Surat DiO', value: lha.dio ?? '-' },
              { label: 'MAPA', value: mapa?.nomor ?? lha.mapa },
            ]}
          />
        </Section>
        <Section title="Penerima dan status penerimaan">
          <DataTable
            label="Distribusi LHA"
            rowKey={(p) => p.id}
            rows={list}
            empty="Belum ada pengiriman yang dicatat."
            columns={[
              { id: 'id', header: 'ID', nowrap: true, cell: (p) => p.id },
              {
                id: 'to',
                header: 'Penerima',
                cell: (p) => (
                  <>
                    <b>{p.penerima}</b>
                    <div>
                      <MutedText>{[p.jabatan, p.unit].filter(Boolean).join(', ')}</MutedText>
                    </div>
                  </>
                ),
              },
              { id: 'kirim', header: 'Tanggal kirim', nowrap: true, cell: (p) => formatDate(p.tglKirim) },
              { id: 'kanal', header: 'Kanal', cell: (p) => p.kanal },
              { id: 'dok', header: 'Dokumen rujukan', cell: (p) => p.dokumen || '-' },
              { id: 'st', header: 'Status', cell: (p) => <StatusPill label={p.status} tone={STATUS_TONE[p.status]} size="sm" /> },
              { id: 'terima', header: 'Tanggal diterima', nowrap: true, cell: (p) => (p.tglTerima ? formatDate(p.tglTerima) : '-') },
              { id: 'cat', header: 'Catatan / disposisi', cell: (p) => p.catatan || '-' },
              {
                id: 'act',
                header: '',
                cell: (p) =>
                  canRecord && (
                    <Button size="sm" variant="secondary" icon={<Icon name="edit" size={16} />} onPress={() => setDialog({ edit: p })}>
                      Perbarui
                    </Button>
                  ),
              },
            ]}
          />
        </Section>
        <Section title="Laporan hasil audit">
          <LhaPreview l={lha} />
        </Section>
      </Stack>
      {dialog && <PengirimanDialog l={lha} edit={dialog.edit} onClose={() => setDialog(null)} />}
    </DetailPage>
  )
}

function PengirimanDialog({ l, edit, onClose }: { l: Lha; edit?: LhaPengiriman; onClose: () => void }) {
  const d = useData()
  const [form, setForm] = useState({
    unit: edit?.unit ?? '',
    penerima: edit?.penerima ?? '',
    jabatan: edit?.jabatan ?? '',
    tglKirim: edit?.tglKirim ?? '',
    kanal: edit?.kanal ?? CHANNELS[0],
    dokumen: edit?.dokumen ?? l.dio ?? '',
    status: edit?.status ?? STATUSES[0],
    tglTerima: edit?.tglTerima ?? '',
    catatan: edit?.catatan ?? '',
  })
  const set = (key: keyof typeof form) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }))
  const needsReceipt = form.status !== 'Terkirim'
  const valid =
    form.unit && form.penerima.trim() && form.tglKirim && form.dokumen.trim() && (!needsReceipt || form.tglTerima)
  return (
    <Dialog
      isOpen
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title={edit ? `Perbarui pengiriman ${edit.id}` : 'Catat pengiriman LHA'}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!valid}
            onPress={() => {
              let recorded = ''
              store.update((data) => {
                const rec = data.lha.find((x) => x.id === l.id)
                if (!rec) return
                const list = rec.pengiriman ?? []
                const total = data.lha.reduce((sum, x) => sum + (x.pengiriman ?? []).length, 0)
                const entry: LhaPengiriman = {
                  id: edit?.id ?? `DST-${String(total + 1).padStart(3, '0')}`,
                  unit: form.unit,
                  penerima: form.penerima.trim(),
                  jabatan: form.jabatan.trim(),
                  tglKirim: form.tglKirim,
                  kanal: form.kanal,
                  dokumen: form.dokumen.trim(),
                  status: form.status,
                  tglTerima: needsReceipt ? form.tglTerima : '',
                  catatan: form.catatan.trim(),
                  dicatatOleh: currentUser(data).name,
                }
                recorded = entry.id
                rec.pengiriman = edit ? list.map((x) => (x.id === edit.id ? entry : x)) : [...list, entry]
                pushHistory(data, rec, edit ? 'Perbarui distribusi LHA' : 'Catat distribusi LHA', `${entry.id}: ${entry.penerima}, ${entry.status}`)
              })
              toast({ tone: 'ok', title: 'Distribusi LHA', message: `${recorded} recorded.` })
              close()
            }}
          >
            Simpan
          </Button>
        </>
      )}
    >
      <Select
        label="Unit / divisi penerima"
        isRequired
        size="md"
        items={d.unitKerja.map((u) => ({ id: u.name, label: u.name }))}
        value={form.unit || null}
        onChange={(v) => set('unit')(String(v ?? ''))}
      />
      <div className="grid grid-cols-2 max-[640px]:grid-cols-1 gap-3">
        <TextField label="Nama penerima" isRequired size="md" value={form.penerima} onChange={set('penerima')} />
        <TextField label="Jabatan" size="md" value={form.jabatan} onChange={set('jabatan')} />
        <TextField label="Tanggal kirim" isRequired size="md" type="date" value={form.tglKirim} onChange={set('tglKirim')} />
        <Select
          label="Kanal pengiriman"
          isRequired
          size="md"
          items={CHANNELS.map((c) => ({ id: c, label: c }))}
          value={form.kanal}
          onChange={(v) => set('kanal')(String(v ?? CHANNELS[0]))}
        />
      </div>
      <TextField
        label="Dokumen rujukan"
        isRequired
        size="md"
        value={form.dokumen}
        onChange={set('dokumen')}
        description="Nomor surat DiO, memo atau tanda terima."
      />
      <div className="grid grid-cols-2 max-[640px]:grid-cols-1 gap-3">
        <Select
          label="Status penerimaan"
          isRequired
          size="md"
          items={STATUSES.map((s) => ({ id: s, label: s }))}
          value={form.status}
          onChange={(v) => set('status')(String(v ?? STATUSES[0]))}
        />
        <TextField
          label="Tanggal diterima"
          isRequired={needsReceipt}
          isDisabled={!needsReceipt}
          size="md"
          type="date"
          value={form.tglTerima}
          onChange={set('tglTerima')}
        />
      </div>
      <TextField label="Catatan / disposisi" rows={2} value={form.catatan} onChange={set('catatan')} />
    </Dialog>
  )
}
