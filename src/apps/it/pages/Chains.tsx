import { useData } from '../data'
import { Gap } from '../../../components/review/Annotations'
import { DataTable, Muted } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'
import { StatusPill } from '../../../components/ui/StatusPill'
import { roleOf } from '../../../lib/store'

interface ChainRow {
  key: string
  document: string
  brd: string
  gaps?: string[]
}

const CHAINS: ChainRow[] = [
  { key: 'au', document: 'Audit Universe', brd: 'BRD TI 01 p.11-12, 25-26' },
  { key: 'pat', document: 'PAT', brd: 'BRD TI 02 p.8-9' },
  { key: 'patMapa', document: 'Project MAPA in the PAT', brd: 'BRD TI 02 p.40-44' },
  { key: 'mapa', document: 'MAPA', brd: 'BRD TI 03 p.10, 55-58', gaps: ['8MAPA-1'] },
  { key: 'mapaChange', document: 'MAPA Perubahan', brd: 'BRD TI 03 p.11, 65', gaps: ['8MAPA-2'] },
  { key: 'kkpa', document: 'KK TOD and TOE (KKPA), tested by an ATA', brd: 'BRD TI 04 p.37' },
  { key: 'kkpaKta', document: 'KK TOD and TOE (KKPA), tested by the KTA', brd: 'BRD TI 04 p.38-39' },
  { key: 'kkpt', document: 'KKPT', brd: 'BRD TI 05 p.8', gaps: ['8KKPT-14', '8KKPT-15'] },
  {
    key: 'kkptKta',
    document: 'KKPT, when the KTA tested the control (our reading; the BRD is silent)',
    brd: 'BRD TI 05 p.8',
    gaps: ['8KKPT-14', '8KKPT-15'],
  },
  { key: 'lha', document: 'LHA', brd: 'BRD TI 06 p.8', gaps: ['8LHA-1'] },
  { key: 'rpmNeg', document: 'RPM negotiation (kesepakatan ulang)', brd: 'BRD TI 07 p.8, 22-24', gaps: ['8RPM-8'] },
  { key: 'rpmClient', document: 'RPM client follow-up', brd: 'BRD TI 07 p.8, 28-29' },
  { key: 'rpmEval', document: 'RPM auditor evaluation', brd: 'BRD TI 07 p.8, 31-32' },
  { key: 'lhm', document: 'Laporan Hasil Monitoring', brd: 'BRD TI 07 p.9, 41-45', gaps: ['8RPM-9'] },
  { key: 'reminder', document: 'Reminder letter', brd: 'BRD TI 07 p.34-37', gaps: ['8RPM-11'] },
  { key: 'md', document: 'Master data (ten BRDs)', brd: 'BRD TI 08 p.7-8, and 09 to 17', gaps: ['8MD-2'] },
]

export function ApprovalChains() {
  const d = useData()
  const roleName = (code: string) => roleOf(d, code).name
  return (
    <div>
      <PageHeader
        kicker="Library and reference"
        title="Approval Chains"
        sub="Who reviews and approves each AMS IT document, in order, after its maker submits it."
      />
      <div className="flex flex-col gap-6">
        <Callout tone="info">
          Each chain follows BRD Audit TI. Where SOP Modul 4 or the RCL SOP expects another chain, the row is labelled until BRI confirms which applies to Audit TI.
        </Callout>
        <Section title="Chains">
          <DataTable
            label="Approval chains"
            rowKey={(row) => row.key}
            rows={CHAINS}
            columns={[
              {
                id: 'doc',
                header: 'Document',
                isRowHeader: true,
                cell: (row) => <><b>{row.document}</b><Muted>{row.brd}</Muted></>,
              },
              {
                id: 'maker',
                header: 'Maker',
                cell: (row) => {
                  const wf = d.workflows[row.key]
                  return wf.makerLabel ?? wf.maker.map(roleName).join(', ')
                },
              },
              {
                id: 'steps',
                header: 'Steps',
                cell: (row) => {
                  const steps = d.workflows[row.key].steps
                  return steps.length === 0
                    ? <span className="text-gray-700">No approver in the BRD</span>
                    : (
                      <ol className="m-0 pl-5 flex flex-col gap-2 text-14 leading-[20px]">
                        {steps.map((step, i) => (
                          <li key={i}>
                            <b>{roleName(step.role)}</b>
                            {step.label && step.label !== roleName(step.role) && (
                              <Muted>{step.auto ? `Automatic: ${step.label}` : step.label}</Muted>
                            )}
                          </li>
                        ))}
                      </ol>
                    )
                },
              },
              {
                id: 'sop',
                header: 'Against the SOP',
                cell: (row) => row.gaps?.length
                  ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusPill label="Differs from SOP" tone="amber" size="sm" />
                      <Gap ids={row.gaps} />
                    </span>
                  )
                  : null,
              },
            ]}
          />
        </Section>
      </div>
    </div>
  )
}
