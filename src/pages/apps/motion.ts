export const EASE = [0.2, 0.8, 0.2, 1] as const

export const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.32, ease: EASE, delay },
})

export const collapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: 'auto', opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration: 0.22, ease: EASE },
}

export const grow = (pct: number, delay = 0.15) => ({
  initial: { width: 0 },
  animate: { width: `${pct}%` },
  transition: { duration: 0.6, ease: EASE, delay },
})
