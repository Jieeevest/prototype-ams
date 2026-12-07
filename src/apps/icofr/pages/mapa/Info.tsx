import type { ReactNode } from 'react'
import { TeamCards } from '../../../../components/plan/TeamPlan'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DateField } from '../../../../components/ui/DateRangeField'
import { DocLink } from '../../../../components/ui/Detail'
import { EditSelect, EditText } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { FormField, FormGrid, FormSection, LockedValue } from '../../../../components/ui/FormSection'
import { Icon } from '../../../../components/ui/Icon'
import { ChipList, InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, PeriodBar, breakSlashes } from '../../../../components/ui/Info'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { toast } from '../../../../components/ui/Toast'
import { ApprovalRoutes } from '../../../../components/workflow/ApprovalRoutes'
import { formatDate } from '../../../../lib/format'
import { currentRole } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData, type Data } from '../../data'
import type { Mapa } from '../../data/types'
import { SubHeading } from '../../fieldwork'
import { ktaNames, ktasOf, names, needsInisiator } from '../../lookups'
import { ProjectScoping, projectOfMapa } from '../../project'
import { AREA_OPTIONS, ChoiceChecks, PeoplePicker, SMALL_SECONDARY, Tracked, updateMapa, type MapaDraft, type OpenDialog } from './common'

interface InfoFacts {
  nomor: string
  status: string
  kind: string
  version: number
  tipe: string
  pat?: { id: string; nomor: string }
  patRef: string
  dasar?: string
  start: string
  end: string
  scs: number
  bps: number
  controls: number
  people: Array<{ name: string; role: string }>
  latar: string
  tujuan: string
  sumber: string
}

function InfoOverview({ f }: { f: InfoFacts }) {
  const sources = (f.sumber ?? '')
    .split(/,\s*/)
    .map((e) => e.trim().replace(/\.$/, ''))
    .filter(Boolean)
  return (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile
          icon="file"
          label="Nomor MAPA"
          value={<span className="font-sans tabular-nums">{breakSlashes(f.nomor)}</span>}
          sub={<StatusPill label={f.status} size="sm" />}
        />
        <InfoTile
          icon="nv-plan"
          label={f.dasar ? 'Dasar penugasan' : 'Nomor PAT'}
          value={f.pat ? <DocLink href={`/icofr/pat/${f.pat.id}`}>{breakSlashes(f.pat.nomor)}</DocLink> : f.dasar ? breakSlashes(f.dasar) : f.patRef}
          sub={f.dasar ? 'Non-PAT project, locked' : 'From the PAT, locked'}
        />
        <InfoTile icon="nv-log" label="Jenis MAPA" value={f.kind} sub={`Versi ${f.version} · ${f.tipe}`} />
        <InfoTile
          icon="shield"
          label="Scope"
          value={`${f.scs} sub-cycles`}
          sub={`${f.bps} business processes · ${f.controls} controls`}
        />
      </InfoTiles>
      <InfoPair>
        <InfoGroup label="Penanggung jawab">
          <PeopleList list={f.people} />
        </InfoGroup>
        <InfoGroup label="Periode audit">
          <PeriodBar start={f.start} end={f.end} unset="Set by the schedule in the Jadwal step." />
        </InfoGroup>
      </InfoPair>
      <InfoPair>
        <InfoNote icon="book" label="Latar belakang penugasan">
          {f.latar || '-'}
        </InfoNote>
        <InfoNote icon="flag" label="Tujuan penugasan">
          {f.tujuan || '-'}
        </InfoNote>
      </InfoPair>
      {sources.length > 0 && (
        <InfoGroup label="Sumber informasi">
          <ChipList icon="link" items={sources} />
        </InfoGroup>
      )}
    </div>
  )
}

