import { useState } from 'react'
import { useParams } from 'react-router'
import { Gap, ProposalNote } from '../../../components/review/Annotations'
import { ListView } from '../../../components/list/ListView'
import { Button } from '../../../components/ui/Button'
import { DetailPage, DocLink, MutedText, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { FormField, FormGrid, FormSection, LockedValue } from '../../../components/ui/FormSection'
import { Icon } from '../../../components/ui/Icon'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Prose, Section } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { SteppedPage } from '../../../components/ui/Steps'
import { Meta } from '../../../components/ui/Tag'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate } from '../../../lib/format'
import { collection, currentRole } from '../../../lib/store'
import { canSubmit, listWorkflow, pushHistory, type WfRecord } from '../../../lib/workflow'
import { store, useData, type Data } from '../data'
import type { Letter } from '../data/types'
import { LETTER_KINDS, addLetter, letterText, lettersOf } from '../letters'
import { PROTOTYPE_DATE, ktaNames, names } from '../lookups'
import { mapaOfProject, useProjectFilter } from '../project'
import { DocumentStep } from '../../../components/ui/Doc'

const MAKERS = ['KTA', 'HOA']

const kindTitle = (jenis: string) => LETTER_KINDS[jenis]?.title ?? jenis

function LetterSheet({ heading, nomor, children }: { heading: string; nomor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-6 px-8 rounded-lg bg-white border border-line shadow-card font-sans">
      <h3 className="m-0 text-center text-16 leading-[24px] tracking-[.04em] text-ink">{heading}</h3>
      <p className="m-0 text-center text-14 text-gray-700">{nomor || 'Number given by DiO once sent'}</p>
      {children}
    </div>
  )
}

function sendToDio(d: Data, l: Letter) {
  const mapa = d.mapa.find((m) => m.id === l.mapa)
  if (l.jenis !== 'DPD' && !mapa?.briefing)
    return toast({
      tone: 'err',
      title: 'Not sent',
      message: 'Record the Pembahasan Perencanaan Audit (team briefing on the approved MAPA) in the MAPA Meeting step first.',
    })
  const month = PROTOTYPE_DATE.slice(5, 7)
  const nomor = `B.${200 + d.letters.indexOf(l) * 3}-HOA/ICF/${month}/${PROTOTYPE_DATE.slice(0, 4)}`
  store.update((x) => {
    const rec = x.letters.find((r) => r.id === l.id)
    if (!rec) return
    rec.nomor = nomor
    rec.sentAt = PROTOTYPE_DATE
    pushHistory(x, rec, 'Kirim ke DiO', nomor)
  })
  toast({ tone: 'ok', message: `Sent to DiO: ${nomor}` })
}

