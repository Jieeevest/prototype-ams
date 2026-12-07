import { useState } from 'react'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import type { Kkpt } from '../../data/types'
import { createRecord, negotiationErrors, type RpmDialogReq } from './model'

export function RpmDialog({ kkpt, req, onClose }: { kkpt: Kkpt; req: RpmDialogReq; onClose: () => void }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [c, setC] = useState('')
  const [e, setE] = useState('')
  const [conclusion, setConclusion] = useState('Memadai')
  const base = {
    rec: kkpt.id,
    recId: req.r.id,
    ap: req.ap.id,
    apNomor: req.ap.nomor,
    status: 'New',
    step: -1,
    history: [],
  }
  const errors = req.kind === 'neg' ? negotiationErrors({ letter: a, reason: b, newDesc: c, newEnd: e }, req.ap) : []
  const valid = req.kind === 'fu' ? !!a.trim() : req.kind === 'eval' ? !!b.trim() : !errors.length
  const create = () => {
    if (req.kind === 'fu')
      createRecord(
        'followUps',
        'TL',
        (id, nomor) => ({ ...base, id, nomor, name: `Tindak lanjut ${req.ap.id}`, uraian: a.trim(), evidence: b.trim() }),
        req.ap.nomor,
      )
    if (req.kind === 'eval')
      createRecord(
        'evaluations',
        'EV',
        (id, nomor) => ({
          ...base,
          id,
          nomor,
          name: `Evaluasi ${req.ap.id}`,
          followUp: req.fu.id,
          conclusion,
          note: b.trim(),
        }),
        `${req.ap.nomor}: ${conclusion}`,
      )
    if (req.kind === 'neg')
      createRecord(
        'negotiations',
        'KU',
        (id, nomor) => ({
          ...base,
          id,
          nomor,
          name: `Kesepakatan ulang ${req.ap.id}`,
          letter: a.trim(),
          reason: b.trim(),
          newDesc: c.trim(),
          newEnd: e,
          oldDesc: req.ap.desc,
          oldEnd: req.ap.end,
        }),
        req.ap.nomor,
      )
    toast({ tone: 'ok', message: 'Created. Submit it for approval from its panel.' })
    onClose()
  }
  const heading = req.kind === 'fu' ? 'Report follow-up' : req.kind === 'eval' ? `Evaluate ${req.fu.nomor}` : 'Re-agreement'
  return (
    <Dialog
      isOpen
      title={`${heading} · ${req.ap.nomor}`}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <><Button variant="secondary" onPress={close}>Cancel</Button><Button isDisabled={!valid} onPress={create}>Create</Button></>
      )}
    >
      {req.kind === 'fu' && (
        <>
          <TextField label="Uraian hasil penindaklanjutan" isRequired rows={3} value={a} onChange={setA} autoFocus />
          <TextField label="Bukti (nama berkas, unggah disimulasikan)" value={b} onChange={setB} />
        </>
      )}
      {req.kind === 'eval' && (
        <>
          <MutedText>{req.fu.uraian}</MutedText>
          <Select
            label="Kesimpulan"
            size="md"
            items={[{ id: 'Memadai', label: 'Memadai' }, { id: 'Tidak Memadai', label: 'Tidak Memadai' }]}
            value={conclusion}
            onChange={(v) => setConclusion(String(v))}
          />
          <TextField label="Catatan evaluasi" isRequired rows={3} value={b} onChange={setB} />
        </>
      )}
      {req.kind === 'neg' && (
        <>
          <TextField
            label="Surat pengajuan kesepakatan ulang (nama berkas, unggah disimulasikan)"
            isRequired
            value={a}
            onChange={setA}
            autoFocus
          />
          <TextField label="Alasan" isRequired rows={2} value={b} onChange={setB} />
          <TextField label="Usulan uraian baru (kosongkan bila tetap)" rows={2} value={c} onChange={setC} />
          <TextField label={`Usulan batas waktu baru (sekarang ${req.ap.end})`} type="date" value={e} onChange={setE} />
          {errors.map((m) => <Callout key={m} tone="warn">{m}</Callout>)}
          <MutedText>
            The BRD sends it to the KTA and the MA; SOP Modul 4 adds a third approver.{' '}
            <Gap ids="8RPM-8" />
          </MutedText>
        </>
      )}
    </Dialog>
  )
}
