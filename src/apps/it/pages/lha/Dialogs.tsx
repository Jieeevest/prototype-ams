import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { CheckboxField } from '../../../../components/ui/CheckboxField'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import type { Lha } from '../../data/types'
import { addRealisasi, sendLha, updateLha } from './model'

export function RealisasiDialog({ lha, onClose }: { lha: Lha; onClose: () => void }) {
  const [tipe, setTipe] = useState('Biaya Perjalanan Dinas')
  const [jumlah, setJumlah] = useState('')
  const [tanggal, setTanggal] = useState('')
  const [catatan, setCatatan] = useState('')
  return (
    <Dialog
      isOpen
      title="Realisasi anggaran"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            onPress={() => {
              const error = updateLha(
                lha.id,
                'Add realisasi',
                (l) => {
                  l.realisasi = addRealisasi(l.realisasi, { tipe, jumlah: Number(jumlah) || 0, tanggal, catatan })
                },
                `${tipe} ${jumlah}`,
              )
              if (error) return toast({ tone: 'err', message: error })
              close()
            }}
          >
            Add
          </Button>
        </>
      )}
    >
      <Select
        label="Tipe"
        size="md"
        items={['Biaya Perjalanan Dinas', 'Biaya Selama Kegiatan'].map((t) => ({ id: t, label: t }))}
        value={tipe}
        onChange={(v) => setTipe(String(v))}
      />
      <TextField label="Jumlah (Rp)" type="number" size="md" value={jumlah} onChange={setJumlah} />
      <TextField label="Tanggal pemakaian" type="date" size="md" value={tanggal} onChange={setTanggal} />
      <TextField label="Catatan" size="md" value={catatan} onChange={setCatatan} />
    </Dialog>
  )
}

export function SendLhaDialog({ lha, owners, onClose }: { lha: Lha; owners: string[]; onClose: () => void }) {
  const [to, setTo] = useState(owners)
  return (
    <Dialog
      isOpen
      title="Send LHA"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!to.length}
            onPress={() => {
              const at = new Date().toISOString().slice(0, 10)
              const letterNo = `B.${String(Math.floor(Math.random() * 900) + 100)}-SKAI/AIT/${at.slice(5, 7)}/${at.slice(0, 4)}`
              const error = updateLha(
                lha.id,
                'Send LHA',
                (l) => Object.assign(l, sendLha(l, to, letterNo, at)),
                `${letterNo} kepada ${to.join(', ')}`,
              )
              toast(error ? { tone: 'err', message: error } : { tone: 'ok', message: `Sent. Digital Office returned ${letterNo}.` })
              close()
            }}
          >
            Send
          </Button>
        </>
      )}
    >
      <CheckboxField
        label="Penerima LHA: control owners of the MAPA"
        items={owners.map((o) => ({ id: o, label: o }))}
        value={to}
        onChange={setTo}
      />
      <Callout>Digital Office is simulated: it returns a letter number at once.</Callout>
    </Dialog>
  )
}