export function LetterDetail() {
  const { id } = useParams()
  const d = useData()
  const l = collection<Letter & WfRecord>(d, 'letters').find((x) => x.id === id)
  const dr = useDraft(l)
  if (!l) return <NotFound what="Letter" back="/icofr/letters" />
  const mapa = d.mapa.find((m) => m.id === l.mapa)
  const edit = canSubmit(d, 'letter', l)
  const kind = LETTER_KINDS[l.jenis] ?? { title: l.jenis, heading: l.jenis.toUpperCase() }
  const save = () => {
    if (!dr.get('perihal').trim() || !dr.get('isi').trim()) return toast({ tone: 'err', message: 'Perihal and isi surat are required.' })
    saveDraft<Letter>('letters', l.id, dr.draft)
  }
  const canSend = l.status === 'Approved' && !l.sentAt && l.jenis !== 'DPD' && MAKERS.includes(currentRole(d))
  return (
    <DetailPage
      kicker={l.nomor || l.id}
      title={kind.title}
      statuses={[l.status]}
      meta={
        <Meta icon="file">
          {mapa?.nomor ?? l.mapa}
          {l.sentAt ? `, Sent to DiO ${formatDate(l.sentAt)}` : ''}
        </Meta>
      }
      actions={edit && <SaveDraftButton dirty={dr.dirty} onSave={save} />}
    >
      <SteppedPage
        label="Letter steps"
        lock={editLock(d, 'letter', edit, l, 'Surat')}
        approval={<WorkflowPanel coll="letters" rec={l} title={kind.title} />}
        steps={[
          {
            id: 'isi',
            label: 'Isi surat',
            sub: kind.title,
            content: (
              <Section
                title={kind.title}
                actions={
                  edit &&
                  mapa && (
                    <Button size="sm" variant="secondary" onPress={() => dr.set('isi', letterText(d, mapa, l.jenis))}>
                      Reset to MAPA default
                    </Button>
                  )
                }
              >
                <FormSection title="Identitas surat" description="Jenis dan MAPA diberikan sistem.">
                  <FormGrid>
                    <LockedValue label="Jenis surat">{kind.title}</LockedValue>
                    <LockedValue label="MAPA">{mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : l.mapa}</LockedValue>
                    <FormField label="Perihal" required>
                      {edit ? (
                        <TextField label="Perihal" labelHidden value={dr.get('perihal')} onChange={(v) => dr.set('perihal', v)} />
                      ) : (
                        <span className="text-14 leading-[20px]">{l.perihal}</span>
                      )}
                    </FormField>
                  </FormGrid>
                </FormSection>
                <FormSection title="Penerima">
                  <LockedValue label="Penerima">{l.penerima.join(', ') || '-'}</LockedValue>
                </FormSection>
                <LetterSheet heading={kind.heading} nomor={l.nomor}>
                  {edit ? <TextField label="Isi surat" labelHidden rows={12} value={dr.get('isi')} onChange={(v) => dr.set('isi', v)} /> : <Prose>{l.isi}</Prose>}
                </LetterSheet>
                <ProposalNote>Rich text is a multi-line text field in the prototype.</ProposalNote>
              </Section>
            ),
          },
          {
            id: 'dokumen',
            label: 'Dokumen',
            sub: 'Preview and download',
            content: (
              <DocumentStep
                label={`Dokumen ${kind.title}`}
                intro="Preview of the letter as it will be printed."
                missing={[!l.perihal.trim() && 'Perihal', !l.isi.trim() && 'Isi surat'].filter((x): x is string => !!x)}
                onPrint={() => window.print()}
              >
                <LetterSheet heading={kind.heading} nomor={l.nomor}>
                  <p className="m-0 text-14 leading-[20px]">
                    <b className="font-semibold">Perihal:</b> {l.perihal || '-'}
                  </p>
                  <p className="m-0 text-14 leading-[20px]">
                    <b className="font-semibold">Kepada:</b> {l.penerima.join(', ') || '-'}
                  </p>
                  <Prose>{l.isi || '-'}</Prose>
                </LetterSheet>
              </DocumentStep>
            ),
          },
          {
            id: 'dio',
            label: 'Pengiriman DiO',
            sub: l.sentAt ? `Sent ${formatDate(l.sentAt)}` : l.jenis === 'DPD' ? 'Lampiran SPPA' : 'Not sent',
            state: l.sentAt ? 'done' : undefined,
            content: (
              <Section
                title="Pengiriman ke DiO"
                actions={
                  <>
                    <Gap ids={[]} note="BRD 03: SPA and SPPA are integrated with Digital Office (DiO). The integration is simulated." />
                    {canSend && (
                      <Button size="sm" icon={<Icon name="send" size={16} />} onPress={() => sendToDio(d, l)}>
                        Send to DiO
                      </Button>
                    )}
                  </>
                }
              >
                <FormSection title="Nomor surat" description="Nomor diberikan DiO saat surat terkirim.">
                  <FormGrid>
                    <LockedValue label="Nomor DiO">{l.nomor || '-'}</LockedValue>
                    <LockedValue label="Tanggal kirim">{l.sentAt ? formatDate(l.sentAt) : '-'}</LockedValue>
                  </FormGrid>
                </FormSection>
                {l.jenis === 'DPD' ? (
                  <Callout>The data request list is an attachment of the SPPA and is not sent on its own.</Callout>
                ) : (
                  l.status !== 'Approved' && <Callout>The letter can be sent once the Manajer Audit approves it.</Callout>
                )}
                {mapa && <MutedText>Ketua Tim Audit: {ktaNames(d, mapa)}</MutedText>}
              </Section>
            ),
          },
        ]}
      />
    </DetailPage>
  )
}

