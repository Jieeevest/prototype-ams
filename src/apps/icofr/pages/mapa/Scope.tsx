import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { toast } from '../../../../components/ui/Toast'
import { MultiLine, MutedText } from '../../../../components/ui/Detail'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { ScopeTree } from '../../../../components/ui/ScopeTree'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { WorkflowPanel } from '../../../../components/workflow/WorkflowPanel'
import { currentRole } from '../../../../lib/store'
import { pushHistory, type WfRecord } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { LingkupMapa, Mapa, Removal } from '../../data/types'
import { ITGC_SEGMEN, names } from '../../lookups'
import { SMALL_SECONDARY, Tracked, masterOf, pullControls, startAddendum, updateMapa, type OpenDialog } from './common'
import { UploadDialog } from '../au/UploadDialog'
import { MapaRcmTable } from './Rcm'
import { auSubCycleIds } from '../pat/shared'

export function MapaScopeSection({ m, edit, open }: { m: Mapa; edit?: boolean; open?: OpenDialog }) {
  const d = useData()
  const nm = names(d)
  const md = masterOf(d)
  const role = currentRole(d)
  const canChange = ['KTA', 'HOA'].includes(role)
  const subCycles = m.scope.map((id) => md.sc(id)).filter((sc) => !!sc)
  const cycles = [...new Set(subCycles.map((sc) => sc.bc))]
  const jenisLabel = (bc: string) =>
    m.lingkup ? m.lingkup.filter((l) => l.segmen === bc).map((l) => l.jenis).join(', ') || '-' : bc === ITGC_SEGMEN ? 'ITGC' : 'PLC, ITAC'
  const [uploading, setUploading] = useState(false)
  const pat = d.pat.find((p) => p.id === m.pat)
  const fromFile = (pat ? pat.scope : auSubCycleIds(d)).filter((id) => !m.scope.includes(id)).slice(0, 2).map((id) => md.sc(id)).filter((sc) => !!sc)
  const fileBps = md.bps().filter((bp) => fromFile.some((sc) => sc.id === bp.sc) && !m.bps.includes(bp.id))
  const upload = () => {
    if (!fromFile.length) return toast({ tone: 'info', message: 'Every proses in the file is already in scope.' })
    let opened: number | undefined
    let pulled = 0
    updateMapa(m.id, (rec, data) => {
      opened = startAddendum(data, rec, `Upload File Ruang Lingkup: ${fromFile.map((sc) => sc.id).join(', ')}`)
      rec.scope = [...rec.scope, ...fromFile.map((sc) => sc.id)]
      rec.bps = [...rec.bps, ...fileBps.map((bp) => bp.id)]
      const added = [...new Set(fromFile.map((sc) => sc.bc))].flatMap((segmen): LingkupMapa[] =>
        segmen === ITGC_SEGMEN ? [{ jenis: 'ITGC', segmen }] : [{ jenis: 'PLC', segmen }, { jenis: 'ITAC', segmen }],
      )
      rec.lingkup = [...(rec.lingkup ?? []), ...added.filter((l) => !(rec.lingkup ?? []).some((x) => x.jenis === l.jenis && x.segmen === l.segmen))]
      pulled = pullControls(data, rec, fileBps.map((bp) => bp.id)).length
      pushHistory(data, rec, 'Upload File Ruang Lingkup', fromFile.map((sc) => sc.id).join(', '))
    })
    toast({
      tone: 'ok',
      message: `${fromFile.length} proses and ${fileBps.length} sub-proses added from the file, ${pulled} controls pulled from Master Data${opened ? `; version ${opened} opened as an addendum` : ''}.`,
    })
  }
  return (
    <>
      <ScopeTree
        bcs={cycles.map((bc) => ({
          name: `${nm.bc(bc)} (${jenisLabel(bc)})`,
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
                })),
            })),
        }))}
        empty={<Callout>No scope yet. Use Add Scope Audit.</Callout>}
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
      {cycles.length > 0 && (
        <div className="flex flex-col gap-2 min-w-0">
          <h3 className="m-0 font-sans text-14 leading-[20px] font-semibold text-ink">RCM per segmen</h3>
          <MapaRcmTable m={m} segs={cycles} canEdit={role === 'KTA' && (!!edit || m.status === 'Approved')} />
        </div>
      )}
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
              empty="Every proses in the file is already in scope."
              columns={[
                { id: 'id', header: 'Proses', nowrap: true, cell: (sc) => sc.id },
                { id: 'name', header: 'Nama', isRowHeader: true, cell: (sc) => sc.name },
                { id: 'bp', header: 'Sub-proses', cell: (sc) => fileBps.filter((bp) => bp.sc === sc.id).map((bp) => bp.name).join(', ') || '-' },
              ]}
            />
          )}
        />
      )}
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
                      ? `Sub-proses ${md.bp(r.target)?.name ?? r.target}`
                      : `Proses ${md.sc(r.target)?.name ?? r.target}`}{' '}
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
      <Callout>An approved removal drops the object, its sub-proses and controls from the MAPA.</Callout>
    </Section>
  )
}
