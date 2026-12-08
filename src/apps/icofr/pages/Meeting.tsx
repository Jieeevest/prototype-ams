import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ListView } from '../../../components/list/ListView'
import { Avatar } from '../../../components/ui/Avatar'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { DetailPage, DocLink, NotFound } from '../../../components/ui/Detail'
import { Dialog } from '../../../components/ui/Dialog'
import { CheckList, DocSheet, DocumentStep } from '../../../components/ui/Doc'
import { FieldGrid } from '../../../components/ui/FieldGrid'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Prose, Section, Stack } from '../../../components/ui/Panels'
import { Select } from '../../../components/ui/Select'
import { StatusPill } from '../../../components/ui/StatusPill'
import { SteppedPage } from '../../../components/ui/Steps'
import { TextField } from '../../../components/ui/TextField'
import { toast } from '../../../components/ui/Toast'
import { formatDate } from '../../../lib/format'
import { currentRole } from '../../../lib/store'
import { store, useData, type Data } from '../data'
import type { Meeting } from '../data/types'
import { PROTOTYPE_DATE, names } from '../lookups'
import { mapaOfProject, useProjectFilter } from '../project'
import { MapaMeetings } from './mapa/Meetings'

interface MeetingRow {
  id: string
  mapa: string
  jenis: string
  judul: string
  tanggal: string
  hadir: string[] | number | string
  notulen: string
  tempat?: string
  href: string
}

const JENIS = [
  'Pembahasan Perencanaan Audit',
  'Entrance Meeting',
  'Walkthrough',
  'Koordinasi Tim',
  'Klarifikasi Temuan',
  'Exit Meeting',
  'Lainnya',
]

const meetingsOf = (d: Data) => d.meetings ?? []

const attendeeCount = (row: Pick<MeetingRow, 'hadir'>) => (Array.isArray(row.hadir) ? row.hadir.length : +row.hadir || 0)

function meetingRows(d: Data): MeetingRow[] {
  const rows: MeetingRow[] = meetingsOf(d).map((m) => ({ ...m, href: `/icofr/meeting/${m.id}` }))
  for (const mapa of d.mapa) {
    const sources: Array<[string, string, string, { tanggal: string; hadir: number; notulensi: string } | null | undefined]> = [
      ['BRF', 'Pembahasan Perencanaan Audit', 'Pembahasan perencanaan audit', mapa.briefing],
      ['ENT', 'Entrance Meeting', 'Entrance meeting', mapa.entrance],
    ]
    for (const [code, jenis, label, source] of sources) {
      if (source)
        rows.push({
          id: `${mapa.id}-${code}`,
          mapa: mapa.id,
          jenis,
          judul: `${label} ${mapa.nomor}`,
          tanggal: source.tanggal,
          hadir: source.hadir,
          notulen: source.notulensi,
          href: `/icofr/meeting/mapa/${mapa.id}`,
        })
    }
  }
  for (const exit of d.exitMeetings)
    rows.push({
      id: exit.id,
      mapa: exit.mapa,
      jenis: 'Exit Meeting',
      judul: `Exit meeting ${d.mapa.find((m) => m.id === exit.mapa)?.nomor ?? exit.mapa}`,
      tanggal: exit.tanggal,
      hadir: exit.attendees.length,
      notulen: exit.notulensi,
      href: `/icofr/exit-meeting/${exit.id}`,
    })
  return rows.sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1))
}

