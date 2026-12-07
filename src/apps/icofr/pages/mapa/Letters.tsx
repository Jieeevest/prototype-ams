import { LinkButton } from '../../../../components/ui/Button'
import { LinkList } from '../../../../components/ui/Detail'
import { Icon } from '../../../../components/ui/Icon'
import { Callout, Section } from '../../../../components/ui/Panels'
import { StatusPill } from '../../../../components/ui/StatusPill'
import { formatDate } from '../../../../lib/format'
import { useData } from '../../data'
import type { Mapa } from '../../data/types'
import { LETTER_KINDS, lettersOf } from '../../letters'

export function MapaLettersSection({ m }: { m: Mapa }) {
  const d = useData()
  const letters = lettersOf(d, m.id)
  return (
    <Section
      title="Surat penugasan"
      actions={
        <LinkButton size="sm" variant="secondary" href="/icofr/letters" icon={<Icon name="send" size={16} />}>
          Open Letters
        </LinkButton>
      }
    >
      <div className="flex flex-col gap-4 min-w-0">
        <LinkList
          empty="No letter yet."
          rows={letters.map((l) => ({
            key: l.id,
            icon: 'file',
            id: l.nomor || l.id,
            title: LETTER_KINDS[l.jenis]?.title ?? l.jenis,
            meta: [l.sentAt ? `Sent to DiO ${formatDate(l.sentAt)}` : 'Not sent to DiO', `${l.penerima.length} recipients`],
            side: <StatusPill label={l.status} size="sm" />,
            href: `/icofr/letters/${l.id}`,
          }))}
        />
        <Callout>
          SPA and SPPA are drafted automatically once the MAPA is Approved. Drafting, MA approval and sending to DiO happen in the Letters module.
        </Callout>
      </div>
    </Section>
  )
}
