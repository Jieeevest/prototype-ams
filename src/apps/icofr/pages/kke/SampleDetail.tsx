import { useState } from 'react'
import { useParams } from 'react-router'
import { useData } from '../../data'
import type { Kke, SampleEvidence } from '../../data/types'
import { Attachments } from '../../fieldwork'
import { controlOf } from '../../kke'
import { PROTOTYPE_DATE } from '../../lookups'
import { LinkButton } from '../../../../components/ui/Button'
import { DetailPage, DocLink, NotFound } from '../../../../components/ui/Detail'
import { EditSelect, EditText, SaveDraftButton } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Meta } from '../../../../components/ui/Tag'
import { collection, currentUser } from '../../../../lib/store'
import { canSubmit, pushHistory, type WfRecord } from '../../../../lib/workflow'
import { attributesOf, evidenceMissing, hasException, sampleHref, updateKke } from './calc'

const SCOPE_LABEL: Record<string, string> = { tod: 'ToD', int: 'Interim', ye: 'Year-End' }

export function SampleDetail() {
  const { id, scope = '', ref = '' } = useParams()
  const d = useData()
  const kke = collection<Kke & WfRecord>(d, 'kke').find((x) => x.id === id)
  const sample = kke?.samples?.find((s) => s.scope === scope && s.ref === ref)
  const [notes, setNotes] = useState<Record<string, string>>({})
  if (!kke || !sample) return <NotFound what="Sampel" back={kke ? `/icofr/kke/${kke.id}` : '/icofr/kkpa'} />
  const edit = canSubmit(d, 'kke', kke)
  const attrs = attributesOf(kke, controlOf(d, kke.ctl))
  const siblings = (kke.samples ?? []).filter((s) => s.scope === scope)
  const at = siblings.indexOf(sample)
  const prev = siblings[at - 1]
  const next = siblings[at + 1]
  const tested = attrs.length > 0 && attrs.every((a) => !!sample.marks[a.id])
  const incomplete = attrs.filter((a) => evidenceMissing(sample, a.id))
  const noteOf = (attr: string) => notes[attr] ?? sample.bukti?.[attr]?.alasan ?? ''
  const dirty = Object.keys(notes).some((attr) => notes[attr] !== (sample.bukti?.[attr]?.alasan ?? ''))
  const write = (attr: string, change: (ev: SampleEvidence) => void) =>
    updateKke(kke.id, (k) => {
      const s = k.samples?.find((x) => x.scope === scope && x.ref === ref)
      if (!s) return
      const ev = { ...s.bukti?.[attr] }
      change(ev)
      s.bukti = { ...s.bukti, [attr]: ev }
    })
  const save = () => {
    updateKke(kke.id, (k, data) => {
      const s = k.samples?.find((x) => x.scope === scope && x.ref === ref)
      if (!s) return
      for (const [attr, alasan] of Object.entries(notes)) s.bukti = { ...s.bukti, [attr]: { ...s.bukti?.[attr], alasan } }
      pushHistory(data, k, 'Simpan alasan atribut', `Sampel ${ref}`)
    })
    setNotes({})
  }
  const setMark = (attr: string, mark: string) =>
    updateKke(kke.id, (k) => {
      const s = k.samples?.find((x) => x.scope === scope && x.ref === ref)
      if (s) s.marks = { ...s.marks, [attr]: mark }
    })
  return (
    <DetailPage
      kicker={`${kke.id} ${kke.kind}, ${kke.ctl}`}
      title={`Sampel ${sample.ref}`}
      meta={
        <>
          {tested ? (
            hasException(sample) ? <StatusPill label="Ada pengecualian" tone="red" solid /> : <StatusPill label="Sesuai" tone="green" solid />
          ) : (
            <StatusPill label="Belum diuji" solid />
          )}
          <Meta icon="file">{SCOPE_LABEL[scope] ?? scope}</Meta>
          {sample.tanggal && <Meta icon="calendar">{sample.tanggal}</Meta>}
          {sample.lokasi && <Meta icon="flag">{sample.lokasi}</Meta>}
        </>
      }
      actions={
        <>
          <LinkButton href={`/icofr/kke/${kke.id}`} icon={<Icon name="left" size={18} />}>
            Back to KKE
          </LinkButton>
          {edit && <SaveDraftButton dirty={dirty} onSave={save} />}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Section title="Informasi sampel">
          <FieldGrid
            fields={[
              { label: 'Data sampel', value: sample.ref },
              { label: 'Tanggal', value: sample.tanggal || '-' },
              { label: 'Lokasi', value: sample.lokasi || '-' },
              { label: 'Aplikasi', value: sample.app || '-' },
              { label: 'Uraian', full: true, value: sample.uraian || '-' },
            ]}
          />
        </Section>
        <Section title="Pengujian atribut">
          <div className="flex flex-col gap-3">
            {incomplete.length > 0 && (
              <Callout tone="warn">
                Atribut <b>Tidak sesuai</b> wajib punya alasan dan minimal 1 bukti: {incomplete.map((a) => `A${attrs.indexOf(a) + 1}`).join(', ')}.
              </Callout>
            )}
            {!attrs.length && <Callout>Kontrol ini belum punya atribut. Tambahkan lewat Add Atribut Kontrol di KKE.</Callout>}
            {attrs.map((a, n) => {
              const mark = sample.marks[a.id] ?? ''
              return (
                <article key={a.id} className="flex flex-col gap-3 p-4 bg-white border border-line rounded-lg font-sans">
                  <header className="flex items-start justify-between gap-3">
                    <span className="text-14 leading-[20px] text-ink">
                      <b className="font-semibold">A{n + 1}</b> {a.desc}
                    </span>
                    {evidenceMissing(sample, a.id) && <StatusPill label="Belum lengkap" tone="amber" size="sm" />}
                  </header>
                  <FieldGrid
                    fields={[
                      {
                        label: 'Hasil',
                        value: (
                          <EditSelect
                            edit={edit}
                            label={`Hasil A${n + 1}`}
                            value={mark}
                            options={[['Ya', 'Sesuai'], ['Tidak', 'Tidak sesuai']]}
                            onChange={(v) => setMark(a.id, v)}
                            view={mark ? <StatusPill label={mark === 'Ya' ? 'Sesuai' : 'Tidak sesuai'} tone={mark === 'Ya' ? 'green' : 'red'} size="sm" /> : '-'}
                          />
                        ),
                      },
                      {
                        label: 'Dokumen pendukung (RCM)',
                        value: 'docs' in a && a.docs?.length ? a.docs.join(', ') : '-',
                      },
                      {
                        label: 'Alasan',
                        full: true,
                        value: <EditText edit={edit} label={`Alasan A${n + 1}`} rows={3} value={noteOf(a.id)} onChange={(v) => setNotes((x) => ({ ...x, [a.id]: v }))} />,
                      },
                    ]}
                  />
                  <Attachments
                    label="Upload bukti"
                    list={sample.bukti?.[a.id]?.docs}
                    edit={edit}
                    onAdd={(file) => write(a.id, (ev) => void (ev.docs = [...(ev.docs ?? []), { ...file, at: PROTOTYPE_DATE, by: currentUser(d).name }]))}
                    onRemove={(index) => write(a.id, (ev) => void (ev.docs = (ev.docs ?? []).filter((_, i) => i !== index)))}
                  />
                </article>
              )
            })}
          </div>
        </Section>
        <nav aria-label="Sampel lain" className="flex items-center justify-between gap-3 font-sans text-14 leading-[20px]">
          <span>{prev && <DocLink href={sampleHref(kke, prev)}>Sebelumnya: {prev.ref}</DocLink>}</span>
          <span className="text-gray-700 tabular-nums">
            {at + 1} / {siblings.length}
          </span>
          <span>{next && <DocLink href={sampleHref(kke, next)}>Berikutnya: {next.ref}</DocLink>}</span>
        </nav>
      </div>
    </DetailPage>
  )
}
