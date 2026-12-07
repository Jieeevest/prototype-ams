import { useState } from 'react'
import { ToggleButton } from 'react-aria-components'
import { Button } from '../../../../components/ui/Button'
import { Dialog } from '../../../../components/ui/Dialog'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Prose } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { formatDate } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { store, useData } from '../../data'
import type { Ap, KkptPenyebab, Ndpr, Kkpt } from '../../data/types'
import { PROTOTYPE_DATE, controlLineage, names } from '../../lookups'
import { TEMA_TREE, temaLabel } from '../../tema'
import { assess, asDampak, levelLabel, testLabel } from './scoring'

const REK_TYPES = ['Perbaikan Prosedur', 'Perbaikan Rancangan Pengendalian', 'Perbaikan Sistem', 'Peningkatan Kompetensi']

export const chipClass = ({ isSelected }: { isSelected: boolean }) =>
  cx(
    'inline-flex items-center gap-1 h-7 py-0 px-2.5 border-0 rounded-full font-sans text-12 font-medium cursor-pointer outline-none',
    isSelected ? 'bg-brand-600 shadow-none text-white' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line-strong)] text-ink',
  )

export function AddRootCauseDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (cause: KkptPenyebab) => void }) {
  const [l1, setL1] = useState('')
  const [l2, setL2] = useState('')
  const [l3, setL3] = useState('')
  const [desc, setDesc] = useState('')
  const level1 = TEMA_TREE.find((n) => n.label === l1)
  const level2 = level1?.l2.find((n) => n.kode === l2)
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Add root cause"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!l1 || !l2 || !l3}
            onPress={() => {
              onAdd({ l1, l2, l3, desc })
              close()
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <Select
        label="Level Penyebab (Level 1)"
        isRequired
        size="md"
        items={TEMA_TREE.map((n) => ({ id: n.label, label: `${n.kode} ${n.label}` }))}
        value={l1 || null}
        onChange={(v) => {
          setL1(String(v ?? ''))
          setL2('')
          setL3('')
        }}
      />
      <Select
        label="Level Penyebab (Level 2)"
        isRequired
        size="md"
        isDisabled={!level1}
        placeholder={level1 ? 'Select' : 'Pick Level 1 first'}
        items={(level1?.l2 ?? []).map((n) => ({ id: n.kode, label: `${n.kode} ${n.label}` }))}
        value={l2 || null}
        onChange={(v) => {
          setL2(String(v ?? ''))
          setL3('')
        }}
      />
      <Select
        label="Level Penyebab (Level 3)"
        isRequired
        size="md"
        isDisabled={!level2}
        placeholder={level2 ? 'Select' : 'Pick Level 2 first'}
        items={(level2?.l3 ?? []).map((n) => ({ id: n.kode, label: `${n.kode} ${n.label}` }))}
        value={l3 || null}
        onChange={(v) => setL3(String(v ?? ''))}
      />
      <TextField label="Deskripsi Penyebab" rows={3} value={desc} onChange={setDesc} />
    </Dialog>
  )
}

export function RemoveRootCauseDialog({ kkpt, onClose }: { kkpt: Kkpt; onClose: () => void }) {
  const [picked, setPicked] = useState<number[]>([])
  const [reason, setReason] = useState('')
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Remove root causes"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isDisabled={!picked.length || !reason.trim()}
            onPress={() => {
              store.update((draft) => {
                const rec = draft.kkpt.find((k) => k.id === kkpt.id)
                if (!rec) return
                rec.penyebab = (rec.penyebab ?? []).filter((_, i) => !picked.includes(i))
                const role = draft.session?.role ?? 'ATA'
                rec.history = [
                  {
                    at: new Date().toISOString().slice(0, 16).replace('T', ' '),
                    role,
                    user: draft.users.find((u) => u.role === role)?.name ?? '',
                    action: 'Remove Akar Penyebab',
                    note: reason,
                  },
                  ...(rec.history ?? []),
                ]
              })
              close()
            }}
          >
            Remove
          </Button>
        </>
      )}
    >
      <span className="flex flex-wrap gap-1">
        {(kkpt.penyebab ?? []).map((cause, i) => (
          <ToggleButton
            key={i}
            isSelected={picked.includes(i)}
            onChange={(on) => setPicked(on ? [...picked, i] : picked.filter((x) => x !== i))}
            className={chipClass}
          >
            {picked.includes(i) && <Icon name="check" size={14} />}
            {i + 1}. {cause.l1} / {temaLabel(cause.l3 || cause.l2)}
          </ToggleButton>
        ))}
      </span>
      <TextField label="Justifikasi Penghapusan" isRequired rows={3} value={reason} onChange={setReason} />
    </Dialog>
  )
}