function VersionHistory({ list }: { list: NonNullable<Mapa['versions']> }) {
  return (
    <ol className="flex flex-col m-0 p-0 list-none font-sans">
      {list.map((e) => (
        <li key={e.version} className="flex items-center gap-3 py-2 border-t first:border-t-0 border-t-line">
          <span className="grid place-items-center min-w-8 h-6 rounded-lg bg-canvas text-12 font-semibold text-ink">
            v{e.version}
          </span>
          <span className="text-14 leading-[20px] font-semibold text-ink">{e.kind}</span>
          <StatusPill label={e.status} size="sm" />
          <span className="text-12 leading-[18px] text-gray-700 ml-auto">Replaced {formatDate(e.at)}</span>
        </li>
      ))}
    </ol>
  )
}

const isKtaOrHoa = (d: Data) => ['KTA', 'HOA'].includes(currentRole(d))

const COMPONENTS: Array<[id: string, label: string, href: string]> = [
  ['ToD', 'Pengujian rancangan (ToD)', '/icofr/kkpa'],
  ['ToE', 'Pengujian operasi (ToE)', '/icofr/kkpa'],
  ['DCP', 'Disclosure Control and Procedure (DCP)', '/icofr/kkpa'],
  ['Pemantauan Remediasi dan Retest', 'Pemantauan remediasi dan pengujian ulang', '/icofr/rpm/ap'],
  ['Evaluasi Tingkat Defisiensi', 'Evaluasi tingkat defisiensi (PTD)', '/icofr/ptd'],
]

function ScopeComponents({ m, edit }: { m: Mapa; edit: boolean }) {
  const selected = m.komponen ?? []
  return edit ? (
    <ChoiceChecks
      label="Komponen Ruang Lingkup"
      choices={COMPONENTS.map(([id, label]) => [id, label])}
      value={selected}
      onChange={(next) =>
        updateMapa(m.id, (rec, d) => {
          rec.komponen = next
          pushHistory(d, rec, 'Ubah Komponen Ruang Lingkup', next.join(', '))
        })
      }
    />
  ) : (
    <span>
      {COMPONENTS.map(([id, label, href]) => (
        <span key={id}>
          <StatusPill label={label} tone={selected.includes(id) ? 'green' : 'grey'} size="sm" />{' '}
          {selected.includes(id) && <DocLink href={href}>open</DocLink>}{' '}
        </span>
      ))}
    </span>
  )
}

