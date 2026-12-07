import { useLocation } from 'react-router'
import { MODULES } from '../lookups'
import { LinkButton } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { PageHeader } from '../../../components/ui/PageHeader'
import { Callout, Section } from '../../../components/ui/Panels'

export function NotBuilt() {
  const { pathname } = useLocation()
  const module = MODULES.find((m) => pathname.split('/')[2] === m.slug)
  return module
    ? (
      <div>
        <PageHeader
          kicker={module.stage}
          title={module.full ? `${module.label}, ${module.full}` : module.label}
          sub={module.meaning}
        />
        <div className="flex flex-col gap-6">
          <Callout tone="info"><b>Not built yet.</b> This screen arrives in build step {module.step} of 7.</Callout>
          <Section title="Requirement">
            <ul className="m-0 pl-5 text-14 leading-[20px] text-ink">
              {module.brd.map((brd) => <li key={brd}>BRD Audit TI {brd}</li>)}
            </ul>
          </Section>
          <div>
            <LinkButton href="/it/dashboard" variant="secondary" icon={<Icon name="left" size={20} />}>
              Back to the dashboard
            </LinkButton>
          </div>
        </div>
      </div>
    )
    : null
}