export function MeetingList() {
  const d = useData()
  const nm = names(d)
  const { project, inProject } = useProjectFilter()
  const [creating, setCreating] = useState(false)
  const allowed = ['ATA', 'KTA'].includes(currentRole(d))
  const mapa = mapaOfProject(d, project?.id)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        kicker={project?.name ?? 'Semua project'}
        title="Meetings"
        sub="Attendance and minutes of meetings during the engagement: the briefing and entrance meeting of the project's MAPA, other meetings, and the Exit Meeting module."
        actions={
          <Button
            icon={<Icon name="plus" size={20} />}
            onPress={() =>
              allowed
                ? setCreating(true)
                : toast({ tone: 'err', message: 'ATA or KTA records a meeting. Switch role first.' })
            }
          >
            Catat meeting
          </Button>
        }
      />
      {mapa && mapa.status !== 'New' && <MapaMeetings m={mapa} />}
      <ListView
        id="meeting"
        rows={meetingRows(d).filter(inProject)}
        noun={['meeting', 'meetings']}
        quick="jenis"
        pins={['mapa']}
        sort="tanggal:desc"
        href={(m) => m.href}
        fields={[
          { k: 'tanggal', label: 'Tanggal', type: 'date', get: (m) => m.tanggal },
          {
            k: 'jenis',
            label: 'Jenis',
            type: 'enum',
            get: (m) => m.jenis,
            tone: (v) => (v === 'Entrance Meeting' || v === 'Exit Meeting' ? 'blue' : 'teal'),
          },
          { k: 'judul', label: 'Judul', get: (m) => m.judul },
          { k: 'mapa', label: 'MAPA', type: 'enum', get: (m) => m.mapa, fmt: (v) => nm.mapaNo(String(v)) },
          { k: 'hadir', label: 'Hadir', type: 'number', get: attendeeCount },
          {
            k: 'peserta',
            label: 'Peserta',
            type: 'enum',
            get: (m) => (Array.isArray(m.hadir) ? m.hadir : []),
            fmt: (v) => nm.user(String(v)),
          },
          { k: 'notulen', label: 'Notulen', get: (m) => m.notulen },
        ]}
        card={(m) => ({
          code: nm.mapaNo(m.mapa),
          title: m.judul,
          sub: m.notulen,
          date: m.tanggal,
          status: ['jenis'],
          facts: [
            ['Tanggal', formatDate(m.tanggal)],
            ['Hadir', attendeeCount(m)],
            ...(m.tempat ? [['Tempat', m.tempat] as [string, string]] : []),
          ],
          people: Array.isArray(m.hadir) ? m.hadir.map((u) => nm.user(u)) : [],
          note: `${attendeeCount(m)} attended`,
        })}
      />
      {creating && <MeetingDialog onClose={() => setCreating(false)} />}
    </div>
  )
}

function MeetingDialog({ onClose }: { onClose: () => void }) {
  const d = useData()
  const navigate = useNavigate()
  const users = d.users.filter((u) => u.role !== 'ADM')
  const [form, setForm] = useState({
    mapa: '',
    jenis: 'Walkthrough',
    tanggal: PROTOTYPE_DATE,
    judul: '',
    tempat: '',
    notulen: '',
    tindak: '',
  })
  const [attendees, setAttendees] = useState<string[]>([])
  const set = (key: keyof typeof form) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }))
  const save = (close: () => void) => {
    if (!form.mapa || !form.judul.trim() || !form.tanggal)
      return toast({ tone: 'err', message: 'MAPA, Judul and Tanggal are required.' })
    if (!attendees.length) return toast({ tone: 'err', message: 'Tick at least one attendee.' })
    const id = `MTG-${String(meetingsOf(d).length + 1).padStart(3, '0')}`
    store.update((data) => {
      data.meetings = [...meetingsOf(data), { id, ...form, judul: form.judul.trim(), hadir: attendees }]
    })
    toast({ tone: 'ok', title: id, message: 'Meeting saved.' })
    close()
    navigate(`/icofr/meeting/${id}`)
  }
  return (
    <Dialog
      isOpen
      wide
      isDismissable={false}
      onOpenChange={(open) => !open && onClose()}
      title="Catat meeting"
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Cancel
          </Button>
          <Button onPress={() => save(close)}>Simpan</Button>
        </>
      )}
    >
      <Select
        label="MAPA"
        isRequired
        size="md"
        items={d.mapa.map((m) => ({ id: m.id, label: `${m.nomor}: ${m.name}` }))}
        value={form.mapa || null}
        onChange={(v) => set('mapa')(String(v ?? ''))}
      />
      <div className="grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-3">
        <Select
          label="Jenis"
          size="md"
          items={JENIS.map((j) => ({ id: j, label: j }))}
          value={form.jenis}
          onChange={(v) => set('jenis')(String(v ?? 'Walkthrough'))}
        />
        <TextField label="Tanggal" isRequired size="md" type="date" value={form.tanggal} onChange={set('tanggal')} />
      </div>
      <TextField label="Judul" isRequired size="md" value={form.judul} onChange={set('judul')} />
      <TextField label="Tempat" size="md" value={form.tempat} onChange={set('tempat')} />
      <CheckList
        label="Daftar hadir"
        isRequired
        items={users.map((u) => ({ id: u.id, label: u.name, hint: `${u.jabatan}, ${u.unit}` }))}
        value={attendees}
        onChange={setAttendees}
      />
      <TextField label="Notulen" rows={4} value={form.notulen} onChange={set('notulen')} />
      <TextField label="Tindak lanjut" rows={2} value={form.tindak} onChange={set('tindak')} />
    </Dialog>
  )
}

