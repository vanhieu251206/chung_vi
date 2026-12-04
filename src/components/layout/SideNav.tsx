import { useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChartColumn, House, Plus, Ticket, UserRound, Wallet } from 'lucide-react'
import { useIsAdmin } from '@/lib/analytics'
import { useAuth } from '@/lib/auth'
import { useMyGroups } from '@/data/me'
import { Avatar, Money } from '@/components/ui/base'

/** Sidebar cho tablet / máy tính (≥ 768px) — thay cho thanh tab dưới đáy */
export default function SideNav() {
  const { profile, session } = useAuth()
  const { list, toConfirm, reload } = useMyGroups()
  const { pathname } = useLocation()
  const nav = useNavigate()
  const admin = useIsAdmin(session?.user.id)
  const activeGid = pathname.match(/^\/g\/([^/]+)/)?.[1]

  // đổi trang (vừa tạo / rời / tham gia nhóm…) → làm mới danh sách
  useEffect(() => { reload() }, [pathname, reload])

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-black/10 bg-[#f7f7f8] pt-safe md:flex dark:border-white/10 dark:bg-neutral-950">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="h-9 w-9 rounded-[10px] shadow-md shadow-primary/30" />
        <span className="text-[19px] font-bold tracking-tight">Chung Ví</span>
      </div>

      <nav className="space-y-0.5 px-3">
        <Item icon={<House className="h-5 w-5" />} label="Tổng quan" active={pathname === '/'} onClick={() => nav('/')} />
        <Item icon={<Wallet className="h-5 w-5" />} label="Công nợ" active={pathname === '/debts'} onClick={() => nav('/debts')} />
        <Item icon={<Bell className="h-5 w-5" />} label="Hoạt động" active={pathname === '/activity'} onClick={() => nav('/activity')}
          after={toConfirm.length > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[11px] leading-[18px] font-semibold text-white">{toConfirm.length}</span>} />
        {admin && <Item icon={<ChartColumn className="h-5 w-5" />} label="Quản trị" active={pathname === '/admin'} onClick={() => nav('/admin')} />}
        <Item icon={<Ticket className="h-5 w-5" />} label="Nhập mã mời" onClick={() => nav('/', { state: { sheet: 'join' } })} />
      </nav>

      <div className="mt-5 mb-1 flex items-center justify-between pr-3 pl-6">
        <span className="text-[12px] font-semibold tracking-wide uppercase opacity-45">Nhóm của bạn</span>
        <button onClick={() => nav('/', { state: { sheet: 'create' } })} aria-label="Tạo nhóm" title="Tạo nhóm"
          className="rounded-lg p-1 text-primary hover:bg-primary/10">
          <Plus className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {list?.length === 0 && <p className="px-3 py-2 text-[13px] opacity-50">Chưa có nhóm nào</p>}
        {list?.map((g) => {
          const n = g.owedToMe - g.iOwe
          return (
            <Item key={g.group.id} active={g.group.id === activeGid} onClick={() => nav('/g/' + g.group.id)}
              icon={<Avatar name={g.group.name} size={30} />}
              label={g.group.name}
              after={g.pendingForMe > 0
                ? <span className="h-2 w-2 rounded-full bg-amber-500" />
                : n !== 0 && <Money value={n} className={'text-[12px] font-medium ' + (n > 0 ? 'text-primary' : 'text-red-500')} />} />
          )
        })}
      </div>

      <button onClick={() => nav('/profile')}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}
        className={'flex items-center gap-3 border-t border-black/10 px-4 pt-3.5 text-left dark:border-white/10 '
          + (pathname === '/profile' ? 'bg-primary/10' : 'hover:bg-black/5 dark:hover:bg-white/5')}>
        <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium">{profile?.display_name}</div>
          <div className="truncate text-[12px] opacity-50">{session?.user.email}</div>
        </div>
        <UserRound className="h-4 w-4 opacity-40" />
      </button>
    </aside>
  )
}

function Item({ icon, label, active, after, onClick }: { icon: ReactNode; label: ReactNode; active?: boolean; after?: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className={'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] transition-colors '
        + (active ? 'bg-primary/12 font-semibold text-primary' : 'hover:bg-black/5 dark:hover:bg-white/5')}>
      <span className="flex w-[30px] shrink-0 justify-center">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {after}
    </button>
  )
}
