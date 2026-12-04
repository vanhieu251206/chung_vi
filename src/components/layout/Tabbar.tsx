import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronLeft, HandCoins, House, Plus, ReceiptText, Ticket, UserRound, UsersRound, Wallet } from 'lucide-react'
import { useMyGroups } from '@/data/me'
import { Sheet, useToast } from '@/components/ui/base'
import { GroupRow } from '@/components/ui/rows'

export type TabKey = 'home' | 'debts' | 'activity' | 'me'
const LAST_KEY = 'chungvi.lastGroup'

/** Thanh tab dưới đáy (điện thoại): 4 tab + nút (+) ở giữa mở menu tạo nhanh */
export function MainTabbar({ active }: { active: TabKey }) {
  const nav = useNavigate()
  const toast = useToast()
  const { list, toConfirm } = useMyGroups()
  const [menu, setMenu] = useState<null | 'main' | 'pick'>(null)

  const go = (path: string, state?: unknown) => { setMenu(null); nav(path, { state }) }
  const addExpense = () => {
    if (!list) return toast('Đang tải danh sách nhóm, thử lại sau giây lát')
    if (!list.length) { setMenu(null); return toast('Tạo hoặc tham gia một nhóm trước', 'err') }
    if (list.length === 1) return go(`/g/${list[0].group.id}/expense/new`)
    setMenu('pick')
  }
  // nhóm dùng gần nhất lên đầu
  const last = localStorage.getItem(LAST_KEY)
  const groups = [...(list ?? [])].sort((a, b) => Number(b.group.id === last) - Number(a.group.id === last))

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[.07] bg-white/95 backdrop-blur-xl md:hidden dark:border-white/10 dark:bg-neutral-950/90"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 8px)' }}>
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-2">
          <Tab icon={<House />} label="Trang chủ" on={active === 'home'} onClick={() => nav('/')} />
          <Tab icon={<Wallet />} label="Công nợ" on={active === 'debts'} onClick={() => nav('/debts')} />
          <div className="flex justify-center pt-0.5">
            <button onClick={() => setMenu('main')} aria-label="Thêm mới"
              className="flex h-10 w-[52px] items-center justify-center rounded-[14px] bg-primary text-white shadow-[0_4px_12px_-4px] shadow-primary/70 transition-transform active:scale-95">
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </button>
          </div>
          <Tab icon={<Bell />} label="Hoạt động" on={active === 'activity'} onClick={() => nav('/activity')} badge={toConfirm.length} />
          <Tab icon={<UserRound />} label="Tài khoản" on={active === 'me'} onClick={() => nav('/profile')} />
        </div>
      </nav>

      <Sheet opened={menu !== null} onClose={() => setMenu(null)}
        title={menu === 'pick'
          ? <span className="relative block">
            <button onClick={() => setMenu('main')} aria-label="Quay lại" className="absolute top-1/2 left-0 -translate-y-1/2 rounded-full p-1 opacity-60 md:hidden">
              <ChevronLeft className="h-5 w-5" />
            </button>Chọn nhóm</span>
          : 'Thêm mới'}>
        {menu === 'pick'
          ? <div className="px-2 pt-1">
            {groups.map((g) => <GroupRow key={g.group.id} g={g}
              onClick={() => { localStorage.setItem(LAST_KEY, g.group.id); go(`/g/${g.group.id}/expense/new`) }} />)}
          </div>
          : <div className="space-y-1 px-3 pt-2">
            <MenuItem icon={<ReceiptText />} tone="bg-primary/10 text-primary" title="Thêm khoản chi" sub="Ghi khoản vừa chi, app tự chia" onClick={addExpense} />
            <MenuItem icon={<HandCoins />} tone="bg-amber-500/10 text-amber-600" title="Ghi nhận đã trả" sub="Báo bạn đã trả nợ cho ai đó" onClick={() => go('/debts')} />
            <MenuItem icon={<UsersRound />} tone="bg-sky-500/10 text-sky-600" title="Tạo nhóm" sub="Phòng trọ, chuyến đi, nhóm bạn…" onClick={() => go('/', { sheet: 'create' })} />
            <MenuItem icon={<Ticket />} tone="bg-violet-500/10 text-violet-600" title="Nhập mã mời" sub="Tham gia nhóm bạn bè đã tạo" onClick={() => go('/', { sheet: 'join' })} />
          </div>}
      </Sheet>
    </>
  )
}

function Tab({ icon, label, on, onClick, badge }: { icon: ReactNode; label: string; on: boolean; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} aria-current={on ? 'page' : undefined}
      className={'relative flex flex-col items-center gap-0.5 text-[11px] ' + (on ? 'font-semibold text-primary' : 'text-black/55 dark:text-white/55')}>
      <span className={'flex h-8 w-14 items-center justify-center rounded-full transition-colors [&>svg]:h-[22px] [&>svg]:w-[22px] ' + (on ? 'bg-primary/12' : '')}>
        {icon}
      </span>
      {!!badge && <span className="absolute -top-1 left-1/2 ml-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-semibold text-white dark:border-neutral-950">{badge}</span>}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  )
}

function MenuItem({ icon, tone, title, sub, onClick }: { icon: ReactNode; tone: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-black/5 active:bg-black/5 dark:hover:bg-white/5">
      <span className={'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl [&>svg]:h-[22px] [&>svg]:w-[22px] ' + tone}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold">{title}</span>
        <span className="block text-[13px] opacity-55">{sub}</span>
      </span>
    </button>
  )
}
