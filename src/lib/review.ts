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
