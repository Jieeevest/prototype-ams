import { useState } from 'react'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { MutedText } from '../../../../components/ui/Detail'
import { EditSelect, EditText } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { Meta } from '../../../../components/ui/Tag'
import { toast } from '../../../../components/ui/Toast'
import type { KkpaSettings } from '../../data/types'
import {
  SAMPLING_TECHNIQUES,
  TECHNIQUES,
  pickSamples,
  recordResult,
  sheetConclusion,
  sheetSampleSize,
  updateKke,
  type Conclusion,
  type ControlRef,
  type Kke,
  type KkpaRecord,
  type Sheet,
  type SheetKind,
} from './model'

export const conclusionPill = (conclusion: Conclusion) =>
  conclusion
    ? <StatusPill label={conclusion} tone={conclusion === 'Efektif' ? 'green' : 'red'} size="sm" />
    : <Meta>No conclusion yet</Meta>

export function SheetPanel({
  kkpa,
  kke,
  which,
  ctl,
  settings,
  edit,
}: {
  kkpa: KkpaRecord
  kke: Kke
  which: 'tod' | number
  ctl: ControlRef
  settings: KkpaSettings
  edit: boolean
}) {
  const kind: SheetKind = which === 'tod' ? 'tod' : 'toe'
  const sheet = which === 'tod' ? kke.tod : kke.toe[which]
  const [adjusting, setAdjusting] = useState(sheet.adj !== undefined)
  const update = (action: string, change: (sheet: Sheet) => Sheet, note = '') => {
    const error = updateKke(
      kkpa.id,
      kke.ctl,
      action,
      (k) => (which === 'tod' ? { ...k, tod: change(k.tod) } : { ...k, toe: k.toe.map((s, i) => (i === which ? change(s) : s)) }),
      note,
    )
    if (error) toast({ tone: 'err', message: error })
  }
  const setField = (field: keyof Sheet, value: unknown) =>
    update(`Update ${kind.toUpperCase()}`, (s) => ({ ...s, [field]: value }), `${String(field)}`)
  let size = 0
  let sizeError = ''
  try {
    size = sheetSampleSize(sheet, ctl, kke.level, kind, settings)
  } catch (e) {
    sizeError = e instanceof Error ? e.message : String(e)
  }
  const scoped = kke.attrs.filter((a) => a.inScope)
  const conclusion = sheetConclusion(sheet, kke.attrs)
  const resultOptions = [['Efektif', 'Efektif'], ['Non-efektif', 'Non-efektif']] as Array<[string, string]>
  return (
    <>
      <FieldGrid
        columns="auto"
        fields={[
          {
            label: 'Jumlah populasi',
            value: (
              <EditText
                edit={edit}
                label="Jumlah populasi"
                type="number"
                value={String(sheet.population)}
                onChange={(e) => setField('population', Math.max(0, Number(e) || 0))}
              />
            ),
          },
          {
            label: 'Periode mulai',
            value: (
              <EditText edit={edit} label="Periode mulai" type="date" value={sheet.periodStart} onChange={(e) => setField('periodStart', e)} />
            ),
          },
          {
            label: 'Periode akhir',
            value: (
              <EditText edit={edit} label="Periode akhir" type="date" value={sheet.periodEnd} onChange={(e) => setField('periodEnd', e)} />
            ),
          },
          {
            label: 'Teknik pengujian',
            value: (
              <EditSelect
                edit={edit}
                label="Teknik pengujian"
                value={sheet.technique}
                options={TECHNIQUES}
                onChange={(e) => setField('technique', e)}
              />
            ),
          },
          ...(kind === 'toe'
            ? [
              {
                label: 'Teknik sampling',
                value: (
                  <EditSelect
                    edit={edit}
                    label="Teknik sampling"
                    value={sheet.sampling}
                    options={SAMPLING_TECHNIQUES}
                    onChange={(e) => setField('sampling', e)}
                  />
                ),
              },
            ]
            : []),
          {
            label: 'Uraian pengambilan populasi',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Uraian pengambilan populasi"
                rows={2}
                value={sheet.popDesc}
                onChange={(e) => setField('popDesc', e)}
              />
            ),
          },
        ]}
      />
      <Section
        title={`Sampel: ${size} ${sheet.adj === undefined ? '(dihitung)' : '(disesuaikan)'}`}
        actions={edit && (
          <>
            {!adjusting && <Button variant="ghost" size="sm" onPress={() => setAdjusting(true)}>Adjust size</Button>}
            <Button
              variant="secondary"
              size="sm"
              icon={<Icon name="check" size={16} />}
              isDisabled={!!sizeError || size < 1}
              onPress={() => update('Pick samples', (s) => pickSamples(s, size), `${size} sampel`)}
            >
              Pick {size} samples
            </Button>
          </>
        )}
      >
        <MutedText>
          {kind === 'tod' && settings.todModel === 'SOP' ? 'SOP Modul 4 setting: the design test uses one sample. ' : ''}
          Computed from frequency{' '}
          {String(ctl.freq ?? '-')}
          {' '}and risk level{' '}
          {kke.level}
          {' '}on the sample table (SOP Modul 4 p.101, labelled), never above the population; an automated control counts one.{' '}
          <Gap ids={kind === 'tod' ? ['8KKPA-1', '8KKPA-3'] : '8KKPA-3'} />
        </MutedText>
        {adjusting && (
          <FieldGrid
            columns="auto"
            fields={[
              {
                label: 'Penyesuaian jumlah sampel',
                value: (
                  <EditText
                    edit={edit}
                    label="Penyesuaian jumlah sampel"
                    type="number"
                    value={sheet.adj == null ? '' : String(sheet.adj)}
                    onChange={(e) => setField('adj', e === '' ? undefined : Math.max(0, Number(e) || 0))}
                  />
                ),
              },
              {
                label: 'Uraian penyesuaian',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Uraian penyesuaian"
                    rows={2}
                    value={sheet.adjReason ?? ''}
                    onChange={(e) => setField('adjReason', e)}
                  />
                ),
              },
            ]}
          />
        )}
        {sizeError && <Callout tone="warn">{sizeError}</Callout>}
        {sheet.rows.length > 0 && sheet.rows.length !== size && !sizeError && (
          <Callout tone="warn">{sheet.rows.length} samples picked; the size is now {size}. Pick the samples again.</Callout>
        )}
        <DataTable
          label={`Hasil ${kind.toUpperCase()}`}
          rowKey={(r) => r.id}
          rows={sheet.rows}
          empty="No sample picked yet. Enter the population, then pick the samples. Picking from an uploaded population file is simulated."
          columns={[
            { id: 'r', header: 'Data sampel', isRowHeader: true, cell: (r) => <b>{r.ref}</b> },
            ...scoped.map((attr) => ({
              id: attr.id,
              header: `${attr.id}`,
              cell: (row: Sheet['rows'][number]) => (
                <EditSelect
                  edit={edit}
                  label={`${row.ref} ${attr.id}`}
                  value={row.results[attr.id]}
                  options={resultOptions}
                  onChange={(v) => update('Record result', (s) => recordResult(s, row.id, attr.id, v), `${row.ref} ${attr.id} ${v}`)}
                  view={row.results[attr.id] ?? <MutedText>-</MutedText>}
                />
              ),
            })),
          ]}
        />
        {edit && sheet.rows.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onPress={() => update('Mark all Efektif', (s) => s.rows.reduce((acc, row) => scoped.reduce((a, attr) => row.results[attr.id]
              ? a
              : recordResult(a, row.id, attr.id, 'Efektif'), acc), s))}
          >
            Mark the empty results Efektif
          </Button>
        )}
      </Section>
      <FieldGrid
        columns="auto"
        fields={[
          { label: 'Kesimpulan pengujian', value: conclusionPill(conclusion) },
          {
            label: 'Terdapat compensating control?',
            value: (
              <EditSelect
                edit={edit}
                label="Compensating control"
                value={sheet.compensating}
                options={['Ya', 'Tidak']}
                onChange={(e) => setField('compensating', e)}
              />
            ),
          },
          ...(sheet.compensating === 'Ya'
            ? [
              {
                label: 'Uraian compensating control',
                full: true,
                value: (
                  <EditText
                    edit={edit}
                    label="Uraian compensating control"
                    rows={2}
                    value={sheet.compDesc ?? ''}
                    onChange={(e) => setField('compDesc', e)}
                  />
                ),
              },
            ]
            : []),
          {
            label: 'Penjelasan kesimpulan pengujian',
            full: true,
            value: (
              <EditText
                edit={edit}
                label="Penjelasan kesimpulan"
                rows={3}
                value={sheet.explanation ?? ''}
                onChange={(e) => setField('explanation', e)}
              />
            ),
          },
        ]}
      />
    </>
  )
}
