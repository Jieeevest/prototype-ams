import { useState } from 'react'
import { Gap } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { LinkList, MutedText } from '../../../../components/ui/Detail'
import { Dialog } from '../../../../components/ui/Dialog'
import { EditSelect } from '../../../../components/ui/Editable'
import { FieldGrid } from '../../../../components/ui/FieldGrid'
import { Icon } from '../../../../components/ui/Icon'
import { InfoGroup, InfoNote, InfoPair, PeopleList } from '../../../../components/ui/Info'
import { Callout, Section } from '../../../../components/ui/Panels'
import { OptionalParts } from '../../../../components/ui/Parts'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { TextField } from '../../../../components/ui/TextField'
import { toast } from '../../../../components/ui/Toast'
import { currentRole, currentUser } from '../../../../lib/store'
import { useData } from '../../data'
import type { Kkpt, KkptRec } from '../../data/types'
import { addActionPlan, planSpan, updateFinding, type ActionPlanInput } from './model'

type RecDialog = null | 'rec' | { ap: KkptRec }
type Stakeholder = 'maker' | 'checker' | 'signer'

export function Recommendations({ k, edit }: { k: Kkpt; edit: boolean }) {
  const d = useData()
  const [dialog, setDialog] = useState<RecDialog>(null)
  const isKta = currentRole(d) === 'KTA' && currentUser(d).name === k.kta && ['New', 'Rejected'].includes(k.status)
  const auditors = d.users.filter((u) => ['ATA', 'KTA', 'MA', 'MKA', 'CKA', 'SGA'].includes(u.role)).map((u) => u.name)
  const setStakeholder = (rec: KkptRec, field: Stakeholder, name: string) => updateFinding(
    k.id,
    'Set stakeholder',
    (f) => {
      f.recs = f.recs.map((r) => (r.id === rec.id ? { ...r, [field]: name } : r))
    },
    `${rec.id} ${field}: ${name}`,
  )
  return (
    <>
      <Callout>
        Each recommendation has one or more action plans. The KTA sets who follows it in the RPM: Maker, Checker and Signer Auditor. Agreeing them with the PIC Client happens outside the system, as the BRD says.{' '}
        <Gap ids="8KKPT-14" />
      </Callout>
      {!k.recs.length && <MutedText>No recommendation yet.</MutedText>}
      {edit && <Button icon={<Icon name="plus" size={20} />} onPress={() => setDialog('rec')}>Add recommendation</Button>}
      {!edit && !isKta && k.status === 'New' && (
        <MutedText>Only the KKPT's auditor writes recommendations; the KTA {k.kta} sets their stakeholders.</MutedText>
      )}
      {k.recs.length > 0 && (
        <OptionalParts
          label="Rekomendasi"
          states={Object.fromEntries(
            k.recs.map((r) => [
              `${r.id} ·`,
              r.actionPlans.length && r.maker && r.checker && r.signer ? 'done' : undefined,
            ]),
          )}
        >
          {k.recs.map((rec) => {
            const span = planSpan(rec)
            return (
              <Section
                key={rec.id}
                title={`${rec.id} · ${rec.title}`}
                actions={edit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Icon name="plus" size={16} />}
                    onPress={() => setDialog({ ap: rec })}
                  >
                    Action plan
                  </Button>
                )}
              >
                {isKta
                  ? (
                    <FieldGrid
                      columns="auto"
                      fields={[
                        { label: 'Nomor', value: rec.nomor },
                        { label: 'Status', value: <StatusPill label={rec.status} size="sm" /> },
                        { label: 'PIC Client Owner', value: rec.picOwner },
                        { label: 'Estimasi waktu', value: span.start ? `${span.start} s.d. ${span.end}` : '-' },
                        {
                          label: 'Maker Auditor',
                          value: (
                            <EditSelect
                              edit={isKta}
                              label={`Maker ${rec.id}`}
                              value={rec.maker}
                              options={auditors}
                              onChange={(name) => setStakeholder(rec, 'maker', name)}
                            />
                          ),
                        },
                        {
                          label: 'Checker Auditor',
                          value: (
                            <EditSelect
                              edit={isKta}
                              label={`Checker ${rec.id}`}
                              value={rec.checker}
                              options={auditors}
                              onChange={(name) => setStakeholder(rec, 'checker', name)}
                            />
                          ),
                        },
                        {
                          label: 'Signer Auditor',
                          value: (
                            <EditSelect
                              edit={isKta}
                              label={`Signer ${rec.id}`}
                              value={rec.signer}
                              options={auditors}
                              onChange={(name) => setStakeholder(rec, 'signer', name)}
                            />
                          ),
                        },
                        { label: 'Uraian rekomendasi', full: true, value: rec.desc },
                      ]}
                    />
                  )
                  : (
                    <>
                      <InfoPair>
                        <InfoNote icon="flag" label="Uraian rekomendasi">{rec.desc || '-'}</InfoNote>
                        <InfoGroup label="Yang mengikuti di RPM">
                          <PeopleList
                            list={[
                              { name: rec.picOwner, role: 'PIC Client Owner' },
                              ...(['maker', 'checker', 'signer'] as const).filter((f) => rec[f]).map((f) => ({
                                name: rec[f],
                                role: `${f[0].toUpperCase()}${f.slice(1)} Auditor`,
                              })),
                            ]}
                          />
                          {!(rec.maker && rec.checker && rec.signer) && (
                            <MutedText>The KTA still sets the Maker, Checker and Signer Auditor.</MutedText>
                          )}
                        </InfoGroup>
                      </InfoPair>
                      <MutedText>
                        {rec.nomor}
                        {' '}·{' '}
                        <StatusPill label={rec.status} size="sm" />
                        {' '}·{' '}
                        {span.start ? `${span.start} s.d. ${span.end}` : 'No action plan dates yet'}
                      </MutedText>
                    </>
                  )}
                <InfoGroup label="Action plan">
                  <LinkList
                    empty="No action plan yet. Every recommendation needs one."
                    rows={rec.actionPlans.map((ap) => ({
                      key: ap.id,
                      icon: 'nv-action',
                      id: ap.nomor,
                      title: ap.title,
                      meta: [ap.output && `Output: ${ap.output}`, `${ap.start} s.d. ${ap.end}`],
                      side: <StatusPill label={ap.status} size="sm" />,
                    }))}
                  />
                </InfoGroup>
              </Section>
            )
          })}
        </OptionalParts>
      )}
      {dialog === 'rec' && <AddRecommendationDialog k={k} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog == 'object' && <AddActionPlanDialog k={k} rec={dialog.ap} onClose={() => setDialog(null)} />}
    </>
  )
}

