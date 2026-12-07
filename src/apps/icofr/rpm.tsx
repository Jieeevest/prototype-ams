import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { CheckList } from '../../components/ui/Doc'
import { Dialog } from '../../components/ui/Dialog'
import { Icon } from '../../components/ui/Icon'
import { Callout } from '../../components/ui/Panels'
import { TextField } from '../../components/ui/TextField'
import { toast } from '../../components/ui/Toast'
import { pushHistory } from '../../lib/workflow'
import { store, useData } from './data'
import type { Ap } from './data/types'
import { DONE_REMEDIATION } from './workflow'

export type Monitoring = NonNullable<Ap['pemantauan']>

export const REMEDIATION_SUB: Record<string, string> = {
  'Tidak Dilakukan Remediasi': 'Remediasi Belum Dimulai',
  'Sedang Dalam Tahap Remediasi': 'Sedang Dalam Tahap Remediasi',
  [DONE_REMEDIATION]: DONE_REMEDIATION,
}

export function monitoringOf(ap: Ap, kesimpulan?: string): Monitoring {
  if (ap.pemantauan?.kategori && ap.pemantauan.kategori !== 'Dalam Pemantauan') return ap.pemantauan
  if (kesimpulan === 'Memadai') return { kategori: 'Memadai' }
  return {
    kategori: 'Dalam Pemantauan',
    sub: ap.pemantauan?.sub ?? REMEDIATION_SUB[ap.remediasi] ?? 'Remediasi Belum Dimulai',
  }
}

export const monitoringLabel = (m: Monitoring) => (m.kategori === 'Dalam Pemantauan' && m.sub ? `${m.kategori} · ${m.sub}` : m.kategori)

export function NdprDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const ndpr = useData().ndpr.find((n) => n.id === id)
  const [aps, setAps] = useState<string[]>(ndpr?.aps ?? [])
  const [note, setNote] = useState('')
  const [sumber, setSumber] = useState('')
  const [tgl, setTgl] = useState('')
  if (!ndpr) return null
  return (
    <Dialog
      isOpen
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title={`Catat NDTPR dari auditee: ${ndpr.id}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            icon={<Icon name="send" size={18} />}
            isDisabled={!note.trim() || !aps.length || !sumber.trim() || !tgl}
            onPress={() => {
              let no = ''
              store.update((d) => {
                const rec = d.ndpr.find((n) => n.id === ndpr.id)
                if (rec) {
                  rec.replied = 'Ya'
                  rec.ndtpr = no = `B.${500 + d.ndpr.length}-MRK/ICF/09/2027`
                  rec.ndtprNote = note
                  rec.ndtprSumber = sumber.trim()
                  rec.ndtprTgl = tgl
                  pushHistory(d, rec, 'NDTPR dicatat dari auditee', `${no}: ${aps.join(', ')}; ${sumber.trim()}`)
                }
              })
              toast({ tone: 'ok', title: 'NDTPR sent to DiO', message: `${no} recorded from the auditee's reply.` })
              close()
            }}
          >
            Catat NDTPR
          </Button>
        </>
      )}
    >
      <CheckList
        label="Action Plan yang ditindaklanjuti"
        isRequired
        items={(ndpr.aps ?? []).map((ap) => ({ id: ap, label: ap }))}
        value={aps}
        onChange={setAps}
      />
      <TextField label="Catatan tindak lanjut dari auditee" isRequired rows={3} value={note} onChange={setNote} />
      <TextField label="Sumber dokumen dari auditee" isRequired size="md" value={sumber} onChange={setSumber} />
      <TextField label="Tanggal diterima" isRequired size="md" type="date" value={tgl} onChange={setTgl} />
      <Callout>Balasan NDPR dari auditee, dicatat Maker Auditor beserta dokumen sumbernya.</Callout>
    </Dialog>
  )
}
