import type { ReactNode } from 'react'

export interface NavItem {
  href: string
  label: string
  full?: string
  icon: string
  meaning: string
  picker?: ReactNode
  badge?: number
  children?: NavItem[]
}

export interface NavSection {
  title: string
  picker?: ReactNode
  items: NavItem[]
}

export const flatItems = (items: NavItem[]): NavItem[] => items.flatMap((item) => [item, ...flatItems(item.children ?? [])])

export function navTarget(sections: NavSection[], path: string) {
  let best: string | undefined
  for (const section of sections)
    for (const item of flatItems(section.items))
      if ((path === item.href || path.startsWith(`${item.href}/`)) && (!best || item.href.length > best.length)) best = item.href
  return best
}

export function breadcrumb(sections: NavSection[], path: string, fallback: string) {
  const href = navTarget(sections, path)
  for (const section of sections)
    for (const item of section.items) {
      if (item.href === href) return { section: section.title, page: item.label }
      const child = flatItems(item.children ?? []).find((c) => c.href === href)
      if (child) return { section: item.label, page: child.label }
    }
  return { page: fallback }
}
