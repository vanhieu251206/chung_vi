import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, Page } from 'konsta/react'
import { ClipboardCheck, HandCoins, Plus, ReceiptText, UserPlus } from 'lucide-react'
import { useGroupData, useGroupView, type GroupData } from '@/data/group'
import { useAuth } from '@/lib/auth'
import { trackEvent } from '@/lib/analytics'
import { Avatar, Money, useMinWidth, useToast, Wrap } from '@/components/ui/base'
import { MintStatus, MintTop, WhiteCard, WhiteSheet } from '@/components/ui/rows'
import { inviteLink } from '@/lib/link'
import { SettleSheet } from '@/components/Settle'
import type { Group } from '@/data/types'
import { type Tab, type View, TABS } from './shared'
import { ExpensesTab } from './ExpensesTab'
import { DebtsTab } from './DebtsTab'
import { MembersTab } from './MembersTab'
import { ActivityTab } from './ActivityTab'

/** Gửi link mời (share sheet của máy, không có thì copy) */
function useShareInvite(group: Group) {
  const toast = useToast()
  const { session } = useAuth()
  return async () => {
    trackEvent('invite_share', group.id)
    const link = inviteLink(group.invite_code, session?.user.id)
    const text = `Tham gia nhóm "${group.name}" trên Chung Ví. Mã mời: ${group.invite_code}`
    if (navigator.share) {
      try { await navigator.share({ title: 'Chung Ví', text, url: link }) } catch { /* huỷ */ }
    } else {
      await navigator.clipboard.writeText(`${text}\n${link}`)
      toast('Đã copy link mời')
    }
  }
}

export default function GroupPage() {
  const { gid } = useParams()
  const { data, error, reload } = useGroupData(gid)
  const v = useGroupView(data)
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('tab-' + gid) as Tab) || 'expenses')
  const nav = useNavigate()
  const xl = useMinWidth(1280) // máy tính rộng: Công nợ luôn hiện ở cột phải

  const pick = (t: Tab) => { setTab(t); sessionStorage.setItem('tab-' + gid, t) }

  if (error) return (
    <MintStatus title="Nhóm" onBack={() => nav('/')}>
      <div className="py-4 text-center">
        <p className="text-red-500">{error}</p>
        <Button rounded tonal className="mt-3" onClick={() => nav('/')}>Về trang chủ</Button>
      </div>
    </MintStatus>
  )
  if (!data || !v) return <MintStatus onBack={() => nav('/')} />
  return <GroupView data={data} v={v} xl={xl} tab={tab} pick={pick} reload={reload} />
}

