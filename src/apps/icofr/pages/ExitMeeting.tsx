import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Gap, ProposalNote } from '../../../components/review/Annotations'
import { AttendanceDialog, AttendanceList } from '../../../components/ui/Attendance'
import { Button, LinkButton } from '../../../components/ui/Button'
import { DateField } from '../../../components/ui/DateRangeField'
import { DetailPage, DocLink, MultiLine, MutedText, NotFound } from '../../../components/ui/Detail'
import { EditSelect, SaveDraftButton, editLock } from '../../../components/ui/Editable'
import { FormField, FormGrid, FormSection, LockedValue } from '../../../components/ui/FormSection'
import { Icon } from '../../../components/ui/Icon'
import { ListPage } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { Meta } from '../../../components/ui/Tag'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { WorkflowPanel, type SubmitCheck } from '../../../components/workflow/WorkflowPanel'
import { saveDraft, useDraft } from '../../../lib/draft'
import { formatDate } from '../../../lib/format'
import { collection, currentRole } from '../../../lib/store'
import { canSubmit, type WfRecord } from '../../../lib/workflow'
import { store, useData } from '../data'
import type { ExitMeeting } from '../data/types'
import { EXIT_AUDIENCES, EXIT_RESPONSES, exitOfMapa, scheduleExitMeeting } from '../exitMeeting'
import { ktaNames, ktasOf, names } from '../lookups'
import { mapaOfProject, projectOfMapa, useProjectFilter } from '../project'

const MAKERS = ['KTA', 'ATA']

const REQUIRED: Array<[keyof ExitMeeting, string]> = [
  ['tanggal', 'Tanggal'],
  ['ataPj', 'ATA penanggung jawab notulensi'],
  ['notulensi', 'Notulensi'],
  ['beritaAcara', 'Berita acara'],
  ['approver', 'Penyetuju berita acara (pimpinan auditee)'],
  ['approved', 'Tanggal persetujuan auditee'],
  ['sumberDok', 'Sumber dokumen persetujuan'],
]

function checksOf(e: ExitMeeting): SubmitCheck {
  const missing = REQUIRED.filter(([k]) => !String(e[k] ?? '').trim()).map(([, label]) => label)
  return {
    errors: [...(missing.length ? [`Fill in: ${missing.join(', ')}.`] : []), ...(e.attendees.length ? [] : ['Record attendance through the meeting QR first.'])],
    warnings: Object.values(e.tanggapan).includes(EXIT_RESPONSES[1]) ? ['Some business cycles have no auditee response yet.'] : [],
  }
}

function updateExit(id: string, fn: (rec: ExitMeeting) => void) {
  store.update((x) => {
    const rec = x.exitMeetings.find((r) => r.id === id)
    if (rec) fn(rec)
  })
}