export function MapaInfoSection({ m, edit, dr }: { m: Mapa; edit?: boolean; dr?: MapaDraft }) {
  const d = useData()
  const nm = names(d)
  const pat = d.pat.find((p) => p.id === m.pat)
  const usersOf = (role: string): Array<[string, string]> => d.users.filter((u) => u.role === role).map((u) => [u.id, u.name])
  if (!edit || !dr) {
    const people: Array<{ name: string; role: string }> = []
    const inisiator = ktasOf(m).length > 1 && ktasOf(m).includes(m.ktaInisiator) ? m.ktaInisiator : undefined
    const roles: Array<[string | undefined, string]> = [[inisiator, 'KTA Inisiator'], ...ktasOf(m).map((k): [string, string] => [k, 'Ketua Tim Audit']), [m.ma, 'Manajer Audit']]
    for (const [id, role] of roles) {
      if (!id) continue
      const name = nm.user(id)
      const found = people.find((p) => p.name === name)
      if (found) found.role += ', ' + role
      else people.push({ name, role })
    }
    return (
      <Section title="Memorandum Analisis Perencanaan Audit Information">
        <InfoOverview
          f={{
            nomor: m.nomor,
            status: m.status,
            kind: `${m.kind}${m.adendumType ? ` (${m.adendumType})` : ''}`,
            version: m.version,
            tipe: String(m.tipePengujian ?? '-'),
            pat: pat && { id: pat.id, nomor: pat.nomor ?? pat.id },
            patRef: m.pat ?? '-',
            dasar: projectOfMapa(d, m.id)?.dasar?.nomor,
            start: m.start,
            end: m.end,
            scs: m.scope.length,
            bps: m.bps.length,
            controls: m.controls.length,
            people,
            latar: m.latar,
            tujuan: m.tujuan,
            sumber: m.sumber,
          }}
        />
        <ProjectScoping project={projectOfMapa(d, m.id)} />
        {needsInisiator(m) && (
          <Callout tone="warn">
            This MAPA has {ktasOf(m).length} KTAs ({ktaNames(d, m)}). Pick the KTA Inisiator, who drafts and submits the MAPA, in the Informasi step. Submit is blocked until then.
          </Callout>
        )}
        {currentRole(d) === 'MA' && ktasOf(m).length > 1 && !['Approved', 'Closed', 'Canceled'].includes(m.status) && (
          <div className="max-w-90 pt-3">
            <Select
              label="Nama KTA Inisiator (diubah oleh MA)"
              size="md"
              items={ktasOf(m).map((id) => ({ id, label: nm.user(id) }))}
              value={ktasOf(m).includes(m.ktaInisiator) ? m.ktaInisiator : null}
              onChange={(key) => {
                const next = String(key ?? '')
                if (next && next !== m.ktaInisiator) {
                  store.update((data) => {
                    const rec = data.mapa.find((x) => x.id === m.id)
                    if (rec) {
                      pushHistory(data, rec, 'Ubah KTA Inisiator', `${nm.user(m.ktaInisiator)} ke ${nm.user(next)}`)
                      rec.ktaInisiator = next
                      rec.kta = next
                    }
                  })
                  toast({
                    tone: 'ok',
                    title: 'KTA Inisiator changed',
                    message: `${nm.user(next)} is notified and now drafts this MAPA.`,
                  })
                }
              }}
            />
          </div>
        )}
      </Section>
    )
  }
  const ktas = (dr.draft.ktas as string[] | undefined) ?? ktasOf(m)
  const initNow = dr.get('ktaInisiator')
  const setKtas = (next: string[]) => {
    const init = next.length === 1 ? next[0] : next.includes(initNow) ? initNow : ''
    dr.set('ktas', next)
    dr.set('ktaInisiator', init)
    dr.set('kta', init || next[0] || '')
  }
  return (
    <Section title="Memorandum Analisis Perencanaan Audit Information">
      <FormSection title="Identitas MAPA" description="Diberikan sistem dari project dan PAT atau dasar penugasan.">
        <FormGrid>
          <LockedValue label="Project">{projectOfMapa(d, m.id)?.name ?? '-'}</LockedValue>
          <LockedValue label="Nomor MAPA">{Tracked(m.nomor)}</LockedValue>
          {pat ? (
            <LockedValue label="Nomor PAT" reason="Dari PAT, tidak bisa diubah.">
              <DocLink href={`/icofr/pat/${pat.id}`}>{pat.nomor}</DocLink>
            </LockedValue>
          ) : (
            <LockedValue label="Dasar penugasan" reason="Project Non-PAT, dari dasar penugasan.">
              {projectOfMapa(d, m.id)?.dasar?.nomor ?? '-'}
            </LockedValue>
          )}
        </FormGrid>
      </FormSection>
      <FormSection title="Penanggung jawab" description="Manajer Audit dan Ketua Tim Audit yang memimpin penugasan.">
        <FormGrid>
          <FormField label="Manajer Audit (MA)" required>
            <EditSelect edit={edit} label="Nama MA" value={dr.get('ma')} options={usersOf('MA')} onChange={(v) => dr.set('ma', v)} view={nm.user(m.ma)} />
          </FormField>
          {ktas.length > 1 ? (
            <FormField label="KTA Inisiator" required hint={edit ? 'Dipilih dari KTA di bawah; menyusun dan mengajukan MAPA.' : undefined}>
              <EditSelect
                edit={edit}
                label="KTA Inisiator"
                value={ktas.includes(initNow) ? initNow : ''}
                options={ktas.map((id): [string, string] => [id, nm.user(id)])}
                onChange={(v) => {
                  dr.set('ktaInisiator', v)
                  dr.set('kta', v)
                }}
                view={ktas.includes(initNow) ? nm.user(initNow) : 'Belum dipilih'}
              />
            </FormField>
          ) : (
            <LockedValue label="KTA Inisiator" reason="Satu KTA: otomatis menjadi KTA Inisiator.">
              {ktas[0] ? nm.user(ktas[0]) : '-'}
            </LockedValue>
          )}
          <FormField
            label="Ketua Tim Audit (KTA)"
            required
            full
            hint={edit ? 'Satu atau lebih KTA.' : undefined}
          >
            {edit ? <PeoplePicker roles={['KTA']} noun="KTA" value={ktas} badge={ktas.length > 1 ? { id: initNow, label: 'Inisiator' } : undefined} onChange={setKtas} /> : ktaNames(d, m)}
          </FormField>
        </FormGrid>
      </FormSection>
      <FormSection
        title="Periode audit"
        description={
          edit
            ? 'Mengubah periode juga menggeser milestone pertama dan terakhir di langkah Jadwal saat draft disimpan.'
            : 'Sama dengan milestone pertama dan terakhir di langkah Jadwal.'
        }
      >
        <FormGrid>
          <FormField label="Start date" required>
            {edit ? (
              <DateField label="Start date" labelHidden size="md" isRequired value={dr.get('start')} onChange={(v) => dr.set('start', v)} />
            ) : (
              formatDate(m.start) || '-'
            )}
          </FormField>
          <FormField label="End date" required>
            {edit ? (
              <DateField
                label="End date"
                labelHidden
                size="md"
                isRequired
                value={dr.get('end')}
                onChange={(v) => dr.set('end', v)}
                errorMessage={dr.get('start') && dr.get('end') && dr.get('end') < dr.get('start') ? 'Must be after the start date.' : undefined}
              />
            ) : (
              formatDate(m.end) || '-'
            )}
          </FormField>
        </FormGrid>
      </FormSection>
      <FormSection title="Uraian penugasan" description="Konteks yang dicetak di dokumen MAPA dan Surat Perintah Audit.">
        <FormGrid columns={1}>
          <FormField label="Latar belakang penugasan audit" hint="Mengapa siklus ini diaudit pada periode ini.">
            <EditText edit={edit} label="Latar Belakang Penugasan Audit" rows={4} value={dr.get('latar', '')} onChange={(v) => dr.set('latar', v)} />
          </FormField>
          <FormField label="Tujuan penugasan audit" hint="Hasil yang ingin dicapai, misalnya menilai efektivitas rancangan dan operasi kontrol.">
            <EditText edit={edit} label="Tujuan Penugasan Audit" rows={4} value={dr.get('tujuan', '')} onChange={(v) => dr.set('tujuan', v)} />
          </FormField>
          <FormField label="Sumber informasi" hint="Pisahkan dengan koma, misalnya PAT ICoFR 2028, RCL v.1.0.1.">
            <EditText edit={edit} label="Sumber Informasi" rows={2} value={dr.get('sumber', '')} onChange={(v) => dr.set('sumber', v)} />
          </FormField>
        </FormGrid>
      </FormSection>
    </Section>
  )
}

