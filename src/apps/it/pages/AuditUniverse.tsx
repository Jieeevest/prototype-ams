import { useState } from 'react'
import { AU_TYPES, PLAN_YEAR, auScores } from '../au'
import { useData } from '../data'
import { ListView } from '../../../components/list/ListView'
import { Gap } from '../../../components/review/Annotations'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { toast } from '../../../components/ui/Toast'
import { currentRole } from '../../../lib/store'
import { listWorkflow } from '../../../lib/workflow'
import { CreateDialog } from './au/CreateDialog'
import { MarciMatrix, nextYearWork } from './au/Marci'

export { AuDetail } from './au/Detail'

export function AuList() {
  const d = useData()
  const [creating, setCreating] = useState(false)
  const scores = auScores(d.au, PLAN_YEAR)
  return (
    <div>
      <PageHeader
        kicker="Planning"
        title="Audit Universe"
        sub={`Every object the IT audit may cover in ${PLAN_YEAR}: business processes and IT assets, scored into the MARCI matrix that sets next year's assurance and advisory work.`}
        actions={<Button
          icon={<Icon name="plus" size={20} />}
          onPress={() => currentRole(d) === 'PICAU'
            ? setCreating(true)
            : toast({
              tone: 'err',
              message: 'The PIC Audit Universe creates Audit Universes. Switch role in the top bar.',
            })}
        >
          Create New Audit Universe
        </Button>}
      />
      <div className="flex flex-col gap-4 min-w-0">
        <Section title={`MARCI matrix ${PLAN_YEAR}`}>
          <div className="flex flex-col gap-4 min-w-0">
            <Callout tone="warn">
              <b>Scores and quadrants are illustrative.</b>
              {' '}The BRD defers every formula to a document BRI has not shared; the thresholds used are on each Audit Universe's Scores step.
              {' '}
              <Gap ids={['A-D-AU-1', 'A-N1']} />
            </Callout>
            <MarciMatrix d={d} scores={scores} />
          </div>
        </Section>
        <ListView
          id="it-au"
          rows={d.au}
          fields={[
            { k: 'nomor', label: 'Nomor', get: (a) => a.nomor },
            { k: 'name', label: 'Nama Audit Universe', get: (a) => a.name },
            { k: 'type', label: 'Tipe', type: 'enum', get: (a) => a.type },
            {
              k: 'marci',
              label: 'MARCI',
              type: 'enum',
              get: (a) => scores[a.id]?.quadrant ?? '-',
              tone: (v) => v === 'Mitigate' ? 'red' : v === 'Redeploy' ? 'green' : v === '-' ? 'grey' : 'amber',
            },
            { k: 'work', label: 'Next year', type: 'enum', get: (a) => nextYearWork(scores[a.id]?.quadrant) ?? '-' },
            { k: 'status', label: 'Approval', type: 'enum', get: (a) => a.status },
            {
              k: 'aktif',
              label: 'Status Aktif',
              type: 'enum',
              get: (a) => a.active,
              tone: (v) => v === 'Aktif' ? 'green' : 'grey',
            },
          ]}
          noun={['Audit Universe', 'Audit Universes']}
          quick="marci"
          pins={['type', 'status']}
          href={(a) => `/it/au/${a.id}`}
          {...listWorkflow(d, 'au')}
          card={(a) => ({
            code: a.nomor,
            title: a.name,
            sub: a.desc,
            icon: 'nv-universe',
            status: ['marci', 'status', 'aktif'],
            facts: [
              ['Tipe', a.type === AU_TYPES[0] ? 'IT' : a.type],
              ['Scope', `${a.bps.length} BP · ${a.assets.length} IT Asset`],
              ['Next year', nextYearWork(scores[a.id]?.quadrant) ?? '-'],
            ],
          })}
        />
      </div>
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
    </div>
  )
}
