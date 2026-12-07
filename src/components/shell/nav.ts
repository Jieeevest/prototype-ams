import type { ReactNode } from 'react'

export interface NavItem {
  href: string
  label: string
  full?: string
  icon: string
  meaning: string
}

export interface NavSection {
  title: string
  step?: number
  picker?: ReactNode
  items: NavItem[]
}

export function navTarget(sections: NavSection[], path: string) {
  let best: string | undefined
  for (const section of sections)
    for (const item of section.items)
      if ((path === item.href || path.startsWith(`${item.href}/`)) && (!best || item.href.length > best.length)) best = item.href
  return best
}

export function breadcrumb(sections: NavSection[], path: string, fallback: string) {
  const href = navTarget(sections, path)
  const section = sections.find((s) => s.items.some((i) => i.href === href))
  const item = section?.items.find((i) => i.href === href)
  return item ? { section: section?.title, page: item.label } : { page: fallback }
}
