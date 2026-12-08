import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { Dialog } from '../../../../components/ui/Dialog'
import { FileField } from '../../../../components/ui/FileField'
import { toast } from '../../../../components/ui/Toast'
import { MultiLine, MutedText } from '../../../../components/ui/Detail'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { ScopeTree } from '../../../../components/ui/ScopeTree'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory, uploadError, type WfRecord } from '../../../../lib/workflow'
import { useData } from '../../data'
import { formatStamp, nowStamp } from '../../../../lib/format'
import type { Mapa, Removal } from '../../data/types'
import { names } from '../../lookups'
import { SMALL_SECONDARY, Tracked, masterOf, pullControls, startAddendum, updateMapa, type OpenDialog } from './common'
import { UploadDialog } from '../au/UploadDialog'
import { auSubCycleIds } from '../pat/shared'

const CURRENT = 'Terkini'

export function MapaScopeSection({ m, edit, open }: { m: Mapa; edit?: boolean; open?: OpenDialog }) {
  const d = useData()
  const nm = names(d)
  const md = masterOf(d)
  const role = currentRole(d)
  const canChange = ['KTA', 'HOA'].includes(role)
  const subCycles = m.scope.map((id) => md.sc(id)).filter((sc) => !!sc)
  const cycles = [...new Set(subCycles.map((sc) => sc.bc))]
  const stale = m.bps.filter((id) => m.docs?.[id]?.bpm !== CURRENT || m.docs?.[id]?.rcm !== CURRENT)
  const [uploading, setUploading] = useState(false)
  const pat = d.pat.find((p) => p.id === m.pat)
  const fromFile = (pat ? pat.scope : auSubCycleIds(d)).filter((id) => !m.scope.includes(id)).slice(0, 2).map((id) => md.sc(id)).filter((sc) => !!sc)
  const fileBps = md.bps().filter((bp) => fromFile.some((sc) => sc.id === bp.sc) && !m.bps.includes(bp.id))
  const upload = () => {
    if (!fromFile.length) return toast({ tone: 'info', message: 'Every sub-cycle in the file is already in scope.' })
    let opened: number | undefined
    let pulled = 0
    updateMapa(m.id, (rec, data) => {
      opened = startAddendum(data, rec, `Upload File Ruang Lingkup: ${fromFile.map((sc) => sc.id).join(', ')}`)
      rec.scope = [...rec.scope, ...fromFile.map((sc) => sc.id)]
      rec.bps = [...rec.bps, ...fileBps.map((bp) => bp.id)]
      pulled = pullControls(data, rec, fileBps.map((bp) => bp.id)).length
      pushHistory(data, rec, 'Upload File Ruang Lingkup', fromFile.map((sc) => sc.id).join(', '))
    })
    toast({
      tone: 'ok',
      message: `${fromFile.length} sub-cycle and ${fileBps.length} business process added from the file, ${pulled} controls pulled from Master Data${opened ? `; version ${opened} opened as an addendum` : ''}.`,
    })
  }
  const requestDocs = () =>
    updateMapa(m.id, (rec, data) => {
      rec.docs = {
        ...(rec.docs ?? {}),
        ...Object.fromEntries(
          stale.map((id) => [
            id,
            { bpm: rec.docs?.[id]?.bpm === CURRENT ? CURRENT : 'Diminta', rcm: rec.docs?.[id]?.rcm === CURRENT ? CURRENT : 'Diminta' },
          ]),
        ),
      }
      pushHistory(data, rec, 'Nota Dinas Permintaan Dokumentasi BPM dan RCM', stale.join(', '))
    })
  const canUploadDocs = ['KTA', 'ATA'].includes(role) && !['Closed', 'Canceled'].includes(m.status)
  const [docsOf, setDocsOf] = useState<string | null>(null)
  return (
    <>
      <ScopeTree
        bcs={cycles.map((bc) => ({
          name: nm.bc(bc),
          scs: subCycles
            .filter((sc) => sc.bc === bc)
            .map((sc) => ({
              id: sc.id,
              name: sc.name,
              desc: sc.desc,
              bps: md
                .bps()
                .filter((bp) => bp.sc === sc.id && m.bps.includes(bp.id))
                .map((bp) => ({
                  id: bp.id,
                  name: bp.name,
                  desc: bp.desc,
                  owner: bp.bpo || sc.owner || '-',
                  apps: bp.apps.map(md.app),
                  docs: m.docs?.[bp.id] ?? { bpm: 'Belum Diminta', rcm: 'Belum Diminta' },
                })),
            })),
        }))}
        empty={<Callout>No scope yet. Use Add Scope Audit.</Callout>}
        docAction={(bp) => (
          <Button size="sm" variant="ghost" icon={<Icon name={canUploadDocs ? 'upload' : 'file'} size={14} />} onPress={() => setDocsOf(bp.id)}>
            {canUploadDocs ? 'Upload BPM/RCM' : 'View BPM/RCM'}
          </Button>
        )}
        actions={
          canChange &&
          open && (
            <>
              <Button {...SMALL_SECONDARY} icon={<Icon name="trash" size={16} />} onPress={() => open({ k: 'scopeRm' })}>
                Remove Scope Audit
              </Button>
              {(edit || m.status === 'Approved') && (
                <>
                  <Button {...SMALL_SECONDARY} icon={<Icon name="upload" size={16} />} onPress={() => setUploading(true)}>
                    Upload File Ruang Lingkup
                  </Button>
                  <Button {...SMALL_SECONDARY} icon={<Icon name="plus" size={16} />} onPress={() => open({ k: 'scopeAdd' })}>
                    Add Scope Audit
                  </Button>
                </>
              )}
            </>
          )
        }
      />
      {uploading && (
        <UploadDialog
          kind="mapaScope"
          onClose={() => setUploading(false)}
          onUpload={upload}
          preview={() => (
            <DataTable
              label="Ruang lingkup dari file"
              rowKey={(sc) => sc.id}
              rows={fromFile}
              empty="Every sub-cycle in the file is already in scope."
              columns={[
                { id: 'id', header: 'Sub-Cycle', nowrap: true, cell: (sc) => sc.id },
                { id: 'name', header: 'Nama', isRowHeader: true, cell: (sc) => sc.name },
                { id: 'bp', header: 'Business process', cell: (sc) => fileBps.filter((bp) => bp.sc === sc.id).map((bp) => bp.name).join(', ') || '-' },
              ]}
            />
          )}
        />
      )}
      {stale.length > 0 && (
        <Callout>
          BPM or RCM not current for {stale.length} business process{stale.length > 1 ? 'es' : ''}:{' '}
          {stale.map((id) => md.bp(id)?.name ?? id).join(', ')}. Request the current BPM and RCM before testing.{' '}
          {['KTA', 'ATA'].includes(role) && (
            <Button size="sm" variant="secondary" onPress={requestDocs}>
              Kirim Nota Dinas Permintaan BPM dan RCM
            </Button>
          )}
        </Callout>
      )}
      {docsOf && <BpmRcmDialog m={m} bp={docsOf} canUpload={canUploadDocs} onClose={() => setDocsOf(null)} />}
    </>
  )
}

