import type { KkePopulasiRow } from '../../data/types'
import { UPLOAD_RULES } from '../../../../lib/workflow'

export const POPULATION_EXT = ['xlsx', 'csv']
export const MAX_POPULATION_ROWS = 5000

const COLUMNS = {
  ref: ['data sampel', 'ref', 'referensi', 'nomor', 'no', 'id'],
  tanggal: ['tanggal', 'tgl', 'date'],
  uraian: ['uraian', 'keterangan', 'deskripsi', 'description'],
  nilai: ['nilai', 'jumlah', 'amount', 'value'],
}
const HEADER = { ref: 'Data Sampel', tanggal: 'Tanggal', uraian: 'Uraian', nilai: 'Nilai' }

export interface ParsedPopulation {
  rows: KkePopulasiRow[]
  errors: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => {
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null
}

function toIsoDate(v: unknown, parseCode: (n: number) => { y: number; m: number; d: number } | undefined): string | null {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : iso(v.getFullYear(), v.getMonth() + 1, v.getDate())
  if (typeof v === 'number') {
    const c = parseCode(v)
    return c ? iso(c.y, c.m, c.d) : null
  }
  const s = String(v ?? '').trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  return m ? iso(+m[3], +m[2], +m[1]) : null
}

function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return v
  const s = String(v ?? '').trim().replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')
  return s && !isNaN(+s) ? +s : undefined
}

export function populationFileError(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!POPULATION_EXT.includes(ext)) return `Only .xlsx or .csv can be read; .${ext || '?'} is not supported.`
  if (file.size > UPLOAD_RULES.maxMb * 1024 * 1024) return `The file is larger than ${UPLOAD_RULES.maxMb} MB.`
}

export async function parsePopulationFile(file: File): Promise<ParsedPopulation> {
  const XLSX = await import('xlsx')
  const csv = file.name.toLowerCase().endsWith('.csv')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true, raw: csv })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  if (!sheet) return { rows: [], errors: ['The file has no sheet.'] }
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' })
  const head = (grid[0] ?? []).map((h) => String(h).trim().toLowerCase())
  const col = Object.fromEntries(
    Object.entries(COLUMNS).map(([k, names]) => [k, head.findIndex((h) => names.includes(h))]),
  ) as Record<keyof typeof COLUMNS, number>
  const missing = (['ref', 'tanggal', 'uraian'] as const).filter((k) => col[k] < 0).map((k) => HEADER[k])
  if (missing.length) return { rows: [], errors: [`Missing column: ${missing.map((m) => `"${m}"`).join(', ')}. Use the template.`] }

  const parseCode = (n: number) => XLSX.SSF.parse_date_code(n)
  const rows: KkePopulasiRow[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  grid.slice(1).forEach((r, i) => {
    const line = i + 2
    if (r.every((c) => String(c ?? '').trim() === '')) return
    const ref = String(r[col.ref] ?? '').trim()
    const tanggal = toIsoDate(r[col.tanggal], parseCode)
    const uraian = String(r[col.uraian] ?? '').trim()
    if (!ref) errors.push(`Row ${line}: Data Sampel is empty.`)
    else if (seen.has(ref)) errors.push(`Row ${line}: Data Sampel "${ref}" appears twice.`)
    if (!tanggal) errors.push(`Row ${line}: Tanggal "${String(r[col.tanggal] ?? '')}" is not a valid date (use YYYY-MM-DD or DD/MM/YYYY).`)
    if (!uraian) errors.push(`Row ${line}: Uraian is empty.`)
    if (!ref || seen.has(ref) || !tanggal || !uraian) return
    seen.add(ref)
    rows.push({ ref, tanggal, uraian, nilai: col.nilai >= 0 ? toNumber(r[col.nilai]) : undefined })
  })
  if (!rows.length && !errors.length) errors.push('The sheet has a header but no data rows.')
  if (rows.length > MAX_POPULATION_ROWS) errors.push(`${rows.length} rows; the limit is ${MAX_POPULATION_ROWS}.`)
  return { rows, errors }
}

export async function downloadPopulationTemplate(ctl: string) {
  const XLSX = await import('xlsx')
  const sheet = XLSX.utils.aoa_to_sheet([Object.values(HEADER), [`${ctl}-001`, '2027-01-15', 'Contoh kejadian pengendalian', 1000000]])
  sheet['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 40 }, { wch: 14 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheet, 'Populasi')
  XLSX.writeFile(wb, `Template_Populasi_${ctl}.xlsx`)
}
