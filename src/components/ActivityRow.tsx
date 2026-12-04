import { Ban, CircleCheck, CircleX, Clock, DoorOpen, Hand, Pencil, ReceiptText, Sparkles, Trash2, UserRound } from 'lucide-react'
import type { Activity } from '@/data/types'
import { timeAgo } from '@/lib/date'
import { Money } from '@/components/ui/base'

const ACT: Record<string, [typeof Sparkles, string]> = {
  group_created: [Sparkles, 'text-violet-500 bg-violet-500/10'],
  member_joined: [Hand, 'text-sky-500 bg-sky-500/10'],
  member_left: [DoorOpen, 'text-neutral-500 bg-neutral-500/10'],
  member_removed: [Ban, 'text-red-500 bg-red-500/10'],
  virtual_member_created: [UserRound, 'text-sky-500 bg-sky-500/10'],
  expense_created: [ReceiptText, 'text-primary bg-primary/10'],
  expense_updated: [Pencil, 'text-amber-500 bg-amber-500/10'],
  expense_deleted: [Trash2, 'text-red-500 bg-red-500/10'],
  payment_created: [Clock, 'text-amber-500 bg-amber-500/10'],
  payment_confirmed: [CircleCheck, 'text-primary bg-primary/10'],
  payment_rejected: [CircleX, 'text-red-500 bg-red-500/10'],
}

/** Icon tròn theo loại hoạt động */
export function ActivityIcon({ type }: { type: string }) {
  const [Icon, cls] = ACT[type] || [Sparkles, 'opacity-50 bg-black/5']
  return (
    <div className={'flex h-9 w-9 items-center justify-center rounded-full ' + cls}>
      <Icon className="h-[18px] w-[18px]" />
    </div>
  )
}

/** Một dòng hoạt động: icon | tiêu đề + nhóm · thời gian | số tiền */
export function ActivityRow({ a, group, hide, onClick }: { a: Activity; group?: string; hide?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-black/[.04] active:bg-black/[.06] dark:hover:bg-white/5">
      <ActivityIcon type={a.type} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[15px]">{a.title}</span>
        <span className="block truncate text-[13px] opacity-55">{group ? group + ' · ' : ''}{timeAgo(a.created_at)}</span>
      </span>
      {a.amount != null && <span className="shrink-0 text-[14px] font-semibold">{hide ? '••••' : <Money value={a.amount} />}</span>}
    </Tag>
  )
}
