import { useState } from 'react'
import { KkpaGroups, type KkpaControlRow } from '../../../../components/plan/KkpaProgress'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Icon } from '../../../../components/ui/Icon'
import { nameOf } from '../../../../lib/records'
import { useData } from '../../data'
import type { Mapa, MapaControl } from '../../data/types'
import { CreateKkpaDialog } from './Dialogs'

export function KkpaStep({ m, edit }: { m: Mapa; edit: boolean }) {
  const d = useData()
  const [creating, setCreating] = useState(false)
  const processName = nameOf(d, 'businessProcesses')
  const controlName = (id: string) => String(d.controls.find((c) => c.id === id)?.name ?? id)
  const kkpas = d.kkpa.filter((k) => k.mapa === m.id)
  const execution = m.schedule.find((s) => s.name === 'Pelaksanaan Audit')
  const open = m.controls.filter((c) => c.inScope && !c.kkpa)
  const row = (c: MapaControl): KkpaControlRow => ({
    id: c.id,
    name: controlName(c.id),
    sc: processName(c.bp),
    owner: c.owner,
    auditor: c.auditor,
  })
  return (
    <>
      <KkpaGroups
        kkpas={kkpas.map((k) => ({
          id: k.id,
          nomor: k.nomor,
          name: k.name,
          status: k.status,
          auditor: k.auditor,
          tipe: 'TOD dan TOE',
          periode: execution?.start ? `${execution.start} s.d. ${execution.end}` : '-',
          href: `/it/kkpa/${k.id}`,
          controls: m.controls.filter((c) => c.kkpa === k.id).map(row),
        }))}
        unmapped={open.map(row)}
        groupLabel="Business process"
        actions={
          edit &&
          open.length > 0 && (
            <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setCreating(true)}>
              Create KKPA
            </Button>
          )
        }
      />
      <ProposalNote>
        One KKPA holds the controls of one business process tested by one auditor (BRD 03 function 29). A KKPA the KTA tests goes to the MA only.
      </ProposalNote>
      {creating && <CreateKkpaDialog m={m} onClose={() => setCreating(false)} />}
    </>
  )
}
