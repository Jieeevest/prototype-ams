import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { Dialog } from '../../../../components/ui/Dialog'
import { FileField } from '../../../../components/ui/FileField'
import { Icon } from '../../../../components/ui/Icon'
import { Callout } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { formatDate, formatStamp } from '../../../../lib/format'
import { currentUser } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData, type Data } from '../../data'
import type { Mapa, RcmVersion } from '../../data/types'
import { countOf, currentRcm, diffRcm, pendingRcm, proposeRcm, recordsOf, restoreRcm, stageRcm, versionsOf, type RcmChange } from '../../rcm'
import { SMALL_SECONDARY, startAddendum, updateMapa } from './common'

const CHANGE_TONE = { Baru: 'green', Berubah: 'amber', Dihapus: 'red' } as const

export const rcmLabel = (v?: RcmVersion) => (v ? `v${v.versi}, ${v.nomor}` : '-')

export function RcmCurrent({ d, seg }: { d: Data; seg: string }) {
  const v = currentRcm(d, seg)
  if (!v) return <>Belum ada RCM.</>
  return (
    <>
      Berlaku <b>{rcmLabel(v)}</b>, tanggal RCM {formatDate(v.tanggal)}, diperbarui {formatStamp(v.effectiveAt ?? v.at)} oleh {v.by}
      {v.bpm && <>, BPM {v.bpm}</>}
    </>
  )
}

export function RcmDiffCounts({ changes }: { changes: RcmChange[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {(['Baru', 'Berubah', 'Dihapus'] as const).map((k) => (
        <StatusPill key={k} label={`${countOf(changes, k)} ${k.toLowerCase()}`} tone={countOf(changes, k) ? CHANGE_TONE[k] : 'grey'} size="sm" />
      ))}
    </span>
  )
}

export function RcmRejected({ count }: { count?: number }) {
  if (!count) return null
  return <Callout tone="warn">{count} kontrol non-key ditolak dari file RCM. RCM hanya berisi key control.</Callout>
}

export function RcmDiffTable({ changes, same }: { changes: RcmChange[]; same: number }) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <DataTable
        label="Perbedaan RCM"
        rowKey={(c) => `${c.kind}-${c.id}`}
        rows={changes}
        empty="Tidak ada perbedaan dengan RCM yang berlaku."
        columns={[
          { id: 'kind', header: 'Objek', nowrap: true, cell: (c) => c.kind },
          { id: 'id', header: 'Kode', nowrap: true, cell: (c) => c.id },
          { id: 'name', header: 'Nama', cell: (c) => c.name },
          { id: 'change', header: 'Perubahan', nowrap: true, cell: (c) => <StatusPill label={c.change} tone={CHANGE_TONE[c.change]} size="sm" /> },
          { id: 'fields', header: 'Field berubah', cell: (c) => c.fields.join(', ') || '-' },
        ]}
      />
      <span className="font-sans text-12 leading-[18px] text-gray-700">{same} objek lain tidak berubah.</span>
    </div>
  )
}

export function pendingDiff(d: Data, v: RcmVersion) {
  return diffRcm(recordsOf(d, v.segmen), v.records ?? recordsOf(d, v.segmen))
}

export function BaseWarning({ d, v }: { d: Data; v: RcmVersion }) {
  const cur = currentRcm(d, v.segmen)
  if (!cur || v.base === cur.versi) return null
  return (
    <Callout tone="warn">
      Usulan disusun dari v{v.base ?? '-'}, sekarang berlaku v{cur.versi}. Perbedaan dihitung terhadap v{cur.versi}.
    </Callout>
  )
}

