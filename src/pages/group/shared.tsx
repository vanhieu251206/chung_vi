import { type ReactNode } from 'react'
import { useGroupView } from '@/data/group'

export type Tab = 'expenses' | 'debts' | 'members' | 'activity'
export type View = NonNullable<ReturnType<typeof useGroupView>>

export const TABS = [['expenses', 'Khoản chi'], ['debts', 'Công nợ'], ['members', 'Thành viên'], ['activity', 'Hoạt động']] as const

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="mx-4 my-2 text-center text-[13px] opacity-50">{children}</p>
)
