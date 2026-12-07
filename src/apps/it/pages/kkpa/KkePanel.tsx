import { useState } from 'react'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { CheckboxField } from '../../../../components/ui/CheckboxField'
import { DataTable } from '../../../../components/ui/DataTable'
import { DocLink, MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { FlowSteps } from '../../../../components/ui/Doc'
import { EditSelect } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { InfoTile, InfoTiles } from '../../../../components/ui/Info'
import { Callout, Section } from '../../../../components/ui/Panels'
import { Parts } from '../../../../components/ui/Parts'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { nameOf } from '../../../../lib/records'
import { pushHistory } from '../../../../lib/workflow'
import { store, useData } from '../../data'
import {
  addAttribute,
  asList,
  blankFinding,
  emptySheet,
  kkeStatus,
  kkpaRecords,
  reportError,
  setAttributeOutOfScope,
  sheetConclusion,
  sheetCounts,
  toeConclusion,
  toeNeeded,
  updateKke,
  type Attr,
  type ControlRef,
  type Kke,
  type KkpaRecord,
} from './model'
import { SheetPanel, conclusionPill } from './SheetPanel'

function createFinding(kkpa: KkpaRecord, kke: Kke, source: string, controlName: string) {
  let id = ''
  store.update((d) => {
    const rec = kkpaRecords(d).find((k) => k.id === kkpa.id)
    const target = rec?.kkes.find((k) => k.ctl === kke.ctl)
    const mapa = d.mapa.find((m) => m.id === rec?.mapa)
    if (!rec || !target || !mapa) return
    const seq = String(d.kkpt.filter((k) => k.year === mapa.year).length + 1).padStart(3, '0')
    id = `KKPT-IT-${mapa.year}-${seq}`
    const finding = blankFinding({
      id,
      nomor: `KKPT/IT/${mapa.year}/${seq}`,
      kkpa: rec.id,
      mapa: mapa.id,
      ctl: target.ctl,
      source,
      year: mapa.year,
      auditor: rec.auditor,
      kta: rec.kta,
      byKta: rec.byKta,
      owner: mapa.controls.find((c) => c.id === target.ctl)?.owner ?? '-',
      counts: sheetCounts(source === 'TOD' ? [target.tod] : target.toe),
    })
    pushHistory(d, finding, 'Create KKPT', `Dari ${rec.nomor}, ${target.ctl} ${source}`)
    d.kkpt.push(finding)
    target.kkpt = { ...target.kkpt, [source === 'TOD' ? 'tod' : 'toe']: finding.id }
    pushHistory(d, rec, 'Create KKPT', `${finding.nomor}: ${target.ctl} ${source}`)
  })
  toast({ tone: 'ok', message: `KKPT created for ${controlName}. Open it from the KKPT list to develop the finding.` })
  return id
}

type KkeDialog = null | 'attr' | 'toe' | { out: Attr }

export function KkePanel({ kkpa, kke, ctl, edit }: { kkpa: KkpaRecord; kke: Kke; ctl: ControlRef; edit: boolean }) {
  const d = useData()
  const [dialog, setDialog] = useState<KkeDialog>(null)
  const settings = d.kkpaSettings
  const risks = d.risks.filter((r) => asList<string>(r.controls).includes(kke.ctl))
  const tod = sheetConclusion(kke.tod, kke.attrs)
  const needed = toeNeeded(kke, ctl, settings)
  const toe = toeConclusion(kke.toe, kke.attrs)
  const findingCell = (source: 'TOD' | 'TOE') => {
    const id = source === 'TOD' ? kke.kkpt?.tod : kke.kkpt?.toe
    const finding = id && d.kkpt.find((k) => k.id === id)
    return finding
      ? <DocLink href={`/it/kkpt/${finding.id}`}>{finding.nomor}</DocLink>
      : edit && (
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon name="plus" size={16} />}
          onPress={() => createFinding(kkpa, kke, source, String(ctl.name ?? kke.ctl))}
        >
          Create KKPT
        </Button>
      )
  }
  const hasToe = kke.toe.length > 0
  const flow = sheetCounts(hasToe ? kke.toe : [kke.tod])
  return (
    <>
      <InfoTiles>
        <InfoTile
          icon="nv-test"
          label="TOD"
          value={tod ?? 'Belum'}
          sub={kke.kkpt?.tod ? 'KKPT dibuat' : 'Test of design'}
        />
        <InfoTile
          icon="flag"
          label="TOE diperlukan"
          value={needed === undefined ? 'Belum diputuskan' : needed ? 'Ya' : 'Tidak'}
          sub={settings.toeGate === 'SOP' ? 'SOP Modul 4 setting' : 'Diskresi auditor'}
        />
        <InfoTile
          icon="nv-test"
          label="TOE"
          value={needed ? toe ?? 'Belum' : '-'}
          sub={needed ? `${kke.toe.length} lokasi` : 'Not needed'}
        />
        <InfoTile icon="okc" label="Status KKE" value={kkeStatus(kke, kkpa.status)} sub={`Risiko ${kke.level} (ilustrasi)`} />
      </InfoTiles>
      <FlowSteps
        steps={[
          { label: hasToe ? 'Populasi TOE' : 'Populasi TOD', value: flow.population },
          { label: 'Diuji', value: flow.tested },
          { label: 'Gagal', value: flow.failed, tone: flow.failed ? 'bad' : 'ok' },
        ]}
      />
      <Parts
        label={kke.ctl}
        states={{
          'Pengujian rancangan': tod === 'Non-efektif' && !kke.kkpt?.tod ? 'warn' : tod ? 'done' : undefined,
          'Pengujian efektivitas': toe === 'Non-efektif' && !kke.kkpt?.toe ? 'warn' : toe ? 'done' : undefined,
        }}
      >
        <Section title={`${String(ctl.name ?? kke.ctl)} · ${kke.ctl}`}>
          <FieldGrid
            columns="auto"
            fields={[
              { label: 'Frekuensi', value: String(ctl.freq ?? '-') },
              { label: 'Sifat', value: String(ctl.nature ?? '-') },
              { label: 'Kontrol kunci', value: String(ctl.key ?? '-') },
              { label: 'Tingkat risiko (ilustrasi)', value: kke.level },
              { label: 'Status KKE', value: <StatusPill label={kkeStatus(kke, kkpa.status)} size="sm" /> },
              { label: 'Deskripsi', full: true, value: String(ctl.desc ?? '-') },
              { label: 'Program audit', full: true, value: String(ctl.program || '-') },
            ]}
          />
        </Section>
        <Section
          title="Atribut kontrol"
          actions={edit && (
            <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('attr')}>
              Add attribute
            </Button>
          )}
        >
          <DataTable
            label="Atribut kontrol"
            rowKey={(a) => a.id}
            rows={kke.attrs}
            empty="MD Kontrol has no attribute for this control. Add one."
            columns={[
              { id: 'i', header: 'No', cell: (a) => <b>{a.id}</b> },
              {
                id: 'd',
                header: 'Atribut',
                isRowHeader: true,
                cell: (a) => <>{a.desc}{a.added && <MutedText>{' '}· ditambahkan auditor</MutedText>}</>,
              },
              {
                id: 's',
                header: 'Ruang lingkup',
                cell: (a) => a.inScope
                  ? <StatusPill label="In Scope" tone="blue" size="sm" />
                  : (
                    <>
                      <StatusPill label="Out of Scope" tone="grey" size="sm" />
                      {' '}
                      <MutedText>{a.outReason}</MutedText>
                    </>
                  ),
              },
              {
                id: 'x',
                header: '',
                align: 'end',
                cell: (a) => edit && a.inScope && (
                  <Button variant="ghost" size="sm" onPress={() => setDialog({ out: a })}>Out of scope</Button>
                ),
              },
            ]}
          />
        </Section>
        <Section title="Pengujian rancangan (TOD)" actions={tod === 'Non-efektif' && findingCell('TOD')}>
          <SheetPanel kkpa={kkpa} kke={kke} which="tod" ctl={ctl} settings={settings} edit={edit} />
        </Section>
        <Section title="Perlu pengujian operasi (TOE)?">
          {settings.toeGate === 'SOP'
            ? (
              <Callout tone="warn">
                SOP Modul 4 setting: TOE covers a key control whose design test is Efektif. This control: key{' '}
                {String(ctl.key ?? '-')}
                , TOD{' '}
                {tod ?? 'not concluded'}
                , so TOE is{' '}
                {needed ? 'needed' : 'not needed'}
                .{' '}
                <Gap ids="8KKPA-2" />
              </Callout>
            )
            : (
              <>
                <Callout>
                  BRD: the auditor reads the inherent risk and decides whether TOE is needed.{' '}
                  <Gap ids="8KKPA-2" />
                </Callout>
                <DataTable
                  label="Risiko kontrol"
                  rowKey={(r) => r.id}
                  rows={risks}
                  columns={[
                    {
                      id: 'r',
                      header: 'Risiko',
                      isRowHeader: true,
                      cell: (r) => <><b>{String(r.name)}</b>{' '}<MutedText>{r.id}</MutedText></>,
                    },
                    {
                      id: 'i',
                      header: 'Inherent',
                      cell: (r) => `${String(r.inherentRisk ?? '-')} (${String(r.inhLikelihood ?? '-')} · ${String(
                        r.inhImpact ?? '-',
                      )})`,
                    },
                    { id: 's', header: 'Residual', cell: (r) => String(r.residualRisk ?? '-') },
                  ]}
                />
                <FieldGrid
                  columns="auto"
                  fields={[
                    {
                      label: 'TOE diperlukan',
                      value: (
                        <EditSelect
                          edit={edit}
                          label="TOE diperlukan"
                          value={kke.toeDecision === undefined ? undefined : kke.toeDecision.needed ? 'Ya' : 'Tidak'}
                          options={['Ya', 'Tidak']}
                          onChange={(v) => reportError(
                            updateKke(
                              kkpa.id,
                              kke.ctl,
                              'TOE decision',
                              (k) => ({ ...k, toeDecision: { needed: v === 'Ya', note: k.toeDecision?.note ?? '' } }),
                              v,
                            ),
                          )}
                        />
                      ),
                    },
                    { label: 'Catatan diskresi auditor', full: true, value: <DiscretionNote kkpa={kkpa} kke={kke} edit={edit} /> },
                  ]}
                />
              </>
            )}
        </Section>
        {needed && (
          <Section
            title="Pengujian efektivitas operasi (TOE)"
            actions={<>
              {toe === 'Non-efektif' && findingCell('TOE')}{edit && (
                <Button variant="secondary" size="sm" icon={<Icon name="plus" size={16} />} onPress={() => setDialog('toe')}>
                  Lokasi sampel
                </Button>
              )}
            </>}
          >
            <FieldGrid columns="auto" fields={[{ label: 'Hasil akhir pengujian efektivitas operasi', value: conclusionPill(toe) }]} />
            {!kke.toe.length && (
              <MutedText>No location yet. Pick the units the samples come from; each gets its own sheet.</MutedText>
            )}
            {kke.toe.map((sheet, i) => (
              <Section key={sheet.unit} title={`Lokasi: ${nameOf(d, 'unitKerja')(sheet.unit)}`}>
                <SheetPanel kkpa={kkpa} kke={kke} which={i} ctl={ctl} settings={settings} edit={edit} />
              </Section>
            ))}
          </Section>
        )}
      </Parts>
      {dialog === 'attr' && (
        <ReasonDialog
          title="Add attribute"
          label="Deskripsi atribut"
          onClose={() => setDialog(null)}
          onSave={(desc) => updateKke(kkpa.id, kke.ctl, 'Add attribute', (k) => ({ ...k, attrs: addAttribute(k.attrs, desc) }), desc)}
        />
      )}
      {dialog && typeof dialog == 'object' && (
        <ReasonDialog
          title={`Out of scope · ${dialog.out.id}`}
          label="Alasan out of scope"
          onClose={() => setDialog(null)}
          onSave={(reason) => updateKke(
            kkpa.id,
            kke.ctl,
            'Attribute out of scope',
            (k) => ({ ...k, attrs: setAttributeOutOfScope(k.attrs, dialog.out.id, reason) }),
            `${dialog.out.id}: ${reason}`,
          )}
        />
      )}
      {dialog === 'toe' && <ToeLocationsDialog kkpa={kkpa} kke={kke} units={asList<string>(ctl.units)} onClose={() => setDialog(null)} />}
    </>
  )
}

