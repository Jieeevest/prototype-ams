import { DocLink, MutedText } from '../../components/ui/Detail'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { StatusPill } from '../../components/ui/StatusPill'
import { useData } from './data'
import { KESIAPAN_TONE, kesiapan, type KesiapanInfo } from './kesiapan'

export function KesiapanExplain({ info }: { info: KesiapanInfo }) {
  return (
    <>
      <p className="m-0">{info.rule}</p>
      {info.missing.length > 0 && (
        <div>
          <b className="font-semibold">Kurang</b>
          <ul className="m-0 ps-5">
            {info.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-12 leading-[18px]">
        {info.position.map((p) => (
          <div key={p.label} className="contents">
            <dt className="text-gray-700">{p.label}</dt>
            <dd className="m-0 text-ink">{p.value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0">
        <b className="font-semibold">Langkah berikut:</b> {info.next}
      </p>
      <DocLink href={info.href}>Buka Checklist kesiapan</DocLink>
    </>
  )
}

export function KesiapanBadge({ info, ctl, size = 'sm' }: { info: KesiapanInfo; ctl: string; size?: 'md' | 'sm' }) {
  return (
    <span className="inline-flex items-center gap-1">
      <StatusPill label={info.status} tone={KESIAPAN_TONE[info.status]} size={size} />
      <InfoPopover label={`Penjelasan kesiapan uji ${ctl}`} title={`${ctl}: ${info.status}`}>
        <KesiapanExplain info={info} />
      </InfoPopover>
    </span>
  )
}

export function ControlKesiapan({ mapaId, ctl, size }: { mapaId: string; ctl: string; size?: 'md' | 'sm' }) {
  const d = useData()
  return mapaId ? <KesiapanBadge info={kesiapan(d, mapaId, ctl)} ctl={ctl} size={size} /> : <MutedText>-</MutedText>
}
