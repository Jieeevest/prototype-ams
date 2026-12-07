import type { ReactNode } from 'react'
import { Gap, ProposalNote } from '../../../../components/review/Annotations'
import { BudgetSummary } from '../../../../components/plan/Budget'
import { Button } from '../../../../components/ui/Button'
import { DocLink, LinkList, MutedText } from '../../../../components/ui/Detail'
import { FlowSteps } from '../../../../components/ui/Doc'
import { EditText } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { InfoGroup, InfoNote, InfoPair, InfoTile, InfoTiles, PeopleList, breakSlashes } from '../../../../components/ui/Info'
import { Callout, Section } from '../../../../components/ui/Panels'
import { OptionalParts, Parts } from '../../../../components/ui/Parts'
import { StatusPill } from '../../../../components/ui/StatusPill'
import type { Kkpa, Lha, Mapa } from '../../data/types'
import type { RatedKkpt } from '../../lookups'
import type { FindingSummary } from './model'

export interface LhaDraft {
  get: (key: string, fallback?: string | number) => string
  set: (key: string, value: unknown) => void
}

export function LhaInfoSection({
  lha,
  mapa,
  kkpas,
  kkpts,
  summary,
  edit,
  onRealisasi,
}: {
  lha: Lha
  mapa?: Mapa
  kkpas: Kkpa[]
  kkpts: RatedKkpt[]
  summary: FindingSummary
  edit: boolean
  onRealisasi: () => void
}) {
  const controls = mapa?.controls.filter((c) => c.inScope).length ?? 0
  return (
    <>
      <Section title="Informasi LHA">
        <div className="flex flex-col gap-4 font-sans">
          <InfoTiles>
            <InfoTile
              icon="file"
              label="Nomor LHA"
              value={<span className="font-sans tabular-nums">{breakSlashes(lha.nomor)}</span>}
              sub={<StatusPill label={lha.status} size="sm" />}
            />
            <InfoTile
              icon="nv-memo"
              label="MAPA"
              value={mapa ? <DocLink href={`/it/mapa/${mapa.id}`}>{breakSlashes(mapa.nomor)}</DocLink> : lha.mapa}
              sub={mapa?.name}
            />
            <InfoTile
              icon="nv-finding"
              label="Temuan"
              value={`${kkpts.length} temuan`}
              sub={`Approved: ${summary.major} Major · ${summary.moderate} Moderate · ${summary.minor} Minor · ${summary.repeat} berulang`}
            />
            <InfoTile
              icon="clock"
              label="Batas waktu RPM"
              value={summary.rpmDeadline ?? '-'}
              sub={lha.sent ? `Dikirim ${lha.sent.at}` : 'Not sent yet'}
            />
          </InfoTiles>
          <InfoPair>
            <InfoGroup label="Dari pengujian ke temuan">
              <FlowSteps
                steps={[
                  { label: 'Kontrol', value: controls },
                  { label: 'KKPA', value: kkpas.length },
                  { label: 'Temuan', value: kkpts.length, tone: kkpts.length ? 'bad' : 'ok' },
                  { label: 'Major', value: summary.major, tone: summary.major ? 'bad' : 'ok' },
                ]}
              />
            </InfoGroup>
            <InfoGroup label="Tim audit">
              <PeopleList
                list={
                  mapa
                    ? [
                        { name: mapa.ma, role: 'Manajer Audit' },
                        { name: mapa.kta, role: 'Ketua Tim Audit' },
                        ...mapa.atas.map((a) => ({ name: a, role: 'Anggota Tim Audit' })),
                      ].filter((p) => p.name)
                    : [{ name: lha.kta, role: 'Ketua Tim Audit' }]
                }
              />
            </InfoGroup>
          </InfoPair>
        </div>
      </Section>
      <Parts label="Informasi dan Anggaran">
        <Section title="Kesiapan dokumen">
          <LinkList
            empty="The MAPA has no KKPA."
            rows={[
              ...kkpas.map((k) => ({ x: k, icon: 'nv-test', href: `/it/kkpa/${k.id}` })),
              ...kkpts.map((k) => ({ x: k, icon: 'nv-finding', href: `/it/kkpt/${k.id}` })),
            ].map(({ x, icon, href }) => ({
              key: x.id,
              icon,
              id: x.nomor,
              title: x.name || '(belum diberi judul)',
              side: <StatusPill label={x.status} size="sm" />,
              href,
              tone: x.status === 'Approved' ? 'ok' : undefined,
            }))}
          />
          <MutedText>Every KKPA and KKPT of the MAPA must be Approved before the LHA goes for approval.</MutedText>
        </Section>
        <Section
          title="Realisasi anggaran"
          actions={
            edit && (
              <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={onRealisasi}>
                Realisasi
              </Button>
            )
          }
        >
          <BudgetSummary
            rencana={mapa?.budget ?? []}
            realisasi={lha.realisasi.map((r) => ({
              tipe: r.tipe,
              jumlah: r.jumlah,
              tanggal: r.tanggal,
              catatan: r.catatan,
            }))}
            empty={<MutedText>No budget in the MAPA.</MutedText>}
          />
          <ProposalNote>The BRD records the spending when the report is compiled. <Gap ids="8LHA-8" /></ProposalNote>
        </Section>
      </Parts>
    </>
  )
}

