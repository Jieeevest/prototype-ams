import { useEffect, useState } from 'react'
import { toast } from '../components/ui/Toast'
import { collection, store } from './store'
import { setEditLock } from './workflow'

export type Draft = Record<string, unknown>

export function useDraft(rec: { id: string; editLock?: unknown } | undefined) {
  const [draft, setDraft] = useState<Draft>({})
  useEffect(() => setDraft({}), [rec?.id])
  return {
    draft,
    get(key: string, fallback: string | number = ''): string {
      const value = key in draft ? draft[key] : (rec as Draft | undefined)?.[key]
      return String(value ?? fallback)
    },
    set: (key: string, value: unknown) => {
      if (rec && !rec.editLock) setEditLock(rec.id, true)
      setDraft((d) => ({ ...d, [key]: value }))
    },
    dirty: Object.keys(draft).length > 0,
    clear: () => {
      if (rec?.editLock) setEditLock(rec.id, false)
      setDraft({})
    },
  }
}

export function saveDraft<T extends { id: string }>(
  coll: string,
  id: string,
  draft: Draft,
  apply?: (rec: T, draft: Draft) => void,
  message = 'Draft saved.',
) {
  store.update((d) => {
    const rec = collection<T>(d, coll).find((r) => r.id === id)
    if (!rec) return
    if (apply) apply(rec, draft)
    else Object.assign(rec, draft)
    delete (rec as { editLock?: unknown }).editLock
  })
  toast({ tone: 'ok', title: 'Saved', message })
}
