import { useData, type Data } from '../data'
import { MODULES, actionPlanRows, dueSoon, findingSummary, monitoringStatus, rated, today } from '../lookups'
import { Illustrative } from '../../../components/review/Annotations'
import { LinkList } from '../../../components/ui/Detail'
import { InfoPair } from '../../../components/ui/Info'
import { PageHeader } from '../../../components/ui/PageHeader'
import { KpiStrip, Section } from '../../../components/ui/Panels'
import { StatusPill } from '../../../components/ui/StatusPill'
import { Meta } from '../../../components/ui/Tag'
import { currentRole, roleOf } from '../../../lib/store'
import { docHref, waitingOn } from '../../../lib/workflow'

const documentsOf = (d: Data): Record<string, Array<{ status: string }>> => ({
  au: d.au,
  pat: d.pat,
  mapa: d.mapa,
  kkpa: d.kkpa,
  kkpt: d.kkpt,
  lha: d.lha,
  rpm: actionPlanRows(d).map((row) => ({ status: monitoringStatus(row.ap, today()) })),
})

export function Dashboard() {
  const d = useData()
  const role = currentRole(d)
  const documents = documentsOf(d)
  const waiting = waitingOn(d)
  const summary = findingSummary(d.kkpt.map((k) => rated(d, k)))
  const due = dueSoon(actionPlanRows(d), today())
  const modules = MODULES.filter((m) => documents[m.slug])
  return (
    <div>
      <PageHeader
        kicker="AMS IT"
        title="Dashboard"
        sub={<Illustrative>The dashboard is a proposal; the BRD Audit TI names no dashboard.</Illustrative>}
      />
      <div className="flex flex-col gap-4 min-w-0">
        <Section title="Where every document stands">
          <LinkList
            empty="No document yet."
            rows={modules.map((m) => {
              const docs = documents[m.slug]
              const count = (status: string) => docs.filter((x) => x.status === status).length
              const approved = m.slug === 'rpm' ? count('Memadai') : count('Approved') + count('Closed')
              const noun = m.slug === 'rpm' ? 'action plan' : 'record'
              const mine = waiting.filter((w) => docHref(w.c, w.rec).startsWith(`/it/${m.slug}/`)).length
              return {
                key: m.slug,
                icon: m.icon,
                id: m.stage,
                title: m.full ? `${m.label} · ${m.full}` : m.label,
                meta: [
                  `${docs.length} ${noun}${docs.length === 1 ? '' : 's'}`,
                  `${approved} ${m.slug === 'rpm' ? 'Memadai' : 'approved'}`,
                ],
                side: mine > 0 && <Meta icon="flag">{mine} waiting on you</Meta>,
                href: `/it/${m.slug}`,
              }
            })}
          />
        </Section>
        <InfoPair>
          <Section title={`Waiting on you · ${roleOf(d, role).name}`}>
            <LinkList
              empty="Nothing waits on this role. Switch role in the top bar to see another queue."
              rows={waiting.map((w) => ({
                key: `${w.c.coll}-${w.rec.id}`,
                icon: 'nv-approve',
                id: String(w.rec.nomor ?? w.rec.id),
                title: String(w.rec.name ?? w.c.label),
                meta: [w.c.label, w.step.label],
                href: docHref(w.c, w.rec),
              }))}
            />
          </Section>
          <Section title="Remediation deadlines">
            <LinkList
              empty="No action plan is due within 30 days."
              rows={due.map((row) => ({
                key: row.ap.nomor,
                icon: 'nv-action',
                id: row.ap.nomor,
                title: row.ap.title,
                meta: [row.k.owner, `Batas waktu ${row.ap.end}`],
                side: <StatusPill label={monitoringStatus(row.ap, today())} size="sm" />,
                href: `/it/rpm/${row.k.id}`,
                tone: monitoringStatus(row.ap, today()) === 'Tidak Memadai' ? 'bad' : undefined,
              }))}
            />
          </Section>
        </InfoPair>
        <Section title="Approved findings">
          <KpiStrip
            label="Approved findings by category"
            items={[
              { label: 'Major', value: summary.major, tone: 'red' },
              { label: 'Moderate', value: summary.moderate, tone: 'amber' },
              { label: 'Minor', value: summary.minor, tone: 'deep' },
              { label: 'Temuan berulang', value: summary.repeat, foot: 'Same control and owner as an earlier year' },
            ]}
          />
        </Section>
      </div>
    </div>
  )
}