export function MapaMeetingPage() {
  const { mapaId } = useParams()
  const d = useData()
  const mapa = d.mapa.find((m) => m.id === mapaId)
  if (!mapa) return <NotFound what="MAPA" back="/icofr/meeting" />
  return (
    <DetailPage
      kicker={mapa.nomor}
      title="Briefing and Entrance Meeting"
      meta={<DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.name}</DocLink>}
    >
      <MapaMeetings m={mapa} />
    </DetailPage>
  )
}

export function MeetingDetail() {
  const { id } = useParams()
  const d = useData()
  const meeting: Meeting | undefined = meetingsOf(d).find((m) => m.id === id)
  if (!meeting) return <NotFound what="Meeting" back="/icofr/meeting" />
  const mapa = d.mapa.find((m) => m.id === meeting.mapa)
  const people = meeting.hadir.map((u) => d.users.find((x) => x.id === u)).filter((u) => !!u)
  const attendance = (
    <DataTable
      label="Daftar hadir"
      rowKey={(p) => p.id}
      rows={people.map((p, i) => ({ ...p, i: i + 1 }))}
      columns={[
        { id: 'no', header: 'No', nowrap: true, cell: (p) => p.i },
        {
          id: 'nama',
          header: 'Nama',
          cell: (p) => (
            <span className="inline-flex items-center gap-2">
              <Avatar name={p.name} size="sm" />
              {p.name}
            </span>
          ),
        },
        { id: 'jab', header: 'Jabatan', cell: (p) => p.jabatan },
        { id: 'unit', header: 'Unit', cell: (p) => p.unit },
        { id: 'hadir', header: 'Kehadiran', cell: () => <StatusPill label="Hadir" tone="green" size="sm" /> },
      ]}
    />
  )
  return (
    <DetailPage kicker={meeting.id} title={meeting.judul} meta={<StatusPill label={meeting.jenis} tone="teal" />}>
      <SteppedPage
        label="Meeting steps"
        steps={[
          {
            id: 'info',
            label: 'Informasi',
            sub: formatDate(meeting.tanggal),
            content: (
              <Stack>
                <Section title="Informasi">
                  <FieldGrid
                    columns="auto"
                    fields={[
                      { label: 'Tanggal', value: formatDate(meeting.tanggal) },
                      { label: 'Tempat', value: meeting.tempat || '-' },
                      { label: 'MAPA', value: mapa ? <DocLink href={`/icofr/mapa/${mapa.id}`}>{mapa.nomor}</DocLink> : meeting.mapa },
                      { label: 'Peserta', value: `${meeting.hadir.length} orang` },
                    ]}
                  />
                </Section>
                <Section title="Notulen dan tindak lanjut">
                  <h3 className="m-0 font-sans text-14 leading-[20px] font-semibold text-gray-700">Notulen</h3>
                  <Prose>{meeting.notulen || '-'}</Prose>
                  <h3 className="m-0 font-sans text-14 leading-[20px] font-semibold text-gray-700">Tindak lanjut</h3>
                  <Prose>{meeting.tindak || 'Tidak ada.'}</Prose>
                </Section>
              </Stack>
            ),
          },
          {
            id: 'hadir',
            label: 'Daftar hadir',
            sub: `${meeting.hadir.length} orang`,
            content: <Section title={`Daftar hadir (${meeting.hadir.length})`}>{attendance}</Section>,
          },
          {
            id: 'dokumen',
            label: 'Dokumen',
            sub: 'Preview and download',
            content: (
              <DocumentStep
                label="Dokumen notulen"
                intro="Preview of the minutes and attendance list as they will be printed."
                missing={meeting.notulen?.trim() ? [] : ['Notulen']}
                onPrint={() => window.print()}
              >
                <DocSheet
                  title="NOTULEN RAPAT"
                  sub={`${meeting.judul}\n${formatDate(meeting.tanggal)}${meeting.tempat ? `, ${meeting.tempat}` : ''}`}
                  parts={[
                    { title: 'MAPA', body: mapa ? `${mapa.nomor}: ${mapa.name}` : meeting.mapa },
                    { title: 'Notulen', body: meeting.notulen },
                    { title: 'Tindak lanjut', body: meeting.tindak || 'Tidak ada.' },
                  ]}
                >
                  <h3 className="mt-4 mx-0 mb-2 text-14 leading-[20px] font-semibold">Daftar hadir ({meeting.hadir.length})</h3>
                  {attendance}
                </DocSheet>
              </DocumentStep>
            ),
          },
        ]}
      />
    </DetailPage>
  )
}
