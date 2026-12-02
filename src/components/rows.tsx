import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import type { MyGroupSummary, Person } from '../data'
import { Avatar, Money } from './ui'

const HID = <span className="tracking-widest">••••</span>

/** Số tiền có dấu + màu: dương xanh (được nhận), âm đỏ (bạn nợ), 0 xám */
export function Signed({ value, hide, className = '' }: { value: number; hide?: boolean; className?: string }) {
  const c = value > 0 ? 'text-primary' : value < 0 ? 'text-red-500' : 'opacity-50'
  return <span className={'font-semibold ' + c + ' ' + className}>{hide ? HID : <Money value={value} sign />}</span>
}

/** Hàng bấm được: media | tiêu đề + phụ | phải | › */
export function Row({ media, title, sub, right, onClick }: { media: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-black/[.04] active:bg-black/[.06] dark:hover:bg-white/5">
      {media}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{title}</span>
        {sub && <span className="flex items-center gap-1.5 truncate text-[13px] opacity-55">{sub}</span>}
      </span>
      {right && <span className="shrink-0 text-right">{right}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 opacity-30" />
    </button>
  )
}

export function GroupRow({ g, hide, onClick }: { g: MyGroupSummary; hide?: boolean; onClick: () => void }) {
  const n = g.owedToMe - g.iOwe
  return (
    <Row onClick={onClick} media={<Avatar name={g.group.name} size={44} />} title={g.group.name}
      sub={<>{g.memberCount} thành viên
        {g.pendingForMe > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] leading-[18px] font-semibold text-white opacity-100">{g.pendingForMe} chờ duyệt</span>}</>}
      right={<>
        <span className="block text-[12px] opacity-50">{n > 0 ? 'được nhận' : n < 0 ? 'bạn nợ' : 'đã cân'}</span>
        <Signed value={n} hide={hide} className="text-[15px]" />
      </>} />
  )
}

export function PersonRow({ p, hide, sub, onClick }: { p: Person; hide?: boolean; sub: ReactNode; onClick: () => void }) {
  return (
    <Row onClick={onClick} media={<Avatar name={p.name} url={p.avatar} size={44} virtual={p.virtual} />} title={p.name} sub={sub}
      right={<>
        <span className="block text-[12px] opacity-50">{p.net > 0 ? 'nợ bạn' : 'bạn nợ'}</span>
        <Signed value={p.net} hide={hide} className="text-[15px]" />
      </>} />
  )
}

/** Khối nội dung: phẳng trên điện thoại (nằm trong tấm trắng), thẻ trắng trên máy tính */
export function Panel({ title, right, className = '', children }: { title: ReactNode; right?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={'md:rounded-3xl md:bg-white md:p-2 md:shadow-sm md:ring-1 md:ring-black/5 md:dark:bg-neutral-900 md:dark:ring-white/10 ' + className}>
      <div className="flex items-center justify-between px-3 pt-1 pb-1.5">
        <h2 className="text-[18px] font-bold">{title}</h2>{right}
      </div>
      {children}
    </section>
  )
}
