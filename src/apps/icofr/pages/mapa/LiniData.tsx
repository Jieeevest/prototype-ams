import { useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { DateField } from '../../../../components/ui/DateRangeField'
import { MutedText } from '../../../../components/ui/Detail'
import { FormGrid, FormSection } from '../../../../components/ui/FormSection'
import { Callout, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Meta } from '../../../../components/ui/Tag'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { nowStamp } from '../../../../lib/format'
import { currentRole, currentUser } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { LiniData, Mapa } from '../../data/types'
import { isTester, TESTER_ONLY } from '../../kke'
import { GAPS, GAP_FASE, HASIL, KLASIFIKASI, YES_NO, blankLini, kesiapan, liniDataOf, nextLiniId, retestProposals } from '../../kesiapan'
import { KesiapanBadge } from '../../KesiapanBadge'
import { names } from '../../lookups'
import { ChoiceSelect, StepDialog, reject } from './common'

const done = (ya: string, hasil: string) => (ya === 'Ya' ? `Ya, ${hasil || '-'}` : ya || '-')

function LiniDialog({ m, ctl, onClose }: { m: Mapa; ctl: string; onClose: () => void }) {
  const d = useData()
  const [form, setForm] = useState<LiniData>(() => ({ ...(liniDataOf(d, m.id, ctl) ?? blankLini(m.id, ctl)) }))
  const set = (key: keyof LiniData) => (value: string) => setForm({ ...form, [key]: value })
  const hasGap = form.gap !== 'Tidak ada'
  const save = () => {
    if (!form.key) return reject('Key control is required.')
    if (form.key === 'Ya' && !form.klasifikasi) return reject('Klasifikasi is required for a key control.')
    if (hasGap && (!form.gapFase || !form.remediasi)) return reject('A gap needs the phase it was found in and its remediation status.')
    store.update((x) => {
      const clean = hasGap ? form : { ...form, gapFase: '', kodeGap: '', remediasi: '', tooRemediasi: '', tooRemediasiHasil: '' }
      let rec = liniDataOf(x, m.id, ctl)
      if (rec) Object.assign(rec, clean)
      else {
        rec = { ...clean, id: nextLiniId(x) }
        x.liniData.push(rec)
      }
      rec.inputBy = currentUser(x).id
      rec.inputAt = nowStamp()
      rec.verifiedBy = ''
      rec.verifiedAt = ''
      const mapa = x.mapa.find((r) => r.id === m.id)
      if (mapa) pushHistory(x, mapa, `Data Lini 1 & 2 ${ctl}`, `${rec.klasifikasi || '-'} · key ${rec.key}`)
    })
    toast({ tone: 'ok', message: `Data Lini 1 & 2 ${ctl} saved. The KTA verifies it next.` })
  }
  return (
    <StepDialog title={`Data Lini 1 & 2 · ${ctl}`} wide onClose={onClose} action="Simpan" onAction={save}>
      <div className="@container/section flex flex-col min-w-0">
        <FormSection title="Klasifikasi kontrol" description="Status key dan klasifikasi kontrol pada siklus ini.">
          <FormGrid>
            <ChoiceSelect label="Key control" value={form.key} onChange={set('key')} options={YES_NO} isRequired />
            <ChoiceSelect label="Klasifikasi" value={form.klasifikasi} onChange={set('klasifikasi')} options={KLASIFIKASI} description="Wajib untuk key control." />
            <ChoiceSelect label="Siklus baru" value={form.siklusBaru} onChange={set('siklusBaru')} options={YES_NO} />
          </FormGrid>
        </FormSection>
        <FormSection title="Lini 1 · CSA" description="Control self assessment oleh pemilik kontrol.">
          <FormGrid>
            <ChoiceSelect label="CSA dilakukan" value={form.csa} onChange={set('csa')} options={YES_NO} />
            <ChoiceSelect label="Hasil CSA" value={form.csaHasil} onChange={set('csaHasil')} options={HASIL} />
          </FormGrid>
        </FormSection>
        <FormSection title="Lini 1 · TOO" description="Test of operating effectiveness.">
          <FormGrid>
            <ChoiceSelect label="TOO dilakukan" value={form.too} onChange={set('too')} options={YES_NO} />
            <ChoiceSelect label="Hasil TOO" value={form.tooHasil} onChange={set('tooHasil')} options={HASIL} />
            <DateField label="Tanggal TOO" size="md" value={form.tooTanggal} onChange={set('tooTanggal')} />
          </FormGrid>
        </FormSection>
        <FormSection title="Lini 2 · TOD" description="Test of design oleh Lini 2.">
          <FormGrid>
            <ChoiceSelect label="TOD dilakukan" value={form.tod} onChange={set('tod')} options={YES_NO} />
            <ChoiceSelect label="Hasil TOD" value={form.todHasil} onChange={set('todHasil')} options={HASIL} />
          </FormGrid>
        </FormSection>
        <FormSection title="Gap dan remediasi" description="Isi fase dan status remediasi bila ada gap.">
          <FormGrid>
            <ChoiceSelect label="Gap" value={form.gap} onChange={set('gap')} options={GAPS} />
            <ChoiceSelect label="Fase ditemukan" value={form.gapFase} onChange={set('gapFase')} options={GAP_FASE} />
            <TextField label="Kode gap" size="md" value={form.kodeGap} onChange={set('kodeGap')} />
            <ChoiceSelect label="Status remediasi" value={form.remediasi} onChange={set('remediasi')} options={d.lov.lini2Status} />
            <ChoiceSelect label="TOO remediasi dilakukan" value={form.tooRemediasi} onChange={set('tooRemediasi')} options={YES_NO} />
            <ChoiceSelect label="Hasil TOO remediasi" value={form.tooRemediasiHasil} onChange={set('tooRemediasiHasil')} options={HASIL} />
            <DateField label="Tanggal efektif kontrol/remediasi" size="md" value={form.tanggalEfektif} onChange={set('tanggalEfektif')} />
          </FormGrid>
        </FormSection>
        <FormSection title="Dokumen sumber" description="Dasar data yang dicatat.">
          <TextField label="Dokumen sumber" size="md" value={form.dokumen} onChange={set('dokumen')} description="Nama dokumen Lini 1 atau Lini 2 yang menjadi dasar data ini." />
        </FormSection>
      </div>
    </StepDialog>
  )
}

export function RetestProposals({ mapaId }: { mapaId: string }) {
  const d = useData()
  const proposals = retestProposals(d, mapaId)
  if (!proposals.length) return null
  const accept = (l: LiniData) => {
    if (currentRole(d) !== 'KTA') return reject('Only the KTA accepts a remediation retest. Switch role in the top bar.')
    store.update((x) => {
      const rec = liniDataOf(x, l.mapa, l.ctl)
      const mapa = x.mapa.find((r) => r.id === l.mapa)
      if (!rec) return
      rec.klasifikasi = 'Remediasi'
      rec.verifiedBy = currentUser(x).id
      rec.verifiedAt = nowStamp()
      if (mapa) pushHistory(x, mapa, `Retest remediasi ${l.ctl}`, 'Usulan retest remediasi diterima KTA; klasifikasi Remediasi.')
    })
    toast({ tone: 'ok', message: `${l.ctl} is now classified Remediasi. Its readiness follows the remediation TOO.` })
  }
  return (
    <Section title="Usulan retest remediasi">
      <MutedText>
        Temuan terbawa dari Interim yang remediasinya sudah Completed. KTA menerima usulan untuk menetapkan klasifikasi Remediasi pada kontrol.
      </MutedText>
      <DataTable
        label="Usulan retest remediasi"
        rows={proposals}
        rowKey={(l) => l.id}
        columns={[
          { id: 'ctl', header: 'Kontrol', isRowHeader: true, nowrap: true, cell: (l) => l.ctl },
          { id: 'gap', header: 'Gap', cell: (l) => `${l.gap}${l.kodeGap ? ` (${l.kodeGap})` : ''}` },
          { id: 'rem', header: 'Remediasi', cell: (l) => l.remediasi },
          { id: 'too', header: 'TOO remediasi', cell: (l) => done(l.tooRemediasi, l.tooRemediasiHasil) },
          { id: 'eff', header: 'Tanggal efektif', nowrap: true, cell: (l) => l.tanggalEfektif || '-' },
          {
            id: 'act',
            header: 'Aksi',
            nowrap: true,
            cell: (l) => (
              <Button size="sm" variant="secondary" onPress={() => accept(l)}>
                Terima retest
              </Button>
            ),
          },
        ]}
      />
    </Section>
  )
}

export function MapaLiniSection({ m }: { m: Mapa }) {
  const d = useData()
  const n = names(d)
  const role = currentRole(d)
  const [editing, setEditing] = useState<string | null>(null)
  const verify = (ctl: string) => {
    if (role !== 'KTA') return reject('Only the KTA verifies Lini 1 & 2 data. Switch role in the top bar.')
    store.update((x) => {
      const rec = liniDataOf(x, m.id, ctl)
      const mapa = x.mapa.find((r) => r.id === m.id)
      if (!rec) return
      rec.verifiedBy = currentUser(x).id
      rec.verifiedAt = nowStamp()
      if (mapa) pushHistory(x, mapa, `Verifikasi Data Lini 1 & 2 ${ctl}`, '')
    })
    toast({ tone: 'ok', message: `Data Lini 1 & 2 ${ctl} verified.` })
  }
  const edit = (ctl: string) => (isTester(d) ? setEditing(ctl) : reject(TESTER_ONLY))
  return (
    <>
      <Section title="Data Lini 1 & 2 per kontrol">
        <MutedText>
          Lini 1 dan Lini 2 bekerja di luar sistem. ATA mencatat datanya per kontrol, KTA memverifikasi. Kesiapan uji dinilai dari data ini.
        </MutedText>
        {!!m.carriedFindings?.length && (
          <Callout tone="warn">
            Temuan terbuka terbawa dari project Interim: {m.carriedFindings.join(', ')}.
          </Callout>
        )}
        <DataTable
          label="Data Lini 1 dan Lini 2"
          rows={m.controls}
          rowKey={(c) => c.ctl}
          empty="No control yet in this MAPA."
          columns={[
            { id: 'ctl', header: 'Kontrol', isRowHeader: true, nowrap: true, cell: (c) => c.ctl },
            { id: 'kls', header: 'Klasifikasi', cell: (c) => liniDataOf(d, m.id, c.ctl)?.klasifikasi || '-' },
            { id: 'key', header: 'Key', cell: (c) => liniDataOf(d, m.id, c.ctl)?.key || '-' },
            { id: 'csa', header: 'CSA', cell: (c) => done(liniDataOf(d, m.id, c.ctl)?.csa ?? '', liniDataOf(d, m.id, c.ctl)?.csaHasil ?? '') },
            { id: 'too', header: 'TOO', cell: (c) => done(liniDataOf(d, m.id, c.ctl)?.too ?? '', liniDataOf(d, m.id, c.ctl)?.tooHasil ?? '') },
            { id: 'tod', header: 'TOD Lini 2', cell: (c) => done(liniDataOf(d, m.id, c.ctl)?.tod ?? '', liniDataOf(d, m.id, c.ctl)?.todHasil ?? '') },
            { id: 'gap', header: 'Gap', cell: (c) => liniDataOf(d, m.id, c.ctl)?.gap || '-' },
            { id: 'rem', header: 'Remediasi', cell: (c) => liniDataOf(d, m.id, c.ctl)?.remediasi || '-' },
            { id: 'eff', header: 'Tgl efektif', nowrap: true, cell: (c) => liniDataOf(d, m.id, c.ctl)?.tanggalEfektif || '-' },
            { id: 'ready', header: 'Kesiapan uji', nowrap: true, cell: (c) => <KesiapanBadge info={kesiapan(d, m.id, c.ctl)} ctl={c.ctl} /> },
            {
              id: 'ver',
              header: 'Verifikasi',
              cell: (c) => {
                const l = liniDataOf(d, m.id, c.ctl)
                if (!l) return <StatusPill label="Belum diinput" tone="grey" size="sm" />
                return l.verifiedBy ? (
                  <span title={l.verifiedAt}>
                    <Meta icon="check" tone="ok">Verified {n.user(l.verifiedBy)}</Meta>
                  </span>
                ) : (
                  <StatusPill label="Menunggu KTA" tone="amber" size="sm" />
                )
              },
            },
            {
              id: 'act',
              header: 'Aksi',
              nowrap: true,
              cell: (c) => {
                const l = liniDataOf(d, m.id, c.ctl)
                return (
                  <span className="inline-flex gap-1.5">
                    <Button size="sm" variant="secondary" onPress={() => edit(c.ctl)}>
                      {l ? 'Ubah' : 'Input'}
                    </Button>
                    {l && !l.verifiedBy && (
                      <Button size="sm" variant="secondary" onPress={() => verify(c.ctl)}>
                        Verifikasi
                      </Button>
                    )}
                  </span>
                )
              },
            },
          ]}
        />
      </Section>
      <RetestProposals mapaId={m.id} />
      {editing && <LiniDialog m={m} ctl={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