export function MapaRcmTable({ m, segs, canEdit }: { m: Mapa; segs: string[]; canEdit: boolean }) {
  const d = useData()
  const [upload, setUpload] = useState<string | null>(null)
  const [view, setView] = useState<RcmVersion | null>(null)
  const pending = pendingRcm(d, m.id)
  const cancel = (v: RcmVersion) =>
    updateMapa(m.id, (rec, data) => {
      const x = data.rcmVersions.find((y) => y.id === v.id)
      if (x) x.status = 'Dibatalkan'
      pushHistory(data, rec, 'Usulan RCM dibatalkan', `${v.segmen} v${v.versi}`)
    })
  return (
    <>
      <DataTable
        label="RCM per segmen"
        rowKey={(seg) => seg}
        rows={segs}
        columns={[
          { id: 'seg', header: 'Segmen', cell: (seg) => <b>{d.businessCycles.find((b) => b.id === seg)?.name ?? seg}</b> },
          {
            id: 'cur',
            header: 'RCM berlaku',
            cell: (seg) => {
              const v = currentRcm(d, seg)
              return v ? (
                <>
                  {rcmLabel(v)}
                  <span className="block text-12 leading-[18px] text-gray-700">
                    Tanggal RCM {formatDate(v.tanggal)}, diperbarui {formatStamp(v.effectiveAt ?? v.at)}
                  </span>
                  {v.bpm && <span className="block text-12 leading-[18px] text-gray-700">BPM {v.bpm}</span>}
                </>
              ) : (
                '-'
              )
            },
          },
          {
            id: 'pending',
            header: 'Usulan MAPA ini',
            cell: (seg) => {
              const v = pending.find((x) => x.segmen === seg)
              if (!v) return '-'
              return (
                <span className="flex flex-col gap-1 items-start">
                  <span>
                    v{v.versi}, menunggu approval MAPA
                  </span>
                  {v.bpm && <span className="text-12 leading-[18px] text-gray-700">BPM {v.bpm}</span>}
                  <RcmDiffCounts changes={pendingDiff(d, v).changes} />
                </span>
              )
            },
          },
          {
            id: 'act',
            header: '',
            cell: (seg) => {
              const v = pending.find((x) => x.segmen === seg)
              return (
                <span className="flex flex-wrap gap-2 justify-end">
                  {v && (
                    <Button size="sm" variant="ghost" icon={<Icon name="file" size={14} />} onPress={() => setView(v)}>
                      Lihat perbedaan
                    </Button>
                  )}
                  {canEdit && v && (
                    <Button size="sm" variant="ghost" icon={<Icon name="trash" size={14} />} onPress={() => cancel(v)}>
                      Batalkan
                    </Button>
                  )}
                  {canEdit && (
                    <Button {...SMALL_SECONDARY} icon={<Icon name="upload" size={14} />} onPress={() => setUpload(seg)}>
                      Upload ulang
                    </Button>
                  )}
                </span>
              )
            },
          },
        ]}
      />
      {upload && <RcmUploadDialog m={m} seg={upload} onClose={() => setUpload(null)} />}
      {view && (
        <Dialog
          isOpen
          wide
          title={`Perbedaan RCM ${d.businessCycles.find((b) => b.id === view.segmen)?.name ?? view.segmen} v${view.versi}`}
          onOpenChange={(open) => !open && setView(null)}
          footer={(close) => (
            <Button variant="secondary" onPress={close}>
              Close
            </Button>
          )}
        >
          <div className="flex flex-col gap-3">
            <p className="m-0 font-sans text-14 leading-[20px]">
              <RcmCurrent d={d} seg={view.segmen} />.
            </p>
            <p className="m-0 font-sans text-14 leading-[20px]">
              Usulan v{view.versi}: RCM {view.file}, BPM {view.bpm ?? '-'}.
            </p>
            <BaseWarning d={d} v={view} />
            <RcmRejected count={view.rejected} />
            <RcmDiffTable {...pendingDiff(d, view)} />
          </div>
        </Dialog>
      )}
    </>
  )
}

function RcmUploadDialog({ m, seg, onClose }: { m: Mapa; seg: string; onClose: () => void }) {
  const d = useData()
  const [file, setFile] = useState('')
  const [bpm, setBpm] = useState('')
  const user = currentUser(d).name
  const proposal = file && bpm ? proposeRcm(d, seg, file, bpm, user, m.id) : undefined
  const diff = proposal && diffRcm(recordsOf(d, seg), proposal.records ?? recordsOf(d, seg))
  const name = d.businessCycles.find((b) => b.id === seg)?.name ?? seg
  const save = () => {
    let opened: number | undefined
    updateMapa(m.id, (rec, data) => {
      opened = startAddendum(data, rec, `Upload ulang RCM ${name}`)
      const v = proposeRcm(data, seg, file, bpm, user, rec.id)
      stageRcm(data, v)
      pushHistory(data, rec, 'Upload ulang RCM', `${name} v${v.versi} (${file}, ${bpm})`)
    })
    toast({ tone: 'ok', message: `RCM ${name} disimpan sebagai usulan; berlaku setelah MAPA Approved${opened ? `. Versi ${opened} dibuka sebagai adendum` : ''}.` })
    onClose()
  }
  return (
    <Dialog
      isOpen
      wide
      title={`Upload ulang RCM ${name}`}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button icon={<Icon name="upload" size={18} />} isDisabled={!file || !bpm} onPress={save}>
            Simpan usulan
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 font-sans text-14 leading-[20px]">
          <RcmCurrent d={d} seg={seg} />.
        </p>
        <FileField label="File RCM (Excel, hanya key control)" accept={['.xlsx', '.xls']} onChange={(names) => setFile(names[0] ?? '')} />
        <FileField label="File BPM (PDF atau Visio)" accept={['.pdf', '.vsd', '.vsdx']} onChange={(names) => setBpm(names[0] ?? '')} />
        {diff && proposal && (
          <>
            <span className="flex flex-wrap items-center gap-2 font-sans text-14 leading-[20px]">
              Usulan v{proposal.versi} dibanding RCM berlaku: <RcmDiffCounts changes={diff.changes} />
            </span>
            <RcmRejected count={proposal.rejected} />
            <RcmDiffTable {...diff} />
            <Callout>RCM baru masuk Master Data setelah MAPA Approved. Semua project lalu memakai versi ini.</Callout>
          </>
        )}
      </div>
    </Dialog>
  )
}