export function LhaSuratSection({ edit, draft, refill }: { edit: boolean; draft: LhaDraft; refill: ReactNode }) {
  return (
    <Section title="Surat Hasil Audit" actions={refill}>
      <FieldGrid
        columns="auto"
        fields={[
          {
            label: 'Tempat',
            value: <EditText edit={edit} label="Tempat" value={draft.get('place', '')} onChange={(v) => draft.set('place', v)} />,
          },
          {
            label: 'Tanggal terbit',
            value: (
              <EditText
                edit={edit}
                label="Tanggal terbit"
                type="date"
                value={draft.get('issued', '')}
                onChange={(v) => draft.set('issued', v)}
              />
            ),
          },
          {
            label: 'Isi surat',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Isi surat"
                rows={12}
                value={draft.get('surat', '')}
                onChange={(v) => draft.set('surat', v)}
              />
            ),
          },
          {
            label: 'Rekognisi atau apresiasi',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Rekognisi"
                rows={2}
                value={draft.get('recognition', '')}
                onChange={(v) => draft.set('recognition', v)}
              />
            ),
          },
        ]}
      />
      <MutedText>
        The text starts from the MAPA and its approved findings; Refill from data writes it again from the current data, replacing edits.
      </MutedText>
      <ProposalNote>
        The audit rating per recipient is not shown: the BRD rating contradicts SOP Modul 4, and BRI has not ruled.{' '}
        <Gap ids="8LHA-13" />
      </ProposalNote>
    </Section>
  )
}

export function LhaSummarySection({ edit, draft, refill }: { edit: boolean; draft: LhaDraft; refill: ReactNode }) {
  return (
    <Section title="Ringkasan Eksekutif" actions={refill}>
      <FieldGrid
        columns="auto"
        fields={[
          {
            label: 'Ringkasan',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Ringkasan"
                rows={10}
                value={draft.get('summary', '')}
                onChange={(v) => draft.set('summary', v)}
              />
            ),
          },
          {
            label: 'Kesimpulan pengujian atas ruang lingkup penugasan',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Kesimpulan"
                rows={3}
                value={draft.get('conclusion', '')}
                onChange={(v) => draft.set('conclusion', v)}
              />
            ),
          },
        ]}
      />
    </Section>
  )
}

export function LhaFindingsSection({ kkpts }: { kkpts: RatedKkpt[] }) {
  return (
    <>
      {!kkpts.length && <MutedText>The MAPA has no finding.</MutedText>}
      {kkpts.length > 0 && (
        <OptionalParts label="Rincian Temuan">
          {kkpts.map((k) => (
            <Section
              key={k.id}
              title={`${k.nomor} · ${k.name || '(belum diberi judul)'}`}
              actions={<DocLink href={`/it/kkpt/${k.id}`}>Lihat KKPT</DocLink>}
            >
              <div className="flex flex-col gap-4 font-sans">
                <InfoTiles>
                  <InfoTile
                    icon="alert"
                    label="Kategori"
                    value={k.category ?? '-'}
                    sub={k.repeat ? 'Temuan berulang' : 'First time'}
                  />
                  <InfoTile icon="nv-test" label="Kontrol" value={k.ctl} sub={k.owner} />
                  <InfoTile
                    icon="nv-action"
                    label="Rekomendasi"
                    value={`${k.recs.length}`}
                    sub={`${k.recs.reduce((sum, r) => sum + r.actionPlans.length, 0)} action plan`}
                  />
                  <InfoTile icon="okc" label="Status KKPT" value={k.status} />
                </InfoTiles>
                <InfoPair>
                  <InfoNote icon="alert" label="Kondisi">{k.condition || '-'}</InfoNote>
                  <InfoNote icon="book" label="Kriteria">{k.criteria || '-'}</InfoNote>
                </InfoPair>
                <InfoNote icon="info" label="Penyebab">
                  {`${k.cause.filter(Boolean).join(' › ') || '-'}${k.causeNarrative ? `. ${k.causeNarrative}` : ''}`}
                </InfoNote>
                <InfoGroup label="Rekomendasi">
                  <LinkList
                    empty="No recommendation."
                    rows={k.recs.map((r) => ({
                      key: r.id,
                      icon: 'nv-action',
                      id: r.id,
                      title: r.title,
                      meta: [`${r.actionPlans.length} action plan`],
                    }))}
                  />
                </InfoGroup>
              </div>
            </Section>
          ))}
        </OptionalParts>
      )}
    </>
  )
}

export function LhaSendSection({ lha, canSend, onSend }: { lha: Lha; canSend: boolean; onSend: () => void }) {
  return (
    <Section
      title="Kirim LHA"
      actions={
        lha.status === 'Approved' &&
        !lha.sent &&
        canSend && (
          <Button icon={<Icon name="send" size={16} />} onPress={onSend}>Send LHA</Button>
        )
      }
    >
      {lha.sent ? (
        <Callout tone="ok">
          Sent through Digital Office as {lha.sent.letterNo} on {lha.sent.at} to {lha.sent.to.join(', ')}.
        </Callout>
      ) : (
        <MutedText>
          {lha.status === 'Approved'
            ? 'The KTA sends the LHA to the control owners through Digital Office (simulated).'
            : 'The LHA is sent once the KAI approves it.'}
        </MutedText>
      )}
    </Section>
  )
}