function GroupView({ data, v, xl, tab, pick, reload }:
  { data: GroupData; v: View; xl: boolean; tab: Tab; pick: (t: Tab) => void; reload: () => void }) {
  const nav = useNavigate()
  const share = useShareInvite(data.group)
  const gid = data.group.id
  const cur: Tab = xl && tab === 'debts' ? 'expenses' : tab
  const addExpense = () => nav(`/g/${gid}/expense/new`)
  const net = v.owedToMe - v.iOwe
  // Trang chủ bấm "Chốt sổ" → mở thẳng sheet chốt sổ
  const loc = useLocation()
  const [settle, setSettle] = useState(() => !!(loc.state as { settle?: boolean } | null)?.settle)
  useEffect(() => { if (settle) nav('.', { replace: true, state: null }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const count = data.members.filter((m) => m.active).length

  return (
    <Page className="pb-10 max-md:!bg-white max-md:dark:!bg-neutral-950">
      <Wrap className="xl:max-w-6xl">
        {/* ---- Vùng mint: tên nhóm + số dư + nút tắt ---- */}
        <MintTop onBack={() => nav('/')} backOnDesktop={false} className="md:pb-4"
          media={<Avatar name={data.group.name} size={40} />}
          title={<>
            <div className="truncate text-[18px] leading-tight font-bold">{data.group.name}</div>
            <div className="text-[13px] font-normal opacity-60">{count} thành viên</div>
          </>}
          right={v.me && <span className="hidden md:block">
            <Button rounded inline onClick={addExpense}><Plus className="mr-1 h-4 w-4" />Thêm khoản chi</Button>
          </span>}>
          <WhiteCard className="p-5 pb-4">
            <div className="text-[14px] opacity-60">{net > 0 ? 'Bạn được nhận' : net < 0 ? 'Bạn đang nợ' : 'Số dư của bạn'}</div>
            <div className={'text-[30px] leading-tight font-bold tracking-tight ' + (net < 0 ? 'text-red-500' : '')}>
              {net === 0 ? 'Đã cân 🎉' : <Money value={Math.abs(net)} />}
            </div>
            <div className="mt-3 grid grid-cols-3 border-t border-black/[.06] pt-3 dark:border-white/10">
              <Stat label="Bạn nợ" value={v.iOwe} cls="text-red-500" />
              <Stat label="Được nhận" value={v.owedToMe} cls="text-primary" border />
              <Stat label="Tổng chi nhóm" value={v.totalSpent} border />
            </div>
          </WhiteCard>

          {v.me && (
            <div className="mt-4 grid grid-cols-4 gap-1">
              <Quick icon={<ReceiptText />} label="Thêm chi" onClick={addExpense} />
              <Quick icon={<HandCoins />} label="Trả nợ" onClick={() => (xl ? null : pick('debts'))} dot={v.needMyConfirm.length > 0} />
              <Quick icon={<UserPlus />} label="Mời bạn" onClick={share} />
              <Quick icon={<ClipboardCheck />} label="Chốt sổ" onClick={() => setSettle(true)} />
            </div>
          )}
        </MintTop>

        {/* ---- Tấm trắng: tab + nội dung (máy tính: thẻ, xl thêm cột Công nợ) ---- */}
        <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] xl:items-start xl:gap-6 xl:px-4">
          <WhiteSheet className="min-w-0 px-2 pt-4 md:p-2 xl:mx-0">
            <div className="flex gap-2 overflow-x-auto px-2 pb-2 md:pt-2">
              {TABS.filter(([k]) => !(xl && k === 'debts')).map(([k, l]) => (
                <button key={k} onClick={() => pick(k)}
                  className={'relative shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium min-[400px]:text-[14px] transition-colors '
                    + (cur === k ? 'bg-primary text-white' : 'bg-black/5 dark:bg-white/10')}>
                  {l}
                  {k === 'debts' && v.needMyConfirm.length > 0 &&
                    <span className="absolute top-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500 dark:border-neutral-950" />}
                </button>
              ))}
            </div>
            <div key={cur} className="fade-up">
              {cur === 'expenses' && <ExpensesTab data={data} v={v} reload={reload} />}
              {cur === 'debts' && <DebtsTab data={data} v={v} />}
              {cur === 'members' && <MembersTab data={data} v={v} reload={reload} share={share} />}
              {cur === 'activity' && <ActivityTab data={data} />}
            </div>
          </WhiteSheet>
          {xl && (
            <section className="mt-4 min-w-0 rounded-3xl bg-white p-2 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
              <div className="flex items-center gap-1.5 px-3 pt-2 text-[18px] font-bold">Công nợ
                {v.needMyConfirm.length > 0 && <span className="h-2 w-2 rounded-full bg-red-500" />}</div>
              <DebtsTab data={data} v={v} />
            </section>
          )}
        </div>
      </Wrap>
      <SettleSheet data={data} v={v} opened={settle} onClose={() => setSettle(false)} />
    </Page>
  )
}

const Stat = ({ label, value, cls = '', border }: { label: string; value: number; cls?: string; border?: boolean }) => (
  <div className={'min-w-0 ' + (border ? 'border-l border-black/[.06] pl-3 dark:border-white/10' : '')}>
    <div className="truncate text-[12px] opacity-55">{label}</div>
    <Money value={value} className={'block truncate text-[15px] font-semibold ' + cls} />
  </div>
)

function Quick({ icon, label, onClick, dot }: { icon: ReactNode; label: string; onClick: () => void; dot?: boolean }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 py-1 transition-transform active:scale-95">
      <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white text-primary shadow-[0_2px_6px_rgba(15,92,70,.12)] dark:bg-neutral-900 [&>svg]:h-[22px] [&>svg]:w-[22px]">
        {icon}
        {dot && <span className="absolute top-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-red-500" />}
      </span>
      <span className="text-[13px] font-medium">{label}</span>
    </button>
  )
}
