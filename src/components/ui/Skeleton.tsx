import { useContext } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../../lib/cx'
import { RailSlotContext } from './Steps'

type Shape = 'text' | 'pill' | 'circle' | 'block'

export type SkeletonKind = 'record' | 'dashboard' | 'list'

const SHAPE: Record<Shape, string> = { text: 'rounded-lg', pill: 'rounded-full', circle: 'rounded-full', block: 'rounded-xl' }

export function Skeleton({
  shape = 'text',
  width = '100%',
  height,
  lineHeight = 20,
}: {
  shape?: Shape
  width?: number | string
  height?: number
  lineHeight?: number
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'block shrink-0 [background-image:linear-gradient(90deg,var(--color-canvas)_0%,var(--color-canvas)_40%,#f8fafc_50%,var(--color-canvas)_60%,var(--color-canvas)_100%)] bg-canvas [background-size:300%_100%] [animation-name:ams-shimmer] motion-reduce:[animation-name:none] [animation-duration:1.4s] [animation-timing-function:cubic-bezier(.4,_0,_.2,_1)] [animation-iteration-count:infinite]',
        SHAPE[shape],
      )}
      style={{ width, height: shape === 'text' ? lineHeight - 4 : (height ?? 20), marginBlock: shape === 'text' ? 2 : 0 }}
    />
  )
}

function HeaderSkeleton({ chips = false, buttons = 1 }: { chips?: boolean; buttons?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="[flex:320px] flex flex-col gap-1">
        <Skeleton width={180} lineHeight={18} />
        <Skeleton width={420} lineHeight={32} />
        {chips ? (
          <div className="flex items-center gap-2">
            <Skeleton shape="pill" width={56} height={22} />
            <Skeleton shape="pill" width={72} height={22} />
            <Skeleton width={260} lineHeight={20} />
          </div>
        ) : (
          <Skeleton width={520} lineHeight={20} />
        )}
      </div>
      <div className="flex items-center gap-2">
        {Array.from({ length: buttons }, (_, i) => (
          <Skeleton key={i} shape="block" width={i === 0 ? 168 : 112} height={36} />
        ))}
      </div>
    </div>
  )
}

function RailSkeleton() {
  const rail = useContext(RailSlotContext)
  if (!rail) return null
  return createPortal(
    <div aria-hidden className="flex flex-col gap-5 px-2">
      <div className="flex flex-col gap-2 min-w-0">
        <Skeleton width="70%" lineHeight={16} />
        <Skeleton width="90%" lineHeight={20} />
        <Skeleton width="40%" lineHeight={20} />
      </div>
      <div className="flex flex-col min-w-0 gap-3">
        {[64, 52, 58, 40, 46].map((w, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton shape="circle" width={12} height={12} />
            <Skeleton width={`${w}%`} lineHeight={20} />
          </div>
        ))}
      </div>
    </div>,
    rail,
  )
}

function RecordSkeleton() {
  return (
    <>
      <RailSkeleton />
      <HeaderSkeleton chips buttons={3} />
      <div className="flex flex-col gap-3 py-3 border-b border-b-line">
        <div className="flex items-center justify-between gap-4">
          <Skeleton width={180} lineHeight={24} />
          <Skeleton width={72} lineHeight={18} />
        </div>
        <div className="grid grid-cols-[repeat(5,_minmax(0,_1fr))] gap-x-3">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2 min-w-0">
              <Skeleton shape="pill" height={4} />
              <div className="flex items-center gap-2">
                <Skeleton shape="circle" width={20} height={20} />
                <Skeleton width="70%" lineHeight={18} />
              </div>
              <Skeleton width="60%" lineHeight={18} />
            </div>
          ))}
        </div>
      </div>
      <div className="border border-line rounded-2xl bg-white overflow-hidden">
        <div className="py-3 px-4 bg-gray-25 border-b border-b-line">
          <Skeleton width={160} lineHeight={24} />
        </div>
        <div className="flex flex-col gap-3 p-4">
          <div className="grid grid-cols-[repeat(auto-fit,_minmax(180px,_1fr))] gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="border border-line flex gap-3 p-4 rounded-xl">
                <Skeleton shape="block" width={32} height={32} />
                <div className="flex flex-col gap-2 min-w-0 flex-[1_1_0]">
                  <Skeleton width="60%" lineHeight={18} />
                  <Skeleton width="85%" lineHeight={20} />
                  <Skeleton width="50%" lineHeight={18} />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,_minmax(280px,_1fr))] gap-3">
            {[0, 1].map((i) => (
              <div key={i} className="border border-line p-4 rounded-xl flex flex-col gap-2 min-w-0">
                <Skeleton width="40%" lineHeight={18} />
                <Skeleton width="95%" lineHeight={20} />
                <Skeleton width="88%" lineHeight={20} />
                <Skeleton width="60%" lineHeight={20} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

function DashboardSkeleton() {
  return (
    <>
      <HeaderSkeleton buttons={1} />
      <div className="border border-line flex flex-col gap-4 p-4 rounded-3xl bg-gray-25">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2 min-w-0">
            <Skeleton width={240} lineHeight={24} />
            <Skeleton width={320} lineHeight={20} />
          </div>
          <Skeleton shape="block" width={360} height={44} />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,_minmax(112px,_1fr))] gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} shape="block" height={150} />
          ))}
        </div>
        <Skeleton shape="block" height={260} />
      </div>
    </>
  )
}

function ListSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <div className="border border-line flex items-center gap-2 p-2 rounded-2xl min-h-11">
        <Skeleton shape="block" width="36%" height={32} />
        <Skeleton shape="block" width={88} height={32} />
        <Skeleton shape="block" width={96} height={32} />
        <Skeleton shape="block" width={140} height={32} />
        <span className="flex-[1_1_0]" />
        <Skeleton shape="block" width={104} height={32} />
      </div>
      <div className="border border-line rounded-2xl bg-white overflow-hidden flex items-center gap-6 p-4">
        <Skeleton width={64} lineHeight={20} />
        <div className="flex-[1_1_0] grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-2 min-w-0">
              <Skeleton shape="pill" height={4} />
              <Skeleton width="40%" lineHeight={18} />
              <Skeleton width="24%" lineHeight={18} />
            </div>
          ))}
        </div>
      </div>
      <div className="border border-line rounded-2xl bg-white overflow-hidden">
        {[52, 44, 60, 38, 48, 56].map((w, i) => (
          <div
            key={i}
            className={cx('flex items-center gap-3 py-3 px-4 min-h-[calc(20px_*_2_+_12px_*_2)]', i > 0 && 'border-t border-t-line')}
          >
            <Skeleton shape="block" width={32} height={32} />
            <div className="flex flex-col gap-2 min-w-0 flex-[1_1_0]">
              <Skeleton width={160} lineHeight={18} />
              <Skeleton width={`${w}%`} lineHeight={20} />
            </div>
            <Skeleton shape="pill" width={84} height={22} />
          </div>
        ))}
      </div>
    </>
  )
}

export function PageSkeleton({ kind, label = 'Loading the page' }: { kind: SkeletonKind; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-4">
      {kind === 'record' ? <RecordSkeleton /> : kind === 'dashboard' ? <DashboardSkeleton /> : <ListSkeleton />}
    </div>
  )
}
