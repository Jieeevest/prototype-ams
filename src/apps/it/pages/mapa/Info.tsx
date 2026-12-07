import { DocLink } from '../../../../components/ui/Detail'
import { ChipList, InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, PeriodBar, breakSlashes } from '../../../../components/ui/Info'
import { StatusPill } from '../../../../components/ui/StatusPill'
import type { Mapa, PatProject } from '../../data/types'

export function MapaSummary({ m, project }: { m: Mapa; project?: PatProject }) {
  const controls = m.controls.filter((c) => c.inScope).length
  const objects = m.objects.filter((o) => o.inScope).length
  const first = m.schedule[0]
  const last = m.schedule[m.schedule.length - 1]
  const sources = m.sources.split(/,\s*/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean)
  return (
    <div className="flex flex-col gap-4 font-sans">
      <InfoTiles>
        <InfoTile
          icon="file"
          label="Nomor MAPA"
          value={<span className="font-sans tabular-nums">{breakSlashes(m.nomor)}</span>}
          sub={<StatusPill label={m.status} size="sm" />}
        />
        <InfoTile
          icon="nv-plan"
          label="Project MAPA"
          value={project ? <DocLink href={`/it/pat/${project.pat}`}>{breakSlashes(project.nomor)}</DocLink> : '-'}
          sub={project?.name ?? 'From the PAT'}
        />
        <InfoTile icon="workflow" label="Metode" value={m.method} sub={`PAT ${m.year}`} />
        <InfoTile icon="shield" label="Scope" value={`${objects} objek`} sub={`${controls} controls in scope`} />
      </InfoTiles>
      <InfoPair>
        <InfoGroup label="Penanggung jawab">
          <PeopleList
            list={[
              { name: m.ma, role: 'Manajer Audit' },
              { name: m.kta, role: m.kta === m.ktaInisiator ? 'KTA Inisiator, Ketua Tim Audit' : 'Ketua Tim Audit' },
              ...(m.kta === m.ktaInisiator ? [] : [{ name: m.ktaInisiator, role: 'KTA Inisiator' }]),
            ].filter((p) => p.name)}
          />
        </InfoGroup>
        <InfoGroup label="Periode audit">
          <PeriodBar
            start={first?.start || undefined}
            end={last?.end || undefined}
            unset="Set by the schedule in the Tim dan Jadwal step."
          />
        </InfoGroup>
      </InfoPair>
      <InfoPair>
        <InfoNote icon="book" label="Latar belakang">{m.background || '-'}</InfoNote>
        <InfoNote icon="flag" label="Tujuan">{m.objectives || '-'}</InfoNote>
      </InfoPair>
      {sources.length > 0 && <InfoGroup label="Sumber informasi"><ChipList icon="link" items={sources} /></InfoGroup>}
    </div>
  )
}
