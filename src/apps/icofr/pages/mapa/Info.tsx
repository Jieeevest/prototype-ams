import { useState } from 'react'
import type { Key } from 'react-aria-components'
import { CoverageMatrix, TeamLeads, TeamRoster } from '../../../../components/plan/TeamPlan'
import { Gap } from '../../../../components/review/Annotations'
import { Avatar } from '../../../../components/ui/Avatar'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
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
import { formatDate } from '../../../../lib/format'
import { currentRole } from '../../../../lib/store'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import type { Mapa } from '../../data/types'
import { SubHeading } from '../../fieldwork'
import { controlLineage, ktaNames, ktasOf, names, needsInisiator } from '../../lookups'
import { ProjectScoping, projectOfMapa } from '../../project'
import { AREA_OPTIONS, PeoplePicker, SMALL_SECONDARY, Tracked, updateMapa, type MapaDraft, type OpenDialog } from './common'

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
        <InfoTile icon="nv-log" label="Jenis MAPA" value={f.kind} sub={`Versi ${f.version}, ${f.tipe}`} />
        <InfoTile
          icon="shield"
          label="Scope"
          value={`${f.scs} sub-cycles`}
          sub={`${f.bps} business processes, ${f.controls} controls`}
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

export function MapaInfoSection({ m, edit, dr }: { m: Mapa; edit?: boolean; dr?: MapaDraft }) {
  const d = useData()
  const nm = names(d)
  const pat = d.pat.find((p) => p.id === m.pat)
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
  const usersOf = (role: string): Array<[string, string]> => d.users.filter((u) => u.role === role).map((u) => [u.id, u.name])
  return (
    <Section title="Memorandum Analisis Perencanaan Audit Information">
      <FieldGrid
        columns="auto"
        fields={[
          { label: 'Nomor MAPA', value: Tracked(m.nomor) },
          pat
            ? { label: 'Nomor PAT', value: <DocLink href={`/icofr/pat/${pat.id}`}>{pat.nomor}</DocLink> }
            : { label: 'Dasar penugasan', value: projectOfMapa(d, m.id)?.dasar?.nomor ?? '-' },
          { label: 'Jenis MAPA', value: `${m.kind}${m.adendumType ? ` (${m.adendumType})` : ''}` },
          { label: 'Versi', value: String(m.version) },
        ]}
      />
      <FormSection title="Identitas">
        <FormGrid>
          <FormField label="Nama project" required>
            <EditText edit={edit} label="Nama project" value={dr.get('name')} onChange={(v) => dr.set('name', v)} />
          </FormField>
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
      <FormSection title="Penanggung jawab">
        <FormGrid>
          <FormField label="Manajer Audit (MA)" required>
            <EditSelect edit={edit} label="Nama MA" value={dr.get('ma')} options={usersOf('MA')} onChange={(v) => dr.set('ma', v)} view={nm.user(m.ma)} />
          </FormField>
          {ktas.length > 1 ? (
            <FormField label="KTA Inisiator" required hint="Dipilih dari KTA di bawah; menyusun dan mengajukan MAPA.">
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
          <FormField label="Ketua Tim Audit (KTA)" required full hint="Satu atau lebih KTA.">
            <PeoplePicker roles={['KTA']} noun="KTA" value={ktas} badge={ktas.length > 1 ? { id: initNow, label: 'Inisiator' } : undefined} onChange={setKtas} />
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
      <FormSection title="Uraian penugasan">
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
  const user = (id: string) => d.users.find((u) => u.id === id)
  const ktas = ktasOf(m)
  const initiator = ktas.length > 1 ? m.ktaInisiator : undefined
  const team = m.team ?? []
  const remove = (id: string) =>
    updateMapa(m.id, (rec, data) => {
      rec.team = (rec.team ?? []).filter((x) => x !== id)
      pushHistory(data, rec, 'Remove Anggota Tim Audit', names(data).user(id))
    })
  return (
    <Section
      title="Tim Audit"
      actions={
        <>
          <Gap ids={['M4-8']} note="BRI to confirm that the BRD's Divisi HOA is the SOP's WHA before the label changes." />
          <Gap
            ids={['BRD-MAPA-1']}
            note="Design decision: Manning Analysis (BRD MAPA item q) is done outside the system. The MAPA records the resulting team only. PAT keeps its Manning Analysis."
          />
          {edit && open && (
            <Button {...SMALL_SECONDARY} icon={<Icon name="plus" size={16} />} onPress={() => open({ k: 'teamAdd' })}>
              Register Anggota Tim Audit
            </Button>
          )}
        </>
      }
    >
      <SubHeading>Penanggung jawab</SubHeading>
      <TeamLeads
        list={[
          { id: 'ma', role: 'Manajer Audit (MA)', name: m.ma ? nm.user(m.ma) : 'Belum dipilih', jabatan: m.ma ? user(m.ma)?.jabatan : undefined },
          ...ktas.map((id) => ({ id, role: 'Ketua Tim Audit (KTA)', name: nm.user(id), jabatan: user(id)?.jabatan, tag: id === initiator ? 'Inisiator' : undefined })),
        ]}
      />
      <TeamRoster
        showUnit
        assigned={m.controls.filter((c) => c.auditor).length}
        total={m.controls.length}
        empty={`Belum ada anggota tim.${edit ? ' Tambahkan lewat Register Anggota Tim Audit.' : ''}`}
        list={team.map((id) => {
          const unit = m.teamUnit?.[id]
          return {
            id,
            name: nm.user(id),
            jabatan: user(id)?.jabatan,
            unit: unit ? (AREA_OPTIONS.find(([area]) => area === unit)?.[1] ?? unit) : undefined,
            controls: m.controls.filter((c) => c.auditor === id).length,
          }
        })}
        actions={
          edit
            ? (e) => [
                {
                  id: 'rm',
                  label: 'Remove from team',
                  danger: true,
                  disabledReason: e.controls ? 'Still assigned to a control. Reassign it first.' : undefined,
                  onAction: () => remove(e.id),
                },
              ]
            : undefined
        }
      />
    </Section>
  )
}

export function MapaAssignmentSection({ m, edit, open }: { m: Mapa; edit?: boolean; open?: OpenDialog }) {
  const d = useData()
  const nm = names(d)
  const [picked, setPicked] = useState<Key[]>([])
  const rows = m.controls
    .filter((c) => c.scope === 'In Scope')
    .map((c) => {
      const lineage = controlLineage(d, c.ctl)
      return { id: c.ctl, name: d.controls.find((x) => x.id === c.ctl)?.name ?? '', sc: lineage.sc?.name ?? '-', auditor: c.auditor }
    })
  const canAssign = !!edit && !!open && ['KTA', 'HOA'].includes(currentRole(d))
  return (
    <Section title="Penugasan">
      {rows.length > 0 && (
        <CoverageMatrix
          rows={rows.filter((r) => r.auditor).map((r) => ({ group: r.sc, auditor: nm.user(r.auditor) }))}
          groupLabel="Sub-cycle"
          label="Controls per sub-cycle and auditor"
        />
      )}
      <DataTable
        label="Penugasan kontrol"
        rows={rows}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.id} ${r.name} ${r.sc} ${nm.user(r.auditor)}`}
        searchLabel="Search controls"
        noun={['control', 'controls']}
        empty="Belum ada kontrol in scope. Tambahkan di langkah Kontrol."
        selection={canAssign ? { selected: picked, onChange: setPicked } : undefined}
        bulk={(keys) => (
          <Button
            {...SMALL_SECONDARY}
            icon={<Icon name="users" size={16} />}
            onPress={() => {
              open?.({ k: 'ctlAssign', ids: keys.map(String) })
              setPicked([])
            }}
          >
            Assign auditor
          </Button>
        )}
        columns={[
          { id: 'id', header: 'Kode', nowrap: true, cell: (r) => r.id, sortValue: (r) => r.id },
          { id: 'name', header: 'Nama kontrol', cell: (r) => r.name },
          { id: 'sc', header: 'Sub-cycle', cell: (r) => r.sc, sortValue: (r) => r.sc },
          {
            id: 'auditor',
            header: 'Auditor',
            sortValue: (r) => nm.user(r.auditor),
            cell: (r) =>
              r.auditor ? (
                <span className="inline-flex items-center gap-2">
                  <Avatar name={nm.user(r.auditor)} size="sm" />
                  {nm.user(r.auditor)}
                </span>
              ) : (
                <StatusPill label="Belum ditugaskan" tone="amber" size="sm" />
              ),
          },
        ]}
      />
    </Section>
  )
}

export function AdendumTable({ rows }: { rows: NonNullable<Mapa['adendumTable']> }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full border-collapse font-sans text-14 leading-[20px]">
        <thead>
          <tr className="bg-canvas">
            {['Yang diubah', 'Sebelumnya', 'Usulan perubahan', 'Alasan'].map((h) => (
              <th key={h} scope="col" className="py-2 px-3 text-start text-12 font-medium text-gray-700 border-b border-line">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.item} className="border-b border-line last:border-b-0 align-top">
              <th scope="row" className="py-2 px-3 text-start font-semibold text-ink">
                {r.item}
              </th>
              <td className="py-2 px-3 text-gray-700">{r.sebelum || '-'}</td>
              <td className="py-2 px-3 text-ink">{r.usulan}</td>
              <td className="py-2 px-3 text-gray-700">{r.alasan}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function MapaVersionSection({ m }: { m: Mapa }) {
  if (!m.adendumTable?.length && !(m.versions ?? []).length) return null
  return (
    <Section title="Riwayat versi">
      {!!m.adendumTable?.length && (
        <>
          <SubHeading>
            Perubahan di versi {m.version}
            {m.adendumType ? ` (adendum ${m.adendumType.toLowerCase()})` : ''}
          </SubHeading>
          <AdendumTable rows={m.adendumTable} />
        </>
      )}
      {(m.versions ?? []).length > 0 && (
        <>
          <SubHeading>Versi sebelumnya</SubHeading>
          <VersionHistory list={m.versions!} />
        </>
      )}
    </Section>
  )
}