export function RecommendationDialog({ kkpt, onClose }: { kkpt: Kkpt; onClose: () => void }) {
  const [judul, setJudul] = useState('')
  const [uraian, setUraian] = useState('')
  const [tipe, setTipe] = useState('')
  const [owner, setOwner] = useState('')
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title="Create recommendation"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!judul.trim() || !owner}
            onPress={() => {
              let created = ''
              store.update((draft) => {
                const prefix = `REK-${kkpt.id.replace('KKPT-', '')}-`
                let seq = 1
                while (draft.rekomendasi.some((r) => r.id === prefix + seq)) seq++
                created = prefix + seq
                draft.rekomendasi.push({
                  id: created,
                  kkpt: kkpt.id,
                  judul,
                  uraian,
                  tipe,
                  tanggapan: '',
                  picOwner: owner.trim(),
                  remediasi: 'Tidak Dilakukan Remediasi',
                } as (typeof draft.rekomendasi)[number])
              })
              toast({ tone: 'ok', message: `Recommendation ${created} created.` })
              close()
            }}
          >
            Create
          </Button>
        </>
      )}
    >
      <TextField label="Judul Rekomendasi" isRequired size="md" value={judul} onChange={setJudul} />
      <TextField label="Uraian Rekomendasi" rows={3} value={uraian} onChange={setUraian} />
      <Select
        label="Tipe Rekomendasi"
        size="md"
        items={REK_TYPES.map((t) => ({ id: t, label: t }))}
        value={tipe || null}
        onChange={(v) => setTipe(String(v ?? ''))}
        description="Illustrative values; the BRD does not list them."
      />
      <TextField
        label="Narahubung auditee (PIC Client Owner)"
        isRequired
        size="md"
        value={owner}
        onChange={setOwner}
        description="Action plans take this person as PIC Action Plan Owner unless changed."
      />
    </Dialog>
  )
}

export function StakeholderDialog({ kkpt, rekId, onClose }: { kkpt: Kkpt; rekId: string; onClose: () => void }) {
  const d = useData()
  const rek = d.rekomendasi.find((r) => r.id === rekId)
  const [maker, setMaker] = useState(rek?.makerAuditor ?? '')
  const [checker, setChecker] = useState(rek?.checkerAuditor ?? '')
  const [signer, setSigner] = useState(rek?.signerAuditor ?? '')
  const usersOf = (roles: string[]) =>
    d.users.filter((u) => roles.includes(u.role)).map((u) => ({ id: u.id, label: `${u.name} · ${u.jabatan}` }))
  if (!rek) return null
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={`Auditor stakeholders: ${rek.id}`}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button
            isDisabled={!maker || !checker || !signer}
            onPress={() => {
              store.update((draft) => {
                const target = draft.rekomendasi.find((r) => r.id === rek.id)
                Object.assign(target ?? {}, { makerAuditor: maker, checkerAuditor: checker, signerAuditor: signer })
                const rec = draft.kkpt.find((k) => k.id === kkpt.id)
                if (!rec) return
                rec.history = [
                  {
                    at: PROTOTYPE_DATE,
                    role: currentRole(draft),
                    user: currentUser(draft).name,
                    action: 'Tetapkan Maker, Checker, Signer Auditor',
                    note: rek.id,
                  },
                  ...(rec.history ?? []),
                ]
              })
              toast({ tone: 'ok', message: 'Auditor stakeholders saved.' })
              close()
            }}
          >
            Save
          </Button>
        </>
      )}
    >
      <Select
        label="Maker Auditor"
        isRequired
        size="md"
        items={usersOf(['ATA', 'ATA2'])}
        value={maker || null}
        onChange={(v) => setMaker(String(v ?? ''))}
      />
      <Select
        label="Checker Auditor"
        isRequired
        size="md"
        items={usersOf(['KTA'])}
        value={checker || null}
        onChange={(v) => setChecker(String(v ?? ''))}
      />
      <Select
        label="Signer Auditor"
        isRequired
        size="md"
        items={usersOf(['MA', 'KTA'])}
        value={signer || null}
        onChange={(v) => setSigner(String(v ?? ''))}
      />
    </Dialog>
  )
}

