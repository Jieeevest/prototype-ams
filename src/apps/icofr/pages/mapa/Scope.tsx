import { Button } from '../../../../components/ui/Button'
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
import type { Mapa, Removal } from '../../data/types'
import { names } from '../../lookups'
import { SMALL_SECONDARY, Tracked, masterOf, updateMapa, type OpenDialog } from './common'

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
  const markReceived = () =>
    updateMapa(m.id, (rec, data) => {
      rec.docs = {
        ...(rec.docs ?? {}),
        ...Object.fromEntries(
          stale
            .filter((id) => rec.docs?.[id]?.bpm === 'Diminta' || rec.docs?.[id]?.rcm === 'Diminta')
            .map((id) => [id, { bpm: CURRENT, rcm: CURRENT }]),
        ),
      }
      pushHistory(data, rec, 'BPM dan RCM diterima')
    })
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
        actions={
          canChange &&
          open && (
            <>
              <Button {...SMALL_SECONDARY} icon={<Icon name="trash" size={16} />} onPress={() => open({ k: 'scopeRm' })}>
                Remove Scope Audit
              </Button>
              {(edit || m.status === 'Approved') && (
                <Button {...SMALL_SECONDARY} icon={<Icon name="plus" size={16} />} onPress={() => open({ k: 'scopeAdd' })}>
                  Add Scope Audit
                </Button>
              )}
            </>
          )
        }
      />
      {stale.length > 0 && (
        <Callout>
          BPM or RCM not current for {stale.length} business process{stale.length > 1 ? 'es' : ''}:{' '}
          {stale.map((id) => md.bp(id)?.name ?? id).join(', ')}. Generate Control warns until they are current.{' '}
          {['KTA', 'ATA'].includes(role) && (
            <>
              <Button size="sm" variant="secondary" onPress={requestDocs}>
                Kirim Nota Dinas Permintaan BPM dan RCM
              </Button>{' '}
              <Button size="sm" variant="secondary" onPress={markReceived}>
                Tandai diterima
              </Button>
            </>
          )}
        </Callout>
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
