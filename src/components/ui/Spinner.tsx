import { cx } from '../../lib/cx'

const SIZES = {
  16: 'w-4 h-4 border-2',
  24: 'w-6 h-6 [border-width:2.5px]',
  40: 'w-10 h-10 border-3',
}

export function Spinner({
  size = 16,
  tone = 'brand',
  label = 'Loading',
}: {
  size?: keyof typeof SIZES
  tone?: 'brand' | 'onBrand'
  label?: string
}) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cx(
        'inline-block shrink-0 rounded-full border-solid [box-sizing:border-box] [animation:ams-spin_.7s_linear_infinite] motion-reduce:[animation-duration:2s]',
        tone === 'onBrand' ? 'border-[#ffffff59] border-t-white' : 'border-brand-100 border-t-brand-600',
        SIZES[size],
      )}
    />
  )
}