export function GenerateNdprDialog({ aps, kkpt, onClose }: { aps: Ap[]; kkpt: string; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([])
  const [step, setStep] = useState(1)
  const [catatan, setCatatan] = useState('Mohon segera menyampaikan tindak lanjut sebelum tenggat.')
  return (
    <Dialog
      isOpen
      wide={step === 1}
      onOpenChange={(open) => !open && onClose()}
      title={step === 1 ? 'Generate NDPR (1/2): action plans' : 'Generate NDPR (2/2): reminder'}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={step === 1 ? close : () => setStep(1)}>
            {step === 1 ? 'Cancel' : 'Back'}
          </Button>
          {step === 1 ? (
            <Button isDisabled={!picked.length} onPress={() => setStep(2)}>
              Next
            </Button>
          ) : (
            <Button
              isDisabled={!catatan.trim()}
              onPress={() => {
                let created: Ndpr | undefined
                store.update((draft) => {
                  const seq = draft.ndpr.length + 1
                  created = {
                    id: `NDPR-${String(seq).padStart(2, '0')}`,
                    kkpt,
                    tanggal: PROTOTYPE_DATE,
                    catatan: catatan.trim(),
                    replied: 'Tidak',
                    dio: `B.${330 + seq}-HOA/ICF/09/2027`,
                    aps: picked,
                  } as Ndpr
                  draft.ndpr.push(created)
                })
                if (created) toast({ tone: 'ok', title: `${created.id} sent to DiO`, message: created.dio })
                close()
              }}
            >
              Generate and send to DiO
            </Button>
          )}
        </>
      )}
    >
      {step === 1 ? (
        aps.length ? (
          <span className="flex flex-col gap-1">
            {aps.map((ap) => (
              <ToggleButton
                key={ap.id}
                isSelected={picked.includes(ap.id)}
                onChange={(on) => setPicked(on ? [...picked, ap.id] : picked.filter((x) => x !== ap.id))}
                className={({ isSelected }) =>
                  cx(
                    'flex items-start gap-3 p-3 border-0 rounded-lg text-start font-sans text-14 cursor-pointer outline-none',
                    isSelected
                      ? 'bg-brand-100 shadow-[inset_0_0_0_1px_var(--color-brand-600)] text-brand-800'
                      : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)] text-ink',
                  )
                }
              >
                <Icon name={picked.includes(ap.id) ? 'okc' : 'more'} size={18} />
                <span>
                  <b>{ap.id}</b> · {ap.name}
                  <span className="block mt-0.5 text-12 font-normal text-gray-700">{ap.desc}</span>
                </span>
              </ToggleButton>
            ))}
          </span>
        ) : (
          <Callout>Every action plan of this Matriks Defisiensi is already remediated.</Callout>
        )
      ) : (
        <>
          <p className="m-0">Action plans: {picked.join(', ')}</p>
          <TextField label="Catatan Reminder untuk Client" isRequired rows={5} value={catatan} onChange={setCatatan} />
        </>
      )}
    </Dialog>
  )
}

