import type { ReactNode } from 'react'
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger, Popover } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { useReviewMode } from '../../lib/prefs'
import { getReview, type FnRef, type Source } from '../../lib/review'

export type { Source }

type ChipTone = 'gap' | 'brd' | 'wireframe' | 'proposal'

const CHIP_TONE: Record<ChipTone, { fg: string; bg: string; hover: string }> = {
  gap: { fg: 'text-navy-700', bg: 'bg-navy-50', hover: 'bg-brand-50' },
  brd: { fg: 'text-brand-600', bg: 'bg-brand-100', hover: 'bg-brand-50' },
  wireframe: { fg: 'text-gray-700', bg: 'bg-line', hover: 'bg-line-strong' },
  proposal: { fg: 'text-amber-900', bg: 'bg-amber-100', hover: 'bg-amber-400' },
}

function ReviewChip({ label, tone, title, children }: { label: string; tone: ChipTone; title?: string; children: ReactNode }) {
  const t = CHIP_TONE[tone]
  return (
    <DialogTrigger>
      <AriaButton
        className={({ isHovered, isFocusVisible }) =>
          cx(
            'inline-flex items-center shrink-0 h-5 py-0 px-2 border-0 font-sans whitespace-nowrap cursor-pointer outline-none align-middle font-medium tracking-[.03em]',
            tone === 'gap' ? 'rounded-sm text-12 leading-[18px]' : 'rounded-full text-10 leading-[16px]',
            t.fg,
            isHovered ? t.hover : t.bg,
            isFocusVisible && 'shadow-focus',
          )
        }
      >
        {label}
      </AriaButton>
      <Popover
        placement="bottom start"
        offset={8}
        className={({ isEntering }) =>
          cx(
            'w-[min(360px,_100vw_-_16px)] max-h-[60vh] overflow-y-auto bg-white border border-line-strong rounded-xl shadow-stack outline-none',
            isEntering && '[animation-name:ams-drop-in] [animation-duration:120ms] motion-reduce:[animation-duration:0s]',
          )
        }
      >
        <AriaDialog
          aria-label={title ?? label}
          className="flex flex-col gap-3 p-4 outline-none font-sans text-12 leading-[18px] text-ink"
        >
          {children}
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  )
}

function Block({ title, badge, doc, children }: { title: ReactNode; badge?: string; doc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 pt-0 not-first:pt-3 border-t-0 not-first:border-t [border-top-style:solid] border-t-line">
      <div className="flex items-center gap-2">
        <b className="text-14 leading-[20px] font-semibold">{title}</b>
        {badge && <span className="py-0 px-2 rounded-full bg-line text-gray-700 text-10 leading-[16px] font-medium">{badge}</span>}
      </div>
      {doc && <div className="text-gray-700">{doc}</div>}
      {children}
    </div>
  )
}

function Line({ label, quiet, children }: { label?: ReactNode; quiet?: boolean; children: ReactNode }) {
  return (
    <p className={cx('mt-1 mx-0 mb-0', quiet && 'text-gray-700 text-10 leading-[16px]')}>
      {label && <span className="block font-semibold text-gray-700">{label}</span>}
      {children}
    </p>
  )
}

function Aside({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="py-2 px-3 rounded-sm bg-canvas">
      <span className="block font-semibold text-gray-700">{label}</span>
      {children}
    </div>
  )
}

export function Gap({ ids, note }: { ids: string | string[]; note?: ReactNode }) {
  const on = useReviewMode()
  if (!on) return null
  const list = ([] as string[]).concat(ids)
  const review = getReview()
  return (
    <ReviewChip tone="gap" label={list.map((id) => `Gap ${id}`).join(' · ')} title={`Gap ${list.join(', ')}`}>
      {list.map((id) => {
        const g = review.gaps[id] ?? {}
        return (
          <Block key={id} title={`Gap ${id}`} badge={g.sev} doc={review.gapDoc?.(id) ?? ''}>
            {g.desc && <Line>{g.desc}</Line>}
            {g.impl && <Line label="Di prototipe:">{g.impl}</Line>}
            {g.src && <Line quiet>Rujukan: {g.src}</Line>}
          </Block>
        )
      })}
      {note && <Aside label="Catatan layar ini">{note}</Aside>}
    </ReviewChip>
  )
}

export function ProposalNote({ children, title = 'Prototype note' }: { children: ReactNode; title?: string }) {
  const on = useReviewMode()
  if (!on) return null
  return (
    <span className="inline-flex self-start align-middle">
      <ReviewChip tone="proposal" label={title} title={title}>
        <Block title={title}>
          <Line>{children}</Line>
        </Block>
      </ReviewChip>
    </span>
  )
}

