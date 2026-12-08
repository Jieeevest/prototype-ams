export interface GapEntry {
  desc?: string
  impl?: string
  sev?: string
  src?: string
}

export type FnRef = number | string

export interface Source {
  route: string
  section: string
  brd?: { doc: string; fns?: FnRef[]; flow: string | null }
  wf?: { sheet: string; band?: string }
  usulan?: string
  note?: string
  prefix?: boolean
  tpl?: string
  h1only?: boolean
}

export interface ReviewData {
  gaps: Record<string, GapEntry>
  sources: Source[]
  gapDoc?: (id: string) => string
  brdDocs?: Record<string, string>
}

let review: ReviewData = { gaps: {}, sources: [] }

export function registerReview(data: ReviewData) {
  review = data
}

export const getReview = () => review

const PAGE_REF = /(\d\d)_[A-Za-z-]+ p\.(\d+)(?:-(\d+))?((?:\s*#\d+(?:\s*[-,]\s*\d+)*)*)/g

export function brdPages(e: Source): string[] {
  if (!e.brd) return []
  const doc = e.brd.doc
  const fns = new Set((e.brd.fns ?? []).filter((f): f is number => typeof f === 'number'))
  const section = e.section.toLowerCase()
  const pages = new Set<string>()
  for (const g of Object.values(review.gaps)) {
    const text = `${g.desc} ${g.src ?? ''}`.toLowerCase()
    for (const m of (g.src ?? '').matchAll(PAGE_REF)) {
      if (m[1] !== doc) continue
      const page = m[3] ? `${m[2]}–${m[3]}` : m[2]
      const refs = (m[4].match(/\d+/g) ?? []).map(Number)
      if (refs.some((f) => fns.has(f)) || (!refs.length && text.includes(section))) pages.add(page)
    }
  }
  return [...pages].sort((a, b) => parseInt(a) - parseInt(b))
}