export function MapaTeamSection({ m, edit, open }: { m: Mapa; edit?: boolean; open?: OpenDialog }) {
  const d = useData()
  const nm = names(d)
  return (
    <Section
      title="Tim Audit"
      actions={
        <>
          <Gap ids={['M4-8']} note="BRI to confirm that the BRD's Divisi HOA is the SOP's WHA before the label changes." />
          {edit && open && (
            <>
              <Button {...SMALL_SECONDARY} icon={<Icon name="trash" size={16} />} onPress={() => open({ k: 'teamRm' })}>
                Remove Anggota Tim Audit
              </Button>
              <Button {...SMALL_SECONDARY} icon={<Icon name="plus" size={16} />} onPress={() => open({ k: 'teamAdd' })}>
                Register Anggota Tim Audit
              </Button>
            </>
          )}
        </>
      }
    >
      <TeamCards
        list={(m.team ?? []).map((id) => {
          const unit = m.teamUnit?.[id]
          return {
            id,
            name: nm.user(id),
            jabatan: `${d.users.find((u) => u.id === id)?.jabatan ?? '-'}${
              unit ? ` · ${AREA_OPTIONS.find(([area]) => area === unit)?.[1] ?? unit}` : ''
            }`,
            controls: m.controls.filter((c) => c.auditor === id).length,
          }
        })}
      />
    </Section>
  )
}

