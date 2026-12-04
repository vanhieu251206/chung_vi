import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Page } from 'konsta/react'
import { Inbox } from 'lucide-react'
import { useMyGroups } from '@/data/me'
import type { Payment } from '@/data/types'
import { ActivityRow } from '@/components/ActivityRow'
import { MainTabbar } from '@/components/layout/Tabbar'
import { MintTop, Panel, PanelSheet, Row, WhiteCard } from '@/components/ui/rows'
import { Avatar, Empty, Loading, Money, PageTitle, Wrap } from '@/components/ui/base'
import { HIDE_KEY } from '@/lib/money'
import { timeAgo } from '@/lib/date'

const FILTERS = [
  ['all', 'Tất cả', () => true],
  ['expense', 'Khoản chi', (t: string) => t.startsWith('expense_')],
  ['payment', 'Thanh toán', (t: string) => t.startsWith('payment_')],
  ['group', 'Thành viên', (t: string) => !t.startsWith('expense_') && !t.startsWith('payment_')],
] as const

/** Tab Hoạt động: việc cần bạn xử lý + lịch sử mọi nhóm */
export default function ActivityPage() {
  const { list, recent, toConfirm, waiting, memberName, groupName } = useMyGroups()
  const [f, setF] = useState<(typeof FILTERS)[number][0]>('all')
  const nav = useNavigate()
  const hide = localStorage.getItem(HIDE_KEY) === '1'
  const money = (n: number) => (hide ? '••••' : <Money value={n} />)

  // mở tab Công nợ của nhóm (nơi xác nhận / huỷ thanh toán)
  const openDebts = (gid: string) => { sessionStorage.setItem('tab-' + gid, 'debts'); nav('/g/' + gid) }
  const pay = (p: Payment, mine: boolean) => {
    const who = memberName[mine ? p.to_member_id : p.from_member_id] || '?'
    return (
      <Row key={p.id} onClick={() => openDebts(p.group_id)}
        media={<Avatar name={who} size={40} />}
        title={mine ? `Bạn đã trả ${who}` : `${who} báo đã trả bạn`}
        sub={<>{groupName[p.group_id]} · {timeAgo(p.created_at)}</>}
        right={<>
          <span className={'block text-[15px] font-semibold ' + (mine ? '' : 'text-primary')}>{money(p.amount)}</span>
          <span className={'block text-[12px] ' + (mine ? 'opacity-50' : 'font-medium text-amber-600')}>{mine ? 'chờ xác nhận' : 'xác nhận ›'}</span>
        </>} />
    )
  }
  const test = FILTERS.find((x) => x[0] === f)![2]
  const items = recent.filter((a) => test(a.type))

  return (
    <Page className="pb-28 max-md:!bg-white md:pb-10 max-md:dark:!bg-neutral-950">
      <Wrap>
        <PageTitle title="Hoạt động" />
        <MintTop tab title="Hoạt động">
          <WhiteCard className="grid grid-cols-2 p-5 pb-4">
            <div className="min-w-0">
              <div className="text-[13px] opacity-60">Cần bạn xác nhận</div>
              <div className={'text-[22px] leading-tight font-bold ' + (toConfirm.length ? 'text-amber-600' : 'opacity-40')}>{toConfirm.length}</div>
              <div className="text-[12px] opacity-50">khoản thanh toán</div>
            </div>
            <div className="min-w-0 border-l border-black/[.06] pl-4 dark:border-white/10">
              <div className="text-[13px] opacity-60">Bạn đang chờ</div>
              <div className={'text-[22px] leading-tight font-bold ' + (waiting.length ? '' : 'opacity-40')}>{waiting.length}</div>
              <div className="text-[12px] opacity-50">người nhận xác nhận</div>
            </div>
          </WhiteCard>
        </MintTop>
        <PanelSheet>
          {!list && <Loading />}
          {toConfirm.length > 0 && (
            <Panel title={<span className="flex items-center gap-2">Cần bạn xử lý
              <span className="rounded-full bg-red-500 px-2 text-[12px] leading-5 text-white">{toConfirm.length}</span></span>}>
              {toConfirm.map((p) => pay(p, false))}
            </Panel>
          )}
          {waiting.length > 0 && (
            <Panel title="Đang chờ người nhận xác nhận">{waiting.map((p) => pay(p, true))}</Panel>
          )}

          {list && list.length > 0 && (
            <Panel title="Lịch sử">
              <div className="flex gap-2 overflow-x-auto px-2 pt-1 pb-2">
                {FILTERS.map(([k, label]) => (
                  <button key={k} onClick={() => setF(k)}
                    className={'shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors '
                      + (f === k ? 'bg-primary text-white' : 'bg-black/5 dark:bg-white/10')}>{label}</button>
                ))}
              </div>
              {items.length === 0
                ? <Empty icon={<Inbox className="h-8 w-8" />} text="Chưa có hoạt động" />
                : items.map((a) => <ActivityRow key={a.id} a={a} group={groupName[a.group_id]} hide={hide} onClick={() => nav('/g/' + a.group_id)} />)}
            </Panel>
          )}
          {list?.length === 0 && <Empty icon={<Inbox className="h-8 w-8" />} text="Tham gia một nhóm để xem hoạt động." />}
        </PanelSheet>
      </Wrap>

      <MainTabbar active="activity" />
    </Page>
  )
}