export function KkptDocumentDialog({ kkpt, onClose }: { kkpt: Kkpt; onClose: () => void }) {
  const d = useData()
  const nm = names(d)
  const kkpa = d.kkpa.find((k) => k.id === kkpt.kkpa)
  const mapa = d.mapa.find((m) => m.id === kkpt.mapa)
  const control = d.controls.find((c) => c.id === kkpt.ctl)
  const lineage = controlLineage(d, kkpt.ctl)
  const kke = d.kke.find((k) => k.id === kkpt.kke)
  const reks = d.rekomendasi.filter((r) => r.kkpt === kkpt.id)
  const plans = d.ap.filter((a) => reks.some((r) => r.id === a.rek))
  const dcp = kkpa?.tipePengujian === 'DCP'
  const result = assess(kkpt, asDampak(kkpt.dampak), kkpt.kemungkinan ?? {}, dcp)
  const client = [...new Set(reks.map((r) => nm.user(r.picOwner)))].join(', ') || kkpt.lokasi
  const sections: Array<[string, string, string]> = [
    ['a', 'Nama Project', mapa?.name ?? '-'],
    ['b', 'Periode Audit', kkpa?.periode ?? '-'],
    ['c', 'Kode Kontrol', kkpt.ctl],
    ['d', 'Deskripsi Kontrol', control?.name ?? '-'],
    [
      'e',
      'Informasi Umum',
      [
        `Sub-Cycle: ${lineage.sc?.name ?? '-'}`,
        `Business Process: ${lineage.bp?.name ?? '-'}`,
        `Kontrol: ${kkpt.ctl}`,
        `Nama Auditor: ${kkpa ? nm.user(kkpa.ata) : '-'}${kkpa?.kta ? `, Ketua Tim Audit ${nm.user(String(kkpa.kta))}` : ''}`,
        `Nama Klien: ${client}`,
        `Hasil Pengujian: ${kke ? `${kke.kind} ${kke.hasil ?? 'Tidak Efektif'}` : testLabel(kkpt.tipeDefisiensi)}`,
        `Tipe Temuan ${kkpt.tipeTemuan}; Kategori ${dcp ? 'tidak berlaku (DCP)' : result.kategori}; Temuan Berulang ${kkpt.berulang}; Tipe Defisiensi ${kkpt.tipeDefisiensi}; Lokasi ${kkpt.lokasi}.`,
      ].join('\n'),
    ],
    ['f', 'Kondisi', kkpt.kondisi ?? '-'],
    ['g', 'Kriteria', kkpt.kriteria ?? '-'],
    [
      'h',
      'Penyebab',
      (kkpt.penyebab ?? [])
        .map((p, i) => `${i + 1}. ${p.l1} / ${temaLabel(p.l2)} / ${temaLabel(p.l3)}: ${p.desc ?? ''}`)
        .join('\n') || '-',
    ],
    [
      'i',
      'Dampak',
      `Jenis: ${(kkpt.dampak?.jenis ?? []).join(', ') || '-'}. Kesimpulan dampak: ${levelLabel(result.impact) || '-'}. Kemungkinan kejadian: ${levelLabel(result.lk.score) || 'tidak ada'}.`,
    ],
    [
      'j',
      'Rekomendasi',
      reks
        .map((r, i) => {
          const lines = plans
            .filter((a) => a.rek === r.id)
            .map(
              (a) =>
                `   Action Plan ${a.id}: ${a.name}; Unit Kerja ${nm.user(a.picOwner ?? r.picOwner)}; Output yang Diharapkan: ${a.output || '-'}`,
            )
          return [`${i + 1}. ${r.judul}: ${r.uraian}`, ...lines].join('\n')
        })
        .join('\n') || '-',
    ],
    ['k', 'Tanggapan Manajemen', reks.map((r) => `• ${r.tanggapan || '-'}`).join('\n') || '-'],
    ['l', 'Target Penyelesaian', plans.map((a) => `• ${a.name}: ${formatDate(a.deadline)}`).join('\n') || '-'],
  ]
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title="Matriks Defisiensi document (preview)"
      footer={(close) => (
        <>
          <Button variant="secondary" icon={<Icon name="print" size={18} />} onPress={() => window.print()}>
            Print
          </Button>
          <Button onPress={close}>Close</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        <h2 className="m-0 text-center text-16 tracking-[.04em]">KERTAS KERJA PENGEMBANGAN TEMUAN</h2>
        <p className="m-0 text-center text-gray-700">
          {kkpt.nomor} · {kkpt.name}
        </p>
        {sections.map(([key, title, body]) => (
          <section key={key}>
            <h3 className="mt-0 mx-0 mb-1 text-14 font-semibold">
              {key}. {title}
            </h3>
            <Prose>{body}</Prose>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
