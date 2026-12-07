import { useState } from 'react'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { Checkbox } from '../../../../components/ui/Checkbox'
import { DataTable } from '../../../../components/ui/DataTable'
import { Dialog } from '../../../../components/ui/Dialog'
import { Icon } from '../../../../components/ui/Icon'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { Lha } from '../../data/types'
import { kkpeLevel } from '../../ptd'
import { auditeeUnits, distribusiFor, highestLevel, kkpesOfMapa, type Distribusi } from './model'

export function SendDialog({ l, onClose }: { l: Lha; onClose: () => void }) {
  const d = useData()
  const level = highestLevel(kkpesOfMapa(d, l.mapa).map((k) => kkpeLevel(k)))
  const [list, setList] = useState<Distribusi[]>(
    () => l.distribusi ?? distribusiFor(l.tipe, level, auditeeUnits(d, l.mapa)),
  )
  const chosen = list.filter((r) => r.on)
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Send LHA to DiO"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            icon={<Icon name="send" size={18} />}
            isDisabled={!chosen.some((r) => r.peran === 'Tujuan')}
            onPress={() => {
              let nomor = ''
              store.update((data) => {
                const rec = data.lha.find((x) => x.id === l.id)
                if (rec) {
                  rec.distribusi = list
                  rec.penerima = chosen.filter((r) => r.peran === 'Tujuan').map((r) => r.name)
                  rec.dio = nomor = `B.${400 + data.lha.indexOf(rec) * 7 + 12}-HOA/ICF/${String(new Date().getMonth() + 1).padStart(2, '0')}/2027`
                  pushHistory(data, rec, 'Send to DiO', `Nomor surat ${nomor}; ${chosen.length} penerima`)
                }
              })
              toast({ tone: 'ok', title: 'Sent to DiO', message: nomor })
              close()
            }}
          >
            Send to DiO
          </Button>
        </>
      )}
    >
      <p className="m-0">
        Tingkat defisiensi tertinggi: <b>{level ?? 'tidak ada'}</b>.{' '}
        {l.tipe === 'Year-End'
          ? 'CD, SD dan MW menentukan Direksi, Dewan Komisaris dan Komite Audit.'
          : l.tipe === 'DCP'
            ? 'LHA DCP ditujukan kepada Head of Group Penanggung Jawab Draf.'
            : 'LHA Interim ditujukan kepada auditee dan Direksi terkait.'}
      </p>
      <DataTable
        label="Penerima LHA"
        rowKey={(r) => r.name}
        rows={list}
        columns={[
          {
            id: 'on',
            header: 'Kirim',
            cell: (r) => (
              <Checkbox
                aria-label={`Kirim ke ${r.name}`}
                isSelected={r.on}
                onChange={(on) => setList((prev) => prev.map((x) => (x.name === r.name ? { ...x, on } : x)))}
              />
            ),
          },
          { id: 'n', header: 'Penerima', cell: (r) => r.name },
          {
            id: 'p',
            header: 'Peran',
            cell: (r) => <StatusPill label={r.peran} size="sm" tone={r.peran === 'Tujuan' ? 'blue' : 'grey'} />,
          },
          { id: 'i', header: 'Isi yang diterima', cell: (r) => r.isi },
        ]}
      />
      <ProposalNote>
        Prototype: delivery to Digital Office is simulated and the letter number is generated. Each copy carries the disclaimer page.
      </ProposalNote>
    </Dialog>
  )
}