const VERSION_TONE = { Berlaku: 'green', Usulan: 'amber', Diganti: 'grey', Dibatalkan: 'grey' } as const

export function RcmVersionsPanel({ seg }: { seg: string }) {
  const d = useData()
  const [restore, setRestore] = useState<RcmVersion | null>(null)
  const cur = currentRcm(d, seg)
  const rows = versionsOf(d, seg)
  const doRestore = (v: RcmVersion) => {
    let made: RcmVersion | undefined
    store.update((data) => {
      const from = data.rcmVersions.find((x) => x.id === v.id)
      if (from) made = restoreRcm(data, from, currentUser(data).name)
    })
    if (made) toast({ tone: 'ok', message: `RCM v${v.versi} dipulihkan sebagai v${made.versi} dan langsung berlaku.` })
  }
  return (
    <>
      <DataTable
        label="Versi RCM"
        rowKey={(v) => v.id}
        rows={rows}
        empty="Belum ada versi RCM."
        columns={[
          { id: 'versi', header: 'Versi', nowrap: true, cell: (v) => <><b>v{v.versi}</b>{v.note && <span className="block text-12 leading-[18px] text-gray-700">{v.note}</span>}</> },
          { id: 'status', header: 'Status', nowrap: true, cell: (v) => <StatusPill label={v.status} tone={VERSION_TONE[v.status]} size="sm" /> },
          { id: 'nomor', header: 'Nomor dan file', cell: (v) => <>{v.nomor}<span className="block text-12 leading-[18px] text-gray-700">RCM {v.file}</span>{v.bpm && <span className="block text-12 leading-[18px] text-gray-700">BPM {v.bpm}</span>}</> },
          { id: 'tanggal', header: 'Tanggal RCM', nowrap: true, cell: (v) => formatDate(v.tanggal) },
          { id: 'by', header: 'Diunggah', cell: (v) => <>{v.by}<span className="block text-12 leading-[18px] text-gray-700">{formatStamp(v.at)}</span></> },
          { id: 'eff', header: 'Berlaku sejak', nowrap: true, cell: (v) => (v.effectiveAt ? formatStamp(v.effectiveAt) : v.status === 'Usulan' ? `Menunggu approval ${v.mapa ?? ''}` : '-') },
          {
            id: 'act',
            header: '',
            cell: (v) =>
              v.status === 'Diganti' && v.records ? (
                <Button size="sm" variant="ghost" icon={<Icon name="left" size={14} />} onPress={() => setRestore(v)}>
                  Pulihkan
                </Button>
              ) : null,
          },
        ]}
      />
      {restore && (
        <Dialog
          isOpen
          wide
          role="alertdialog"
          title={`Pulihkan RCM v${restore.versi}`}
          onOpenChange={(open) => !open && setRestore(null)}
          footer={(close) => (
            <>
              <Button variant="secondary" onPress={close}>
                Cancel
              </Button>
              <Button
                icon={<Icon name="left" size={18} />}
                onPress={() => {
                  doRestore(restore)
                  close()
                }}
              >
                Pulihkan
              </Button>
            </>
          )}
        >
          <div className="flex flex-col gap-3">
            <Callout tone="warn">
              v{restore.versi} langsung berlaku menggantikan v{cur?.versi ?? '-'}. Semua project memakai versi ini; v{cur?.versi ?? '-'} tetap tersimpan.
            </Callout>
            <RcmDiffTable {...diffRcm(recordsOf(d, seg), restore.records ?? recordsOf(d, seg))} />
          </div>
        </Dialog>
      )}
    </>
  )
}