function CreateLetterDialog({ onClose }: { onClose: () => void }) {
  const d = useData()
  const { project } = useProjectFilter()
  const mapa = mapaOfProject(d, project?.id)
  const have = new Set(lettersOf(d, mapa?.id).map((l) => l.jenis))
  const options = Object.entries(LETTER_KINDS).map(([id, k]) => ({ id, label: k.title, isDisabled: id !== 'DPD' && have.has(id) }))
  const [jenis, setJenis] = useState('DPD')
  const create = (close: () => void) => {
    if (!mapa) return
    let id = ''
    store.update((x) => {
      const m = x.mapa.find((r) => r.id === mapa.id)
      if (m) id = addLetter(x, m, jenis, '').id
    })
    toast({ tone: 'ok', message: `${kindTitle(jenis)} ${id} created.` })
    close()
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title="Create Letter"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button isDisabled={!mapa || mapa.status !== 'Approved'} onPress={() => create(close)}>
            Create
          </Button>
        </>
      )}
    >
      <Select label="Jenis surat" isRequired size="md" items={options} value={jenis} onChange={(k) => setJenis(String(k ?? 'DPD'))} />
      {mapa?.status !== 'Approved' && <Callout tone="warn">Letters are created once the project's MAPA is Approved.</Callout>}
    </Dialog>
  )
}

export function LetterList() {
  const d = useData()
  const nm = names(d)
  const { project, inProject } = useProjectFilter()
  const [creating, setCreating] = useState(false)
  const start = () => {
    if (!MAKERS.includes(currentRole(d))) return toast({ tone: 'err', message: 'The KTA or HOA admin drafts letters. Switch role in the top bar.' })
    setCreating(true)
  }
  return (
    <ListPage
      kicker={project?.name ?? 'Semua project'}
      title="Letters (Surat Penugasan)"
      sub="Surat Perintah Audit, Surat Pemberitahuan Pelaksanaan Audit and Daftar Permintaan Data. SPA and SPPA are drafted when the MAPA is Approved; the Manajer Audit approves each letter before it goes to DiO."
      actions={
        <Button icon={<Icon name="plus" size={20} />} onPress={start}>
          Create Letter
        </Button>
      }
    >
      <ListView
        id="letters"
        rows={d.letters.filter(inProject)}
        noun={['letter', 'letters']}
        quick="jenis"
        href={(l) => `/icofr/letters/${l.id}`}
        {...listWorkflow(d, 'letters')}
        fields={[
          { k: 'nomor', label: 'Nomor DiO', get: (l) => l.nomor || '-' },
          { k: 'jenis', label: 'Jenis', type: 'enum', get: (l) => kindTitle(l.jenis) },
          { k: 'perihal', label: 'Perihal', get: (l) => l.perihal },
          { k: 'mapa', label: 'MAPA', type: 'enum', get: (l) => l.mapa, fmt: (v) => nm.mapaNo(String(v)) },
          { k: 'penerima', label: 'Penerima', type: 'number', get: (l) => l.penerima.length },
          { k: 'sentAt', label: 'Terkirim', type: 'date', get: (l) => l.sentAt },
          { k: 'status', label: 'Status', type: 'enum', get: (l) => l.status },
        ]}
        card={(l) => ({
          code: l.nomor || l.id,
          title: kindTitle(l.jenis),
          sub: l.perihal,
          icon: 'send',
          status: ['status'],
          tags: ['jenis'],
          facts: [
            ['MAPA', nm.mapaNo(l.mapa)],
            ['Penerima', l.penerima.length],
            ['DiO', l.sentAt ? `Sent ${formatDate(l.sentAt)}` : '-'],
          ],
        })}
      />
      {creating && <CreateLetterDialog onClose={() => setCreating(false)} />}
    </ListPage>
  )
}