function DiscretionNote({ kkpa, kke, edit }: { kkpa: KkpaRecord; kke: Kke; edit: boolean }) {
  const [note, setNote] = useState(kke.toeDecision?.note ?? '')
  if (!edit) return <>{kke.toeDecision?.note || '-'}</>
  if (!kke.toeDecision) return <MutedText>Decide first, then write the note.</MutedText>
  const changed = note !== (kke.toeDecision?.note ?? '')
  return (
    <>
      <TextField label="Catatan diskresi auditor" labelHidden rows={2} value={note} onChange={setNote} />
      {changed && kke.toeDecision && (
        <Button
          variant="secondary"
          size="sm"
          onPress={() => updateKke(kkpa.id, kke.ctl, 'TOE note', (k) => ({
            ...k,
            toeDecision: k.toeDecision && { ...k.toeDecision, note },
          }))}
        >
          Save note
        </Button>
      )}
    </>
  )
}

function ToeLocationsDialog({ kkpa, kke, units, onClose }: { kkpa: KkpaRecord; kke: Kke; units: string[]; onClose: () => void }) {
  const unitName = nameOf(useData(), 'unitKerja')
  const [picked, setPicked] = useState(kke.toe.map((s) => s.unit ?? ''))
  return (
    <Dialog
      isOpen
      title="Lokasi pengambilan sampel"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!picked.length}
            onPress={() => {
              updateKke(
                kkpa.id,
                kke.ctl,
                'Generate KK Pengujian ToE',
                (k) => ({ ...k, toe: picked.map((unit) => k.toe.find((s) => s.unit === unit) ?? emptySheet(unit)) }),
                picked.join(', '),
              )
              close()
            }}
          >
            Generate TOE sheets
          </Button>
        </>
      )}
    >
      <CheckboxField label="Unit kerja" items={units.map((u) => ({ id: u, label: unitName(u) }))} value={picked} onChange={setPicked} />
      <MutedText>A location already tested keeps its sheet; one taken off loses it.</MutedText>
    </Dialog>
  )
}

function ReasonDialog({
  title,
  label,
  onSave,
  onClose,
}: {
  title: string
  label: string
  onSave: (text: string) => string | undefined
  onClose: () => void
}) {
  const [text, setText] = useState('')
  return (
    <Dialog
      isOpen
      title={title}
      isDismissable={!text}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!text.trim()}
            onPress={() => {
              const error = onSave(text.trim())
              if (error) return toast({ tone: 'err', message: error })
              close()
            }}
          >
            Save
          </Button>
        </>
      )}
    >
      <TextField label={label} isRequired rows={3} value={text} onChange={setText} autoFocus />
    </Dialog>
  )
}
