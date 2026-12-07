import { useState } from 'react'
import { Gap } from '../../components/review/Annotations'
import { AttendanceDialog, AttendanceList } from '../../components/ui/Attendance'
import { Button } from '../../components/ui/Button'
import { MultiLine, MutedText } from '../../components/ui/Detail'
import { EditSelect } from '../../components/ui/Editable'
import { FieldGrid } from '../../components/ui/FieldGrid'
import { Icon } from '../../components/ui/Icon'
import { InfoGroup, InfoTile, InfoTiles, PeopleList } from '../../components/ui/Info'
import { Callout, Section } from '../../components/ui/Panels'
import { Parts } from '../../components/ui/Parts'
import { StatusPill } from '../../components/ui/StatusPill'
import { TextField } from '../../components/ui/TextField'
import { toast } from '../../components/ui/Toast'
import { currentRole, currentUser } from '../../lib/store'
import { useData } from './data'
import type { MapaEntrance } from './data/types'
import { approveMinutes, canApproveMinutes, today } from './lookups'

export type MeetingWrite = (action: string, update: (m: MapaEntrance) => MapaEntrance, note: string) => string | undefined

export function MeetingPanel({
  title,
  code,
  date,
  kta,
  team,
  meeting,
  gap,
  write,
}: {
  title: string
  code: string
  date?: string
  kta: string
  team: Array<string | [string, string]>
  meeting: MapaEntrance
  gap: string | string[]
  write: MeetingWrite
}) {
  const d = useData()
  const [qr, setQr] = useState(false)
  const [notulen, setNotulen] = useState(meeting.notulen ?? '')
  const [approver, setApprover] = useState(meeting.approvedBy ?? '')
  const isKta = currentRole(d) === 'KTA'
  const canApprove = canApproveMinutes(meeting, currentUser(d).name)
  const held = !!meeting.approvedBy
  return (
    <Parts label={title}>
      <Section
        title={title}
        actions={
          (isKta || canApprove) &&
          !held && (
            <Button variant="secondary" size="sm" icon={<Icon name="users" size={16} />} onPress={() => setQr(true)}>
              Show QR code
            </Button>
          )
        }
      >
        {isKta && !held ? (
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Tanggal', value: date || '-' },
              { label: 'Ketua Tim Audit', value: kta },
              {
                label: 'Notulen ATA penanggung jawab',
                value: (
                  <EditSelect
                    edit={isKta && !held}
                    label={`Notulen ${title}`}
                    value={meeting.notulenBy}
                    options={team}
                    onChange={(v) => write('Name minute-taker', (m) => ({ ...m, notulenBy: v }), `${title}: ${v}`)}
                  />
                ),
              },
              {
                label: 'Status',
                value: held ? <StatusPill label="Held" tone="green" size="sm" /> : <StatusPill label="Not held yet" tone="grey" size="sm" />,
              },
            ]}
          />
        ) : (
          <>
            <InfoTiles>
              <InfoTile icon="calendar" label="Tanggal" value={date || '-'} />
              <InfoTile icon="users" label="Kehadiran" value={`${meeting.attendees.length} orang`} sub="QR check-in" />
              <InfoTile
                icon="file"
                label="Berita acara"
                value={held ? 'Disetujui' : 'Belum'}
                sub={held ? `${meeting.approvedBy}, ${meeting.approvedAt}` : <StatusPill label="Not held yet" tone="grey" size="sm" />}
              />
            </InfoTiles>
            <InfoGroup label="Penanggung jawab">
              <PeopleList
                list={[{ name: kta, role: 'Ketua Tim Audit' }, ...(meeting.notulenBy ? [{ name: meeting.notulenBy, role: 'Notulen' }] : [])]}
              />
            </InfoGroup>
          </>
        )}
        <Callout tone="warn">
          Attendance is by QR check-in with name and unit only. The BRD form asks each attendee for their Personal Number and Password,
          which is not built. <Gap ids={gap} />
        </Callout>
        <AttendanceList list={meeting.attendees} />
      </Section>
      <Section title="Notulensi dan berita acara">
        {canApprove && !held ? (
          <>
            <TextField label={`Notulensi ${title}`} rows={5} value={notulen} onChange={setNotulen} />
            <TextField label="Pimpinan Auditee yang menyetujui berita acara" size="md" value={approver} onChange={setApprover} />
            <Callout>The Auditee head has no AMS role, so their approval of the berita acara is recorded here by name and date.</Callout>
            <Button
              isDisabled={!notulen.trim() || !approver.trim() || !meeting.attendees.length}
              onPress={() => {
                const error = write(`Record ${title}`, (m) => approveMinutes(m, notulen, approver, today()), `Berita acara disetujui ${approver.trim()}`)
                toast(error ? { tone: 'err', message: error } : { tone: 'ok', message: `${title} recorded.` })
              }}
            >
              Save minutes and approval
            </Button>
            {!meeting.attendees.length && <MutedText>Check in at least one attendee first.</MutedText>}
          </>
        ) : meeting.notulen ? (
          <>
            <MultiLine>{meeting.notulen}</MultiLine>
            <MutedText>
              Berita acara approved by {meeting.approvedBy} on {meeting.approvedAt}.
            </MutedText>
          </>
        ) : (
          <MutedText>{meeting.notulenBy ? `${meeting.notulenBy} writes the minutes.` : 'The KTA names the ATA who writes the minutes.'}</MutedText>
        )}
      </Section>
      {qr && (
        <AttendanceDialog
          code={code}
          title={title}
          list={meeting.attendees}
          onCheckIn={(a) => write('Check in', (m) => ({ ...m, attendees: [...m.attendees, a] }), `${title}: ${a.name} (${a.via})`)}
          onClose={() => setQr(false)}
        />
      )}
    </Parts>
  )
}
