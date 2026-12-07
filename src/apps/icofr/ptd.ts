import type { Data } from './data'
import type { Kkpe, KkpeKotak } from './data/types'

export type DeficiencyLevel = 'CD' | 'SD' | 'MW'
type Box = keyof KkpeKotak
type Exit = Box | `=${DeficiencyLevel}`

const TREE: Record<Box, { Ya: Exit; Tidak: Exit }> = {
  k1: { Ya: 'k2', Tidak: 'k4' },
  k2: { Ya: 'k3', Tidak: 'k4' },
  k3: { Ya: 'k5', Tidak: 'k4' },
  k5: { Ya: 'k4', Tidak: '=MW' },
  k4: { Ya: 'k6', Tidak: '=CD' },
  k6: { Ya: '=MW', Tidak: '=SD' },
}

export const LEVEL_LABEL: Record<DeficiencyLevel, string> = {
  CD: 'Control Deficiency (CD)',
  SD: 'Significant Deficiency (SD)',
  MW: 'Material Weakness (MW)',
}

export function deficiencyLevel(kotak: KkpeKotak | undefined, start: Box = 'k1') {
  const path: string[] = []
  let box: Box | null = start
  let level: DeficiencyLevel | null = null
  let next: Box | null = null
  for (let i = 0; box && i < 10; i++) {
    path.push(box)
    const ans: string | undefined = kotak?.[box]?.ans
    if (ans !== 'Ya' && ans !== 'Tidak') {
      next = box
      break
    }
    const to: Exit = TREE[box][ans]
    if (to.startsWith('=')) {
      level = to.slice(1) as DeficiencyLevel
      box = null
    } else box = to as Box
  }
  if (level === 'CD' || level === 'SD') path.push('k7')
  return { level, path, next }
}

export const fsliOf = (kkpe: Pick<Kkpe, 'fin'>) => (kkpe.fin ?? []).map((f) => f.fsli)

export function sharedFsli(d: Data, kkpe: Kkpe) {
  const mine = fsliOf(kkpe)
  return d.kkpe.some((k) => k.ptd === kkpe.ptd && k.id !== kkpe.id && fsliOf(k).some((f) => mine.includes(f))) ? 'Ya' : 'Tidak'
}

export function kkpeVerdict(d: Data, kkpe: Kkpe) {
  return { ...deficiencyLevel(kkpe.kotak, 'k1'), k7: sharedFsli(d, kkpe) }
}

export const kkpeLevel = (kkpe: Pick<Kkpe, 'kotak'>) => deficiencyLevel(kkpe.kotak, 'k1').level
