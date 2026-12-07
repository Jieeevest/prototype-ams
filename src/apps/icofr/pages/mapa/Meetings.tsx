import { useState, type ReactNode } from 'react'
import { ProposalNote } from '../../../../components/review/Annotations'
import { AttendanceDialog, AttendanceList, type Attendee } from '../../../../components/ui/Attendance'
import { Avatar } from '../../../../components/ui/Avatar'
import { DocLink } from '../../../../components/ui/Detail'
import { Button } from '../../../../components/ui/Button'
import { EditSelect } from '../../../../components/ui/Editable'
import { FormField, FormGrid, FormSection, LockedValue } from '../../../../components/ui/FormSection'
import { Icon } from '../../../../components/ui/Icon'
import { Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { cx } from '../../../../lib/cx'
import { formatDate } from '../../../../lib/format'
import { currentRole } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { useData } from '../../data'
import type { Mapa } from '../../data/types'
import { ktaNames, names } from '../../lookups'
import { StepDialog, reject, updateMapa } from './common'

type MeetingKind = 'briefing' | 'entrance'

interface MeetingAction {
  text: string
  pic: string
  target: string
}

interface Meeting {
  tanggal: string
  hadir: number
  ataPj: string
  notulensi: string
  attendees?: Attendee[]
  beritaAcara?: string
  ataPjBa?: string
  approver?: string
  approved?: string
  sumberDok?: string
  alasan?: string
  audience?: string
  actions?: MeetingAction[]
  tanggapan?: Record<string, string>
}

interface MeetingHolder {
  briefing?: Meeting
  entrance?: Meeting | null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const ENTRANCE_DATE_ID = 'mapa-ent-tanggal'

const MEETING_TITLES: Record<MeetingKind, string> = {
  briefing: 'Pembahasan Perencanaan Audit',
  entrance: 'Entrance Meeting',
}

const milestoneStart = (m: Mapa, name: string) => m.milestones.find((x) => x.name === name)?.start || undefined

const meetingOf = (m: Mapa, kind: MeetingKind) => {
  const held = m as unknown as MeetingHolder
  return kind === 'briefing' ? held.briefing : held.entrance ?? undefined
}

function setMeeting(m: Mapa, kind: MeetingKind, value: Meeting) {
  const held = m as unknown as MeetingHolder
  if (kind === 'briefing') held.briefing = value
  else held.entrance = value
}

export function MapaMeetings({ m }: { m: Mapa }) {
  const d = useData()
  const n = names(d)
  const role = currentRole(d)
  const canEnt = m.status === 'Approved' && ['KTA', 'ATA'].includes(role) && !m.entrance
  const [recording, setRecording] = useState<MeetingKind>()
  const [qr, setQr] = useState<MeetingKind>()
  const [approving, setApproving] = useState<MeetingKind>()
  const canRecord = (kind: MeetingKind) =>
    kind === 'entrance' ? canEnt : m.status === 'Approved' && ['KTA', 'ATA'].includes(role) && !meetingOf(m, kind)
  const card = (kind: MeetingKind, plannedDate?: string) => {
    const meeting = meetingOf(m, kind)
    const canApprove = meeting?.approver && !meeting.approved && ['KTA', 'ATA'].includes(role)
    return (
      <MeetingCard
        key={kind}
        title={MEETING_TITLES[kind]}
        date={meeting?.tanggal ?? plannedDate}
        held={!!meeting}
        people={[
          ['ATA PJ Notulensi', meeting?.ataPj ? n.user(meeting.ataPj) : undefined],
          ['Ketua Tim Audit', ktaNames(d, m)],
          ...(kind === 'briefing'
            ? []
            : [
                [
                  'Penyetuju Berita Acara',
                  meeting?.approver
                    ? `${n.user(meeting.approver)}${meeting.approved ? ` (disetujui ${formatDate(meeting.approved)})` : ' (menunggu)'}`
                    : undefined,
                ] as [string, string | undefined],
              ]),
        ]}
        attendees={recording === kind ? undefined : meeting?.attendees}
        hadir={recording === kind ? undefined : meeting?.hadir}
        notes={meeting?.notulensi}
        action={
          recording !== kind &&
          (canRecord(kind) || (meeting && kind !== 'briefing' && ['KTA', 'ATA'].includes(role)) || canApprove) ? (
            <>
              {canRecord(kind) && (
                <Button size="sm" variant="secondary" icon={<Icon name="plus" size={16} />} onPress={() => setRecording(kind)}>
                  Record meeting
                </Button>
              )}
              {meeting && kind !== 'briefing' && ['KTA', 'ATA'].includes(role) && (
                <Button size="sm" variant="secondary" icon={<Icon name="users" size={16} />} onPress={() => setQr(kind)}>
                  Attendance QR
                </Button>
              )}
              {canApprove && (
                <Button size="sm" onPress={() => setApproving(kind)}>
                  Catat persetujuan Berita Acara
                </Button>
              )}
            </>
          ) : undefined
        }
        empty={
          kind === 'briefing'
            ? 'The KTA presents the approved MAPA to the team before the SPA and SPPA go out.'
            : canRecord(kind)
              ? 'Record the meeting once it is held.'
              : 'KTA or ATA records it once the MAPA is Approved.'
        }
      >
        {meeting && <MeetingDetails meeting={meeting} />}
        {recording === kind && <MeetingForm m={m} kind={kind} onDone={() => setRecording(undefined)} />}
      </MeetingCard>
    )
  }
  const qrMeeting = qr && meetingOf(m, qr)
  return (
    <Section title={`Briefing and entrance meeting · ${m.nomor}`}>
      <div className="grid grid-cols-[repeat(auto-fit,_minmax(300px,_1fr))] gap-4 font-sans">
        {card('briefing')}
        {card('entrance', milestoneStart(m, 'Entrance Meeting'))}
      </div>
      <p className="m-0 text-14 leading-[20px] text-ink">
        The exit meeting has its own module, one per project: <DocLink href="/icofr/exit-meeting">Exit Meeting</DocLink>.
      </p>
      <p className="m-0 text-12 leading-[18px] text-gray-700">
        Attendees check in by scanning the meeting's QR code; the auditee's head approves the berita acara of the entrance meeting outside the system, and the ATA records that approval.
      </p>
      <ProposalNote>
        The QR scan is simulated with a form. The UI Simulasi's phone number and password check-in is not built; the BRD asks for a QR code. Rich text fields are multi-line text.
      </ProposalNote>
      {qr && qrMeeting && (
        <AttendanceDialog
          code={`${m.id}-${qr}`}
          title={MEETING_TITLES[qr]}
          list={qrMeeting.attendees ?? []}
          onCheckIn={(person) =>
            updateMapa(m.id, (rec) => {
              const meeting = meetingOf(rec, qr)
              if (meeting) {
                meeting.attendees = [...(meeting.attendees ?? []), person]
                meeting.hadir = meeting.attendees.length
              }
            })
          }
          onClose={() => setQr(undefined)}
        />
      )}
      {approving && <ApproveDialog m={m} kind={approving} onClose={() => setApproving(undefined)} />}
    </Section>
  )
}

function MeetingDetails({ meeting }: { meeting: Meeting }) {
  const n = names(useData())
  return (
    <>
      {meeting.audience && <span className="text-12 leading-[18px] text-gray-700">Peserta: {meeting.audience}</span>}
      {meeting.beritaAcara && (
        <blockquote className="flex flex-col gap-0.5 m-0 py-2 px-3 bg-canvas rounded-lg text-14 leading-[20px] text-ink">
          <span className="text-12 leading-[18px] text-gray-700">
            Berita Acara{meeting.ataPjBa ? ` · ATA PJ ${n.user(meeting.ataPjBa)}` : ''}
          </span>
          {meeting.beritaAcara}
          {meeting.alasan && (
            <span className="text-12 leading-[18px] text-gray-700">
              Alasan Persetujuan: {meeting.alasan}
              {meeting.sumberDok ? ` · ${meeting.sumberDok}` : ''}
            </span>
          )}
        </blockquote>
      )}
      {!!meeting.actions?.length && (
        <ul className="m-0 pl-5 text-14 leading-[20px] text-ink">
          {meeting.actions.map((a, i) => (
            <li key={i}>
              {a.text}{' '}
              <span className="text-12 leading-[18px] text-gray-700">
                {a.pic ? `${a.pic}, ` : ''}target {formatDate(a.target)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {meeting.tanggapan && (
        <span className="text-12 leading-[18px] text-gray-700">
          Tanggapan: {Object.entries(meeting.tanggapan).map(([bc, reply]) => `${n.bc(bc)} ${reply}`).join(' · ')}
        </span>
      )}
    </>
  )
}

function MeetingForm({ m, kind, onDone }: { m: Mapa; kind: MeetingKind; onDone: () => void }) {
  const d = useData()
  const n = names(d)
  const [form, setForm] = useState<Meeting>({
    tanggal: '',
    hadir: 0,
    ataPj: '',
    notulensi: '',
    attendees: [],
    beritaAcara: '',
    ataPjBa: '',
    approver: '',
  })
  const [showQr, setShowQr] = useState(false)
  const field = (key: keyof Meeting) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const teamOptions = (m.team ?? []).map((id): [string, string] => [id, n.user(id)])
  const save = () => {
    const required = (
      [
        ['tanggal', 'Tanggal'],
        ['ataPj', 'ATA Penanggung Jawab'],
        ['notulensi', 'Notulensi'],
        ...(kind === 'briefing'
          ? []
          : [
              ['beritaAcara', 'Berita Acara'],
              ['ataPjBa', 'ATA PJ Berita Acara'],
              ['approver', 'Penyetuju Berita Acara (pimpinan auditee)'],
            ]),
      ] as Array<[keyof Meeting, string]>
    )
      .filter(([key]) => !String(form[key] ?? '').trim())
      .map(([, label]) => label)
    if (required.length) return toast({ tone: 'err', message: `Required: ${required.join(', ')}.` })
    const attendees = form.attendees ?? []
    const meeting = { ...form, hadir: attendees.length, attendees }
    updateMapa(m.id, (rec, data) => {
      setMeeting(rec, kind, meeting)
      pushHistory(
        data,
        rec,
        `${MEETING_TITLES[kind]} dicatat`,
        meeting.approver ? `Berita acara ke ${n.user(meeting.approver)} untuk persetujuan (dicatat ATA)` : '',
      )
    })
    toast({
      tone: 'ok',
      title: 'Saved',
      message: `${MEETING_TITLES[kind]} saved.${meeting.approver ? ` Berita acara awaits the approval of ${n.user(meeting.approver)}, to be recorded by the ATA.` : ''}`,
    })
    onDone()
  }
  return (
    <div className="flex flex-col gap-3 pt-2 border-t border-t-line">
      <FormSection title="Jadwal & penanggung jawab" description="Tanggal pelaksanaan dan petugas yang mencatat.">
        <FormGrid>
          <FormField label="Tanggal" required>
            <TextField
              id={kind === 'entrance' ? ENTRANCE_DATE_ID : undefined}
              label="Tanggal"
              labelHidden
              isRequired
              size="md"
              type="date"
              value={form.tanggal}
              onChange={field('tanggal')}
            />
          </FormField>
          <FormField label="ATA Penanggung Jawab" required>
            <EditSelect edit label="ATA Penanggung Jawab" value={form.ataPj} options={teamOptions} onChange={field('ataPj')} />
          </FormField>
          <LockedValue label="Ketua Tim Audit" reason="Dari susunan tim MAPA.">
            {ktaNames(d, m)}
          </LockedValue>
        </FormGrid>
      </FormSection>
      {kind !== 'briefing' && (
        <FormSection title="Kehadiran" description="Peserta mencatat kehadiran lewat QR meeting.">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-14 leading-[20px] text-ink">{(form.attendees ?? []).length} checked in</span>
              <Button size="sm" variant="secondary" icon={<Icon name="users" size={16} />} onPress={() => setShowQr(true)}>
                Attendance QR
              </Button>
            </div>
            {(form.attendees ?? []).length > 0 && <AttendanceList list={form.attendees ?? []} />}
          </div>
        </FormSection>
      )}
      <FormSection title="Notulensi" description="Ringkasan pembahasan meeting.">
        <FormField label="Notulensi" required>
          <TextField label="Notulensi" labelHidden isRequired rows={3} value={form.notulensi ?? ''} onChange={field('notulensi')} />
        </FormField>
      </FormSection>
      {kind !== 'briefing' && (
        <FormSection title="Berita Acara" description="Berita acara disetujui pimpinan auditee di luar sistem, lalu dicatat ATA.">
          <FormGrid>
            <FormField label="Berita Acara" required full>
              <TextField label="Berita Acara" labelHidden isRequired rows={3} value={form.beritaAcara ?? ''} onChange={field('beritaAcara')} />
            </FormField>
            <FormField label="ATA PJ Berita Acara">
              <EditSelect edit label="ATA PJ Berita Acara" value={form.ataPjBa} options={teamOptions} onChange={field('ataPjBa')} />
            </FormField>
            <FormField label="Penyetuju Berita Acara" required hint="Nama pimpinan auditee.">
              <TextField
                label="Penyetuju Berita Acara (nama pimpinan auditee)"
                labelHidden
                isRequired
                size="md"
                value={form.approver ?? ''}
                onChange={field('approver')}
              />
            </FormField>
          </FormGrid>
        </FormSection>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onPress={onDone}>
          Cancel
        </Button>
        <Button size="sm" onPress={save}>
          Save
        </Button>
      </div>
      {showQr && (
        <AttendanceDialog
          code={`${m.id}-${kind}`}
          title={MEETING_TITLES[kind]}
          list={form.attendees ?? []}
          onCheckIn={(person) => setForm((f) => ({ ...f, attendees: [...(f.attendees ?? []), person] }))}
          onClose={() => setShowQr(false)}
        />
      )}
    </div>
  )
}

function ApproveDialog({ m, kind, onClose }: { m: Mapa; kind: MeetingKind; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [sumber, setSumber] = useState('')
  const [tgl, setTgl] = useState('')
  return (
    <StepDialog
      title={`Catat persetujuan Berita Acara ${MEETING_TITLES[kind]}`}
      onClose={onClose}
      action="Simpan"
      onAction={() => {
        if (!reason.trim()) return reject('Alasan Persetujuan is required.')
        if (!sumber.trim() || !tgl) return reject('Sumber dokumen and Tanggal persetujuan are required.')
        updateMapa(m.id, (rec, data) => {
          const meeting = meetingOf(rec, kind)
          if (meeting) {
            meeting.alasan = reason.trim()
            meeting.approved = tgl
            meeting.sumberDok = sumber.trim()
            pushHistory(data, rec, `Persetujuan Berita Acara ${MEETING_TITLES[kind]} dicatat`, `${reason.trim()}; ${sumber.trim()}`)
          }
        })
        toast({ tone: 'ok', message: 'Berita acara approval recorded.' })
      }}
    >
      <FormGrid columns={1}>
        <FormField label="Alasan Persetujuan" required>
          <TextField label="Alasan Persetujuan" labelHidden isRequired rows={3} value={reason} onChange={setReason} />
        </FormField>
        <FormField label="Sumber dokumen persetujuan dari auditee" required>
          <TextField label="Sumber dokumen persetujuan dari auditee" labelHidden isRequired size="md" value={sumber} onChange={setSumber} />
        </FormField>
        <FormField label="Tanggal persetujuan" required>
          <TextField label="Tanggal persetujuan" labelHidden isRequired size="md" type="date" value={tgl} onChange={setTgl} />
        </FormField>
      </FormGrid>
    </StepDialog>
  )
}

function MeetingCard({
  title,
  date,
  held,
  people,
  attendees,
  hadir,
  notes,
  action,
  empty,
  children,
}: {
  title: string
  date?: string
  held: boolean
  people: Array<[string, string | undefined]>
  attendees?: Attendee[]
  hadir?: number
  notes?: string
  action?: ReactNode
  empty: string
  children?: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className={cx('flex flex-col rounded-xl border bg-white overflow-hidden', held ? 'border-line-strong' : 'border-line')}
    >
      <header className="flex items-center gap-4 p-4 border-b border-b-line">
        <span
          className={cx(
            'shrink-0 flex flex-col items-center justify-center gap-0.5 w-14 h-15 rounded-xl',
            held ? 'bg-brand-100 text-brand-900' : 'bg-canvas text-gray-700',
          )}
          aria-hidden
        >
          <span
            className={cx(
              'text-11 leading-[14px] font-semibold uppercase tracking-[.08em]',
              held ? 'text-brand-600' : 'text-gray-500',
            )}
          >
            {date ? MONTHS[Number(date.slice(5, 7)) - 1] : '--'}
          </span>
          <b className="text-24 leading-[28px] font-semibold tabular-nums">{date ? +date.slice(8, 10) : '?'}</b>
        </span>
        <span className="flex-1 flex flex-col min-w-0">
          <b className="text-14 leading-[20px] font-semibold text-ink">{title}</b>
          <span className="text-12 leading-[18px] text-gray-700">
            {date ? `${held ? 'Held' : 'Planned'} ${formatDate(date)}` : 'No date yet'}
          </span>
        </span>
        <StatusPill label={held ? 'Held' : 'Not held'} tone={held ? 'green' : 'grey'} size="sm" />
      </header>
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap gap-[12px_20px]">
          {people.map(([role, person]) => (
            <span key={role} className="flex items-center gap-2 min-w-0">
              {person ? (
                <Avatar name={person} size="sm" />
              ) : (
                <span className="w-6 h-6 rounded-full border border-dashed border-gray-300" />
              )}
              <span className="flex-1 flex flex-col min-w-0">
                <span className="text-12 leading-[18px] text-gray-700">{role}</span>
                <span className="text-14 leading-[20px] text-ink">{person ?? '-'}</span>
              </span>
            </span>
          ))}
          {!attendees?.length && hadir !== undefined && (
            <span className="flex items-center gap-2 min-w-0">
              <span className="grid place-items-center min-w-6 h-6 px-1 rounded-full bg-brand-100 text-12 font-semibold text-brand-800">
                <Icon name="users" size={14} />
              </span>
              <span className="flex-1 flex flex-col min-w-0">
                <span className="text-12 leading-[18px] text-gray-700">Attendance</span>
                <span className="text-14 leading-[20px] text-ink">{hadir} people</span>
              </span>
            </span>
          )}
        </div>
        {attendees && attendees.length > 0 && <AttendanceList list={attendees} />}
        {notes ? (
          <blockquote className="flex flex-col gap-0.5 m-0 py-2 px-3 bg-canvas rounded-lg text-14 leading-[20px] text-ink">
            <span className="text-12 leading-[18px] text-gray-700">Minutes</span>
            {notes}
          </blockquote>
        ) : (
          !held && !children && <p className="m-0 text-14 leading-[20px] text-gray-700">{empty}</p>
        )}
        {children}
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </div>
    </section>
  )
}
