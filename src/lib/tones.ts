export type Tone = 'ok' | 'green' | 'rev' | 'idle' | 'grey' | 'bad' | 'red' | 'back' | 'amber' | 'blue' | 'orange' | 'teal' | 'closed' | 'void'

export const STATUS_TONE: Record<string, Tone> = {
  Approved: 'ok',
  Closed: 'closed',
  Done: 'ok',
  Active: 'ok',
  'In Review': 'rev',
  Open: 'rev',
  'In Progress': 'rev',
  New: 'idle',
  Draft: 'idle',
  Inactive: 'idle',
  Canceled: 'void',
  Rejected: 'back',
}

export const SEVERITY_TONE: Record<string, Tone> = {}

export const WORKFLOW_STATUSES = new Set(Object.keys(STATUS_TONE))

export function registerWorkflowStatuses(list: string[]) {
  list.forEach((status) => WORKFLOW_STATUSES.add(status))
}

export function registerTones(status: Record<string, Tone>, severity: Record<string, Tone> = {}) {
  Object.assign(STATUS_TONE, status)
  Object.assign(SEVERITY_TONE, severity)
}

export const TONE_VARS: Record<Tone, string> = {
  ok: '[--t:var(--color-green-500)] [--tl:var(--color-green-100)]',
  green: '[--t:var(--color-green-500)] [--tl:var(--color-green-100)]',
  rev: '[--t:var(--color-sky-500)] [--tl:var(--color-tone-info-bg)]',
  idle: '[--t:var(--color-gray-300)] [--tl:var(--color-canvas)]',
  grey: '[--t:var(--color-gray-300)] [--tl:var(--color-canvas)]',
  bad: '[--t:var(--color-red-500)] [--tl:var(--color-red-50)]',
  red: '[--t:var(--color-red-500)] [--tl:var(--color-red-50)]',
  back: '[--t:var(--color-amber-400)] [--tl:var(--color-amber-100)]',
  amber: '[--t:var(--color-amber-400)] [--tl:var(--color-amber-100)]',
  blue: '[--t:var(--color-brand-600)] [--tl:var(--color-brand-100)]',
  orange: '[--t:var(--color-brand-800)] [--tl:var(--color-brand-100)]',
  teal: '[--t:var(--color-teal-600)] [--tl:var(--color-teal-50)]',
  closed: '[--t:var(--color-gray-700)] [--tl:var(--color-line)]',
  void: '[--t:var(--color-gray-300)] [--tl:var(--color-canvas)]',
}

export const TONE_CLASS: Record<Tone, string> = {
  ok: 'text-tone-success-fg bg-tone-success-bg',
  green: 'text-tone-success-fg bg-tone-success-bg',
  rev: 'text-tone-info-fg bg-tone-info-bg',
  idle: 'text-tone-neutral-fg bg-tone-neutral-bg',
  grey: 'text-tone-neutral-fg bg-tone-neutral-bg',
  bad: 'text-tone-danger-fg bg-tone-danger-bg',
  red: 'text-red-700 bg-red-50',
  back: 'text-tone-warn-fg bg-tone-warn-bg',
  amber: 'text-tone-warn-fg bg-tone-warn-bg',
  blue: 'text-tone-brand-fg bg-tone-brand-bg',
  orange: 'text-brand-800 bg-brand-50',
  teal: 'text-teal-600 bg-teal-50',
  closed: 'text-ink bg-line-strong',
  void: 'text-gray-500 bg-canvas line-through',
}

export const TONE_ICON: Partial<Record<Tone, string>> = { ok: 'check', rev: 'clock', bad: 'x', back: 'left', closed: 'lock', void: 'x' }