export function MapaRemovalsSection({ m }: { m: Mapa }) {
  const md = masterOf(useData())
  const removals = md.removals().filter((r) => r.parent === m.id && r.kind === 'Penghapusan Ruang Lingkup MAPA')
  if (!removals.length) return null
  return (
    <Section title="Permintaan Penghapusan Ruang Lingkup (tambahan BRD)">
      {removals.map((r) => (
        <div key={r.id} className="flex flex-col gap-3">
          <FieldGrid
            fields={[
              { label: 'Nomor', value: Tracked(r.id) },
              { label: 'Status', value: <StatusPill label={r.status} /> },
              {
                label: 'Objek',
                full: true,
                value: (
                  <>
                    {r.targetType === 'BP'
                      ? `Business Process ${md.bp(r.target)?.name ?? r.target}`
                      : `Sub-Cycle ${md.sc(r.target)?.name ?? r.target}`}{' '}
                    <MutedText>{r.target}</MutedText>
                  </>
                ),
              },
              { label: 'Justifikasi', full: true, value: <MultiLine>{r.justification}</MultiLine> },
              { label: 'File Pendukung', full: true, value: r.file ? String(r.file) : '-' },
            ]}
          />
          <WorkflowPanel coll="removals" rec={r as Removal & WfRecord} title={`Penghapusan ${r.id}`} />
        </div>
      ))}
      <Callout>An approved removal drops the object, its business processes and controls from the MAPA.</Callout>
    </Section>
  )
}

