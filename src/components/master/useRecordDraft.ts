import { useEffect, useState } from 'react'
import { setEditLock } from '../../lib/workflow'
import type { DraftGet, DraftSet, MdRecord } from './config'

export function useRecordDraft(rec: MdRecord) {
  const [draft, setDraft] = useState<Record<string, unknown>>({})
  useEffect(() => setDraft({}), [rec.id])
  return {
    draft,
    get: (<T,>(key: string, fallback?: T) => (key in draft ? draft[key] : (rec[key] ?? fallback))) as DraftGet,
    set: ((key, value) => {
      if (!rec.editLock) setEditLock(rec.id, true)
      setDraft((current) => ({ ...current, [key]: value }))
    }) as DraftSet,
    dirty: Object.keys(draft).length > 0,
    clear: () => {
      if (rec.editLock) setEditLock(rec.id, false)
      setDraft({})
    },
  }
}