export function ExitMeetingDetail() {
  const { id } = useParams()
  const d = useData()
  const e = collection<ExitMeeting & WfRecord>(d, 'exitMeetings').find((x) => x.id === id)
  const dr = useDraft(e)
  const [qr, setQr] = useState(false)
  const [action, setAction] = useState({ text: '', pic: '', target: '' })
  if (!e) return <NotFound what="Exit meeting" back="/icofr/exit-meeting" />
  const n = names(d)
  const mapa = d.mapa.find((m) => m.id === e.mapa)
  const project = projectOfMapa(d, e.mapa)
  const lha = d.lha.find((l) => l.mapa === e.mapa)
  const edit = canSubmit(d, 'exitMeeting', e)
  const team = [...new Set([...ktasOf(mapa), ...(mapa?.team ?? [])])].filter((u): u is string => !!u).map((u): [string, string] => [u, n.user(u)])
  const text = (key: keyof ExitMeeting, label: string, rows?: number) =>
    edit ? (
      <TextField label={label} labelHidden rows={rows} size={rows ? undefined : 'md'} value={dr.get(key)} onChange={(v) => dr.set(key, v)} />
    ) : rows ? (
      <MultiLine>{String(e[key] || '-')}</MultiLine>
    ) : (
      <span className="text-14 leading-[20px]">{String(e[key] || '-')}</span>
    )
  const date = (key: keyof ExitMeeting, label: string) =>
    edit ? (
      <DateField label={label} labelHidden size="md" value={dr.get(key)} onChange={(v) => dr.set(key, v)} />
    ) : (
      <span className="text-14 leading-[20px]">{formatDate(String(e[key] ?? ''))}</span>
    )
  const pick = (key: keyof ExitMeeting, label: string, options: Array<string | [string, string]>, view: string) => (
    <EditSelect edit={edit} label={label} value={dr.get(key)} options={options} onChange={(v) => dr.set(key, v)} view={view} />
  )
  const addAction = () => {
    if (!action.text.trim() || !action.target) return toast({ tone: 'err', message: 'Tindak lanjut and Target are required.' })
    updateExit(e.id, (rec) => rec.actions.push({ ...action, text: action.text.trim() }))
    setAction({ text: '', pic: '', target: '' })
  }
  return (
    <DetailPage
      kicker={`Exit Meeting · ${e.nomor}`}
      title={`Exit Meeting ${project ? `${project.kind} ${project.tahun}` : e.mapa}`}
      statuses={[e.status]}
      meta={
        <Meta icon="calendar">
          {e.tanggal ? formatDate(e.tanggal) : 'No date yet'} · {e.attendees.length} attendees
        </Meta>
      }
      actions={edit && <SaveDraftButton dirty={dr.dirty} onSave={() => saveDraft<ExitMeeting>('exitMeetings', e.id, dr.draft)} />}
    >
      <SteppedPage
        label="Exit meeting steps"
        lock={editLock(d, 'exitMeeting', edit, e, 'The exit meeting')}
        approval={<WorkflowPanel coll="exitMeetings" rec={e} title="Berita Acara Exit Meeting" checks={() => checksOf({ ...e, ...dr.draft })} />}
        steps={[
          {
            id: 'jadwal',
            label: 'Jadwal dan peserta',
            sub: e.tanggal ? formatDate(e.tanggal) : 'No date yet',
            content: (
              <Section
                title="Jadwal dan peserta"
                actions={<Gap ids={[]} note="BRD 03 keeps the exit meeting date and minutes inside the MAPA form. The prototype runs it as its own module, one per project, and the LHA reads it." />}
              >
                <FormSection title="Penugasan" description="Diberikan sistem dari project dan MAPA.">
                  <FormGrid>
                    <LockedValue label="Project">{project?.name ?? '-'}</LockedValue>
                    <LockedValue label="MAPA">{mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : e.mapa}</LockedValue>
                    <LockedValue label="LHA">{lha ? <DocLink href={`/icofr/lha/${lha.id}`}>{lha.nomor}</DocLink> : 'Not created yet'}</LockedValue>
                    <LockedValue label="Ketua Tim Audit">{ktaNames(d, mapa)}</LockedValue>
                  </FormGrid>
                </FormSection>
                <FormSection title="Jadwal" description="Default dari milestone Exit Meeting pada MAPA.">
                  <FormGrid>
                    <FormField label="Tanggal" required>
                      {date('tanggal', 'Tanggal')}
                    </FormField>
                    <FormField label="Peserta">{pick('audience', 'Peserta', EXIT_AUDIENCES, e.audience)}</FormField>
                    <FormField label="ATA penanggung jawab notulensi" required>
                      {pick('ataPj', 'ATA penanggung jawab notulensi', team, n.user(e.ataPj || undefined))}
                    </FormField>
                  </FormGrid>
                </FormSection>
              </Section>
            ),
          },
          {
            id: 'hadir',
            label: 'Kehadiran',
            sub: `${e.attendees.length} hadir`,
            state: e.attendees.length ? 'done' : undefined,
            content: (
              <Section
                title="Daftar hadir"
                actions={
                  edit && (
                    <Button size="sm" variant="secondary" icon={<Icon name="users" size={16} />} onPress={() => setQr(true)}>
                      Attendance QR
                    </Button>
                  )
                }
              >
                {e.attendees.length ? <AttendanceList list={e.attendees} /> : <Callout>No one has checked in yet. Show the meeting QR at the start of the exit meeting.</Callout>}
                <ProposalNote>The QR scan is simulated with a form.</ProposalNote>
              </Section>
            ),
          },
          {
            id: 'notulensi',
            label: 'Notulensi dan tindak lanjut',
            sub: `${e.actions.length} tindak lanjut`,
            content: (
              <Section title="Notulensi dan tindak lanjut">
                <FormSection title="Notulensi" description="Ringkasan pembahasan hasil audit dengan auditee.">
                  <FormField label="Notulensi" required>
                    {text('notulensi', 'Notulensi', 4)}
                  </FormField>
                </FormSection>
                <FormSection title="Kesepakatan tindak lanjut" description="Hasil kesepakatan dengan auditee, satu per baris.">
                  <div className="flex flex-col gap-3">
                    {e.actions.length ? (
                      e.actions.map((a, i) => (
                        <span key={i} className="flex items-center gap-3 py-2 px-3 rounded-lg bg-canvas text-14 leading-[20px] text-ink">
                          <span className="flex-1 min-w-0">
                            {a.text} <MutedText>· {a.pic || '-'} · target {formatDate(a.target)}</MutedText>
                          </span>
                          {edit && (
                            <Button size="sm" variant="ghost" aria-label={`Remove ${a.text}`} icon={<Icon name="trash" size={16} />} onPress={() => updateExit(e.id, (rec) => rec.actions.splice(i, 1))} />
                          )}
                        </span>
                      ))
                    ) : (
                      <MutedText>No follow-up agreed yet.</MutedText>
                    )}
                    {edit && (
                      <>
                        <FormGrid>
                          <FormField label="Tindak lanjut" full>
                            <TextField label="Tindak lanjut" labelHidden size="md" value={action.text} onChange={(v) => setAction({ ...action, text: v })} />
                          </FormField>
                          <FormField label="PIC">
                            <TextField label="PIC" labelHidden size="md" value={action.pic} onChange={(v) => setAction({ ...action, pic: v })} />
                          </FormField>
                          <FormField label="Target">
                            <DateField label="Target" labelHidden size="md" value={action.target} onChange={(v) => setAction({ ...action, target: v })} />
                          </FormField>
                        </FormGrid>
                        <div>
                          <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={addAction}>
                            Add follow-up
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </FormSection>
                <FormSection title="Tanggapan auditee" description="Status tanggapan per business cycle.">
                  <FormGrid>
                    {Object.entries(e.tanggapan).map(([bc, reply]) => (
                      <FormField key={bc} label={`Tanggapan ${n.bc(bc)}`}>
                        <EditSelect
                          edit={edit}
                          label={`Tanggapan ${n.bc(bc)}`}
                          value={reply}
                          options={EXIT_RESPONSES}
                          onChange={(v) => updateExit(e.id, (rec) => (rec.tanggapan[bc] = v))}
                          view={<StatusPill label={reply} tone={reply === EXIT_RESPONSES[0] ? 'green' : 'grey'} size="sm" />}
                        />
                      </FormField>
                    ))}
                  </FormGrid>
                </FormSection>
              </Section>
            ),
          },
          {
            id: 'ba',
            label: 'Berita acara',
            sub: e.approved ? `Auditee setuju ${formatDate(e.approved)}` : 'Belum disetujui auditee',
            state: e.status === 'Approved' ? 'done' : undefined,
            content: (
              <Section title="Berita acara exit meeting">
                <FormSection title="Isi berita acara" description="Disusun ATA dari hasil exit meeting.">
                  <FormGrid>
                    <FormField label="Berita acara" required full>
                      {text('beritaAcara', 'Berita acara', 4)}
                    </FormField>
                    <FormField label="ATA penanggung jawab berita acara">{pick('ataPjBa', 'ATA penanggung jawab berita acara', team, n.user(e.ataPjBa || undefined))}</FormField>
                  </FormGrid>
                </FormSection>
                <FormSection title="Persetujuan auditee" description="Pimpinan auditee menyetujui berita acara di luar sistem; ATA mencatat buktinya.">
                  <FormGrid>
                    <FormField label="Penyetuju (pimpinan auditee)" required>
                      {text('approver', 'Penyetuju (pimpinan auditee)')}
                    </FormField>
                    <FormField label="Tanggal persetujuan" required>
                      {date('approved', 'Tanggal persetujuan')}
                    </FormField>
                    <FormField label="Sumber dokumen persetujuan" required>
                      {text('sumberDok', 'Sumber dokumen persetujuan')}
                    </FormField>
                    <FormField label="Alasan persetujuan" full>
                      {text('alasan', 'Alasan persetujuan', 2)}
                    </FormField>
                  </FormGrid>
                </FormSection>
                <Callout>After the auditee approves, submit the berita acara to the Manajer Audit. The approved exit meeting is what the LHA refers to.</Callout>
              </Section>
            ),
          },
        ]}
      />
      {qr && (
        <AttendanceDialog
          code={e.id}
          title={`Exit Meeting · ${mapa?.nomor ?? e.mapa}`}
          list={e.attendees}
          onCheckIn={(person) => updateExit(e.id, (rec) => rec.attendees.push(person))}
          onClose={() => setQr(false)}
        />
      )}
    </DetailPage>
  )
}

export function ExitMeetingList() {
  const d = useData()
  const { project } = useProjectFilter()
  const mapa = mapaOfProject(d, project?.id)
  const exit = exitOfMapa(d, mapa?.id)
  if (exit) return <Navigate to={`/icofr/exit-meeting/${exit.id}`} replace />
  const ready = mapa && ['Approved', 'Closed'].includes(mapa.status)
  const schedule = () => {
    if (!mapa) return
    if (!MAKERS.includes(currentRole(d))) return toast({ tone: 'err', message: 'The KTA or ATA schedules the exit meeting. Switch role in the top bar.' })
    store.update((x) => {
      const m = x.mapa.find((r) => r.id === mapa.id)
      if (m && !exitOfMapa(x, m.id)) scheduleExitMeeting(x, m)
    })
    toast({ tone: 'ok', message: 'Exit meeting scheduled.' })
  }
  return (
    <ListPage
      kicker={`Supporting Modules · ${project?.name ?? 'No project'}`}
      title="Exit Meeting"
      sub="Each project has one exit meeting: attendance, minutes, follow-up agreed with the auditee and the berita acara the Manajer Audit approves. The LHA reads its date and minutes."
      actions={
        <>
          {mapa && (
            <LinkButton variant="secondary" href={`/icofr/mapa/${mapa.id}`} icon={<Icon name="nv-memo" size={20} />}>
              Open MAPA
            </LinkButton>
          )}
          <Button icon={<Icon name="plus" size={20} />} isDisabled={!ready} onPress={schedule}>
            Schedule Exit Meeting
          </Button>
        </>
      }
    >
      <Callout>
        {!mapa
          ? `${project?.name ?? 'This project'} has no MAPA yet.`
          : ready
            ? `${project?.name} has no exit meeting yet. Schedule it near the end of fieldwork.`
            : `The exit meeting opens once ${mapa.nomor} is Approved. The MAPA is ${mapa.status} now.`}
      </Callout>
    </ListPage>
  )
}