export function MapaKindSection({
  m,
  edit,
  dr,
  type,
  open,
}: {
  m: Mapa
  edit?: boolean
  dr?: MapaDraft
  type?: string
  open?: OpenDialog
}) {
  const d = useData()
  const kind = `${m.kind}${m.adendumType ? ` (${m.adendumType})` : ''}`
  let body: ReactNode
  if (edit && dr) {
    body = (
      <>
        <FormSection title="Jenis dan versi" description="Jenis dan versi berubah otomatis saat adendum dibuat.">
          <FormGrid>
            <LockedValue label="Jenis MAPA">{kind}</LockedValue>
            <LockedValue label="Versi">{String(m.version)}</LockedValue>
            <FormField label="Tipe pengujian" required hint="DCP menambah milestone dan kontrol khusus DCP.">
              <EditSelect
                edit={edit}
                label="Tipe Pengujian"
                value={dr.get('tipePengujian')}
                options={['Non-DCP', 'DCP']}
                onChange={(v) => dr.set('tipePengujian', v)}
              />
            </FormField>
          </FormGrid>
        </FormSection>
        <FormSection title="Komponen ruang lingkup" description="Pekerjaan yang dicakup MAPA ini. Perubahan langsung tersimpan.">
          <ScopeComponents m={m} edit={edit} />
        </FormSection>
        <Callout>
          {type === 'mapaScope'
            ? 'Scope addendum: approval stops at the Manajer Audit.'
            : 'MAPA Awal and parameter addenda (jadwal, anggaran, tim): Manajer Audit, then Internal Audit Head. A scope-only addendum stops at MA.'}
        </Callout>
      </>
    )
  } else {
    body = (
      <>
        <FieldGrid fields={[{ label: 'Komponen Ruang Lingkup', full: true, value: <ScopeComponents m={m} edit={false} /> }]} />
        <ApprovalRoutes
          current={type ?? ''}
          routes={[
            { key: 'mapa', label: 'MAPA Awal and parameter addenda (jadwal, anggaran, tim)', wf: d.workflows.mapa },
            { key: 'mapaScope', label: 'Scope addendum', wf: d.workflows.mapaScope },
          ]}
        />
      </>
    )
  }
  return (
    <Section
      title="Jenis MAPA dan Adendum (tambahan BRD)"
      actions={
        m.status === 'Approved' && (
          <Button
            size="sm"
            icon={<Icon name="plus" size={16} />}
            onPress={() =>
              isKtaOrHoa(d)
                ? open?.({ k: 'adendum' })
                : toast({ tone: 'err', message: 'The addendum is made by KTA. Switch role.' })
            }
          >
            Buat Adendum
          </Button>
        )
      }
    >
      {body}
      {!!m.adendumTable?.length && (
        <>
          <SubHeading>Tabel perubahan adendum versi {m.version}</SubHeading>
          <FieldGrid
            fields={m.adendumTable.map((e) => ({
              label: e.item,
              full: true,
              value: `${e.sebelum || '-'} ke ${e.usulan} (${e.alasan})`,
            }))}
          />
        </>
      )}
      {(m.versions ?? []).length > 0 && (
        <>
          <SubHeading>Riwayat versi</SubHeading>
          <VersionHistory list={m.versions!} />
        </>
      )}
    </Section>
  )
}