export function Illustrative({ children = 'Ilustrasi' }: { children?: ReactNode }) {
  const on = useReviewMode()
  if (!on) return null
  return (
    <span
      title="Nilai ilustrasi: tidak ada di BRD maupun SOP, atau rumusnya ada di dokumen yang belum diterima"
      className="inline-flex items-center min-h-5 py-0.5 px-2 rounded-sm bg-brand-100 shadow-[inset_0_0_0_1px_var(--color-brand-50)] text-brand-700 font-sans text-12 leading-[18px] font-medium tracking-[.03em] cursor-help align-middle"
    >
      {children}
    </span>
  )
}

export function IllustrativeTag({ children = 'Ilustrasi' }: { children?: ReactNode }) {
  return (
    <span
      title="Nilai ilustrasi: tidak ada di BRD maupun SOP, atau rumusnya ada di dokumen yang belum diterima"
      className="inline-block py-0 px-1.5 rounded-sm bg-brand-100 text-brand-800 text-12 font-medium"
    >
      {children}
    </span>
  )
}

let compiled: Array<Source & { re: RegExp; tre?: RegExp }> | undefined

const sources = () =>
  (compiled ??= getReview().sources.map((s) => ({
    ...s,
    re: new RegExp(`^${s.route.replace(/:(\w+)/g, '[^/]+')}$`),
    tre: s.tpl ? new RegExp(s.tpl) : undefined,
  })))

export function findSource(path: string, heading: string, isH1: boolean): Source | undefined {
  const text = heading.trim()
  const hits = sources().filter((s) => s.re.test(path))
  return (
    hits.find((s) => s.section === text) ??
    hits.find((s) => s.prefix && text.startsWith(s.section)) ??
    hits.find((s) => s.tre && (isH1 || !s.h1only) && s.tre.test(text))
  )
}

const isNumber = (f: FnRef): f is number => typeof f === 'number'

function ranges(fns: FnRef[]) {
  const nums = fns.filter(isNumber).sort((a, b) => a - b)
  const out: string[] = []
  for (let i = 0; i < nums.length; ) {
    let j = i
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++
    out.push(j > i ? `${nums[i]}-${nums[j]}` : String(nums[i]))
    i = j + 1
  }
  return out.concat(fns.filter((f) => !isNumber(f)).map(String)).join(', ')
}

function fnShort(fns: FnRef[]) {
  const nums = fns.filter(isNumber)
  const rest = fns.filter((f) => !isNumber(f))
  return (nums.length ? `#${ranges(nums)}` : '') + (nums.length && rest.length ? ', ' : '') + rest.join(', ')
}

function fnLong(fns: FnRef[]) {
  const nums = fns.filter(isNumber)
  const rest = fns.filter((f) => !isNumber(f))
  return [nums.length ? `Fungsi 2.1.3 nomor ${ranges(nums)}` : '', rest.length ? `${rest.join(', ')} (tanpa nomor fungsi)` : '']
    .filter(Boolean)
    .join('; ')
}

const sheetName = (sheet: string) => sheet.replace(/^UI\s+/, '').replace(/^Audit\s+\w+\s+\((\w+)\)$/, '$1')

function SourceDetail({ e }: { e: Source }) {
  return (
    <>
      {e.brd && (
        <Block title="BRD PwC" doc={getReview().brdDocs?.[e.brd.doc] ?? e.brd.doc}>
          {!!e.brd.fns?.length && <Line>{fnLong(e.brd.fns)}</Line>}
          {e.brd.flow && <Line quiet>Alur: {e.brd.flow}</Line>}
        </Block>
      )}
      {e.wf && (
        <Block title="Wireframe UI Simulasi" doc="03b Simulasi Antarmuka BRISMA ICoFR">
          <Line>
            Sheet {e.wf.sheet}
            {e.wf.band ? `, bagian ${e.wf.band}` : ''}
          </Line>
        </Block>
      )}
      {!e.brd && !e.wf && (
        <Block title="Usulan" doc="Tidak ada di BRD maupun UI Simulasi">
          <Line>{e.usulan ?? ''}</Line>
        </Block>
      )}
      {e.note && <Aside label="Dasar pemetaan">{e.note}</Aside>}
    </>
  )
}

export function SourceChips({ e }: { e: Source }) {
  const title = `Source of ${e.section}`
  return (
    <>
      {e.brd && (
        <ReviewChip tone="brd" title={title} label={`BRD ${e.brd.doc}${e.brd.fns?.length ? ` · ${fnShort(e.brd.fns)}` : ''}`}>
          <SourceDetail e={e} />
        </ReviewChip>
      )}
      {e.wf && (
        <ReviewChip tone="wireframe" title={title} label={`Wireframe · ${sheetName(e.wf.sheet)}`}>
          <SourceDetail e={e} />
        </ReviewChip>
      )}
      {!e.brd && !e.wf && e.usulan && (
        <ReviewChip tone="proposal" title={title} label="Usulan">
          <SourceDetail e={e} />
        </ReviewChip>
      )}
    </>
  )
}
