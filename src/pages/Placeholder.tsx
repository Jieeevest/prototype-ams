import { PageHeader } from '../components/ui/PageHeader'
import { Callout, Stack } from '../components/ui/Panels'

export function Placeholder({ title, phase }: { title: string; phase: number | string }) {
  return (
    <Stack>
      <PageHeader kicker="Belum dibangun" title={title} />
      <Callout tone="info">Halaman ini dibangun di Fase {phase} (lihat PLAN.md).</Callout>
    </Stack>
  )
}