function AddRecommendationDialog({ k, onClose }: { k: Kkpt; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  return (
    <Dialog
      isOpen
      title="Add recommendation"
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!title.trim() || !desc.trim()}
            onPress={() => {
              updateFinding(
                k.id,
                'Add recommendation',
                (f) => {
                  const n = f.recs.length + 1
                  f.recs = [
                    ...f.recs,
                    {
                      id: `R${n}`,
                      nomor: `${f.nomor}/R${n}`,
                      title: title.trim(),
                      desc: desc.trim(),
                      picOwner: f.owner,
                      status: 'Dalam Pemantauan',
                      actionPlans: [],
                    } as unknown as KkptRec,
                  ]
                },
                title.trim(),
              )
              close()
            }}
          >
            Add
          </Button>
        </>
      )}
    >
      <TextField label="Judul rekomendasi" isRequired value={title} onChange={setTitle} autoFocus />
      <TextField label="Uraian rekomendasi" isRequired rows={3} value={desc} onChange={setDesc} />
      <MutedText>The PIC Client Owner is the control owner, {k.owner}.</MutedText>
    </Dialog>
  )
}

function AddActionPlanDialog({ k, rec, onClose }: { k: Kkpt; rec: KkptRec; onClose: () => void }) {
  const [form, setForm] = useState<ActionPlanInput>({ title: '', desc: '', output: '', start: '', end: '' })
  const field = (key: keyof ActionPlanInput) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  return (
    <Dialog
      isOpen
      title={`Action plan · ${rec.id}`}
      onOpenChange={(open) => !open && onClose()}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>Cancel</Button>
          <Button
            isDisabled={!form.title.trim()}
            onPress={() => {
              const error = updateFinding(
                k.id,
                'Add action plan',
                (f) => {
                  f.recs = f.recs.map((r) => (r.id === rec.id ? addActionPlan(r, form) : r))
                },
                `${rec.id}: ${form.title}`,
              )
              if (error) return toast({ tone: 'err', message: error })
              close()
            }}
          >
            Add
          </Button>
        </>
      )}
    >
      <TextField label="Judul action plan" isRequired value={form.title} onChange={field('title')} autoFocus />
      <TextField label="Uraian" rows={2} value={form.desc} onChange={field('desc')} />
      <TextField label="Output yang diharapkan" value={form.output} onChange={field('output')} />
      <TextField label="Estimasi waktu mulai" type="date" value={form.start} onChange={field('start')} />
      <TextField label="Estimasi waktu penyelesaian" type="date" value={form.end} onChange={field('end')} />
    </Dialog>
  )
}