const DOC_KINDS = [
  { id: 'bpm', label: 'BPM', full: 'Business Process Model' },
  { id: 'rcm', label: 'RCM', full: 'Risk Control Matrix' },
] as const

function BpmRcmDialog({ m, bp, canUpload, onClose }: { m: Mapa; bp: string; canUpload: boolean; onClose: () => void }) {
  const d = useData()
  const md = masterOf(d)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const doc = m.docs?.[bp] ?? { bpm: 'Belum Diminta', rcm: 'Belum Diminta' }
  const latest = (kind: string) => (doc.files ?? []).filter((f) => f.kind === kind)[0]
  const errors = Object.entries(picked).flatMap(([kind, name]) => {
    const e = uploadError(name, 1.4)
    return e ? [`${kind.toUpperCase()}: ${e}`] : []
  })
  const ready = Object.keys(picked).length > 0 && !errors.length
  const upload = () => {
    updateMapa(m.id, (rec, data) => {
      const cur = rec.docs?.[bp] ?? { bpm: 'Belum Diminta', rcm: 'Belum Diminta' }
      const at = nowStamp()
      const by = currentUser(data).name
      const added = Object.entries(picked).map(([kind, name]) => ({ kind, name, sizeMb: 1.4, at, by }))
      rec.docs = {
        ...(rec.docs ?? {}),
        [bp]: {
          ...cur,
          ...Object.fromEntries(added.map((f) => [f.kind, CURRENT])),
          files: [...added, ...(cur.files ?? [])],
        },
      }
      pushHistory(data, rec, 'Upload BPM/RCM', `${bp}: ${added.map((f) => `${f.kind.toUpperCase()} ${f.name}`).join(', ')}`)
    })
    toast({ tone: 'ok', message: `${Object.keys(picked).map((k) => k.toUpperCase()).join(' and ')} uploaded for ${md.bp(bp)?.name ?? bp}.` })
  }
  return (
    <Dialog
      isOpen
      title={`BPM and RCM: ${md.bp(bp)?.name ?? bp}`}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            {canUpload ? 'Cancel' : 'Close'}
          </Button>
          {canUpload && (
            <Button
              icon={<Icon name="upload" size={18} />}
              isDisabled={!ready}
              onPress={() => {
                upload()
                close()
              }}
            >
              Upload
            </Button>
          )}
        </>
      )}
    >
      <p className="m-0 text-14 leading-[20px] text-gray-700">
        The current documents from Lini 1 and Lini 2 for {bp}. Uploading a file marks it as Terkini; earlier files stay in the history.
      </p>
      {DOC_KINDS.map((k) => {
        const file = latest(k.id)
        return (
          <section key={k.id} className="flex flex-col gap-2 p-4 rounded-xl border border-line">
            <div className="flex items-center gap-2">
              <b className="text-14 leading-[20px] font-semibold">{k.label}</b>
              <span className="text-12 leading-[18px] text-gray-700">{k.full}</span>
              <span className="ml-auto">
                <StatusPill label={doc[k.id]} size="sm" />
              </span>
            </div>
            <span className="text-14 leading-[20px]">
              {file ? (
                <>
                  {file.name}
                  <span className="text-12 leading-[18px] text-gray-700"> ({file.by}, {formatStamp(file.at)})</span>
                </>
              ) : (
                <span className="text-gray-700">No file uploaded yet.</span>
              )}
            </span>
            {canUpload && (
              <FileField
                label={file ? `Replace ${k.label}` : `Upload ${k.label}`}
                accept={['application/pdf', '.xlsx', '.docx', '.pptx', '.zip']}
                onChange={(names) =>
                  setPicked((p) => {
                    const next = { ...p }
                    if (names[0]) next[k.id] = names[0]
                    else delete next[k.id]
                    return next
                  })
                }
              />
            )}
          </section>
        )
      })}
      {errors.length > 0 && <Callout tone="warn">{errors.join(' ')}</Callout>}
    </Dialog>
  )
}
