import { useNavigate } from 'react-router'
import { ListView } from '../../../../components/list/ListView'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { Icon } from '../../../../components/ui/Icon'
import { PageHeader } from '../../../../components/ui/PageHeader'
import { Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { currentRole } from '../../../../lib/store'
import { listWorkflow, pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { PatProject } from '../../data/types'
import { createBlocker, elapsedPercent, generateControls, newMapa, themeOf } from './logic'

export function MapaList() {
  const d = useData()
  const navigate = useNavigate()
  const workflow = listWorkflow(d, 'mapa')
  const create = (project: PatProject) => {
    if (currentRole(d) !== 'KTA')
      return toast({ tone: 'err', message: 'The KTA Inisiator creates the MAPA. Switch role in the top bar.' })
    const pat = d.pat.find((p) => p.id === project.pat)
    if (!pat) return
    const seq = String(d.mapa.filter((m) => m.year === pat.year).length + 1).padStart(3, '0')
    const id = `MAPA-IT-${pat.year}-${seq}`
    store.update((draft) => {
      const mapa = newMapa(pat, project, id, `MAPA/IT/${pat.year}/${seq}`)
      mapa.controls = generateControls(mapa.objects, draft.risks, draft.controls, draft.unitKerja, [])
      pushHistory(draft, mapa, 'Create MAPA', `Dari ${project.nomor}`)
      draft.mapa.push(mapa)
    })
    navigate(`/it/mapa/${id}`)
  }
  return (
    <div>
      <PageHeader
        kicker="Fieldwork"
        title="MAPA"
        sub="Memorandum Analisis Perencanaan Audit: the plan of each IT Assurance engagement, from the approved project MAPAs of the PAT."
      />
      <div className="flex flex-col gap-4 min-w-0">
        <Section title="Project MAPA from the PAT">
          <DataTable
            label="Project MAPA"
            rowKey={(p) => p.id}
            rows={d.patProjects}
            empty="No project MAPA yet. HOA builds them in the PAT."
            columns={[
              {
                id: 'n',
                header: 'Project MAPA',
                isRowHeader: true,
                cell: (p) => (
                  <>
                    <b>{p.name}</b> <MutedText>{p.nomor}</MutedText>
                  </>
                ),
              },
              { id: 't', header: 'Jenis', cell: (p) => themeOf(d, p)?.type ?? '-' },
              { id: 's', header: 'Status', cell: (p) => <StatusPill label={p.status} size="sm" /> },
              {
                id: 'a',
                header: 'MAPA',
                cell: (p) => {
                  const mapa = d.mapa.find((m) => m.project === p.id)
                  if (mapa) return <MutedText>{mapa.nomor}</MutedText>
                  const blocker = createBlocker(p, themeOf(d, p)?.type ?? '', d.mapa)
                  return blocker ? (
                    <MutedText>{blocker}</MutedText>
                  ) : (
                    <Button size="sm" icon={<Icon name="plus" size={16} />} onPress={() => create(p)}>
                      Create MAPA
                    </Button>
                  )
                },
              },
            ]}
          />
        </Section>
        <ListView
          id="it-mapa"
          rows={d.mapa}
          fields={[
            { k: 'nomor', label: 'Nomor', get: (m) => m.nomor },
            { k: 'name', label: 'Judul MAPA', get: (m) => m.name },
            { k: 'kta', label: 'KTA', get: (m) => m.kta },
            { k: 'status', label: 'Status', type: 'enum', get: (m) => m.status },
          ]}
          noun={['MAPA', 'MAPA']}
          href={(m) => `/it/mapa/${m.id}`}
          {...workflow}
          card={(m) => {
            const elapsed = elapsedPercent(
              m.schedule[0]?.start,
              m.schedule[m.schedule.length - 1]?.end,
              new Date().toISOString().slice(0, 10),
            )
            return {
              code: m.nomor,
              title: m.name,
              sub: m.objectives,
              icon: 'nv-memo',
              status: ['status'],
              facts: [
                ['Objek', m.objects.filter((o) => o.inScope).length],
                ['Kontrol', m.controls.filter((c) => c.inScope).length],
                ['KKPA', d.kkpa.filter((k) => k.mapa === m.id).length],
              ],
              meter: elapsed === undefined ? undefined : { label: 'Timeline elapsed', pct: elapsed },
              people: [m.ma, m.kta, ...m.atas].filter(Boolean),
            }
          }}
        />
      </div>
    </div>
  )
}
