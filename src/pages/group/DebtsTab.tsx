import { useNavigate } from 'react-router-dom'
import { Button } from 'konsta/react'
import { ArrowRight, Clock, Sparkles } from 'lucide-react'
import { type GroupData } from '@/data/group'
import { rpc } from '@/lib/supabase'
import { Avatar, Empty, Money, useAction } from '@/components/ui/base'
import { Row, Signed, Sub } from '@/components/ui/rows'
import { fmt } from '@/lib/money'
import { timeAgo } from '@/lib/date'
import { type View, Note } from './shared'

/* ------------------------------ Công nợ ------------------------------ */
export function DebtsTab({ data, v }: { data: GroupData; v: View }) {
  const gid = data.group.id
  const nav = useNavigate()
  const { busy, run } = useAction()
  const others = [...v.withMe.entries()].sort((a, b) => (b[1].theyOwe - b[1].iOwe) - (a[1].theyOwe - a[1].iOwe))
  const myPendingOut = v.me ? v.pending.filter((p) => p.from_member_id === v.me!.id) : []
  const confirmed = data.payments.filter((p) => p.status === 'confirmed').length

  return (
    <>
      {v.needMyConfirm.length > 0 && <>
        <Sub>Chờ bạn xác nhận</Sub>
        {v.needMyConfirm.map((p) => {
          const m = v.byId[p.from_member_id]
          return (
            <div key={p.id} className="mx-1 my-2 space-y-3 rounded-2xl bg-amber-500/[.08] p-3 ring-1 ring-amber-500/30">
              <div className="flex items-center gap-3">
                <Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={40} />
                <div className="min-w-0 flex-1">
                  <div><b>{m?.display_name}</b> báo đã trả bạn</div>
                  <div className="truncate text-[13px] opacity-55">{timeAgo(p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
                </div>
                <Money value={p.amount} className="text-[17px] font-bold text-primary" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button rounded tonal disabled={busy} className="!bg-red-500/10 !text-red-500"
                  onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: false, p_note: '' }), 'Đã từ chối')}>
                  Chưa nhận
                </Button>
                <Button rounded disabled={busy}
                  onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: true, p_note: '' }), 'Đã xác nhận')}>
                  Đã nhận tiền
                </Button>
              </div>
            </div>
          )
        })}
      </>}

      {myPendingOut.length > 0 && <>
        <Sub>Bạn đã báo trả · chờ xác nhận</Sub>
        {myPendingOut.map((p) => (
          <Row key={p.id} onClick={() => nav(`/g/${gid}/pair/${p.to_member_id}`)}
            media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10"><Clock className="h-5 w-5 text-amber-500" /></span>}
            title={<>Trả cho {v.byId[p.to_member_id]?.display_name}</>}
            right={<span className="tabular font-semibold text-amber-600">{fmt(p.amount)}</span>} />
        ))}
      </>}

      <Sub>Của bạn</Sub>
      {!v.me ? <Note>Bạn không còn trong nhóm.</Note> : others.length === 0
        ? <Empty icon={<Sparkles className="h-8 w-8" />} text="Bạn không nợ ai và không ai nợ bạn" />
        : others.map(([mid, x]) => {
          const m = v.byId[mid]
          const n = x.theyOwe - x.iOwe
          return (
            <Row key={mid} onClick={() => nav(`/g/${gid}/pair/${mid}`)}
              media={<Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={40} virtual={!m?.user_id} />}
              title={m?.display_name}
              sub={<span className="tabular">
                {x.iOwe > 0 && <>Bạn nợ {fmt(x.iOwe)}</>}
                {x.iOwe > 0 && x.theyOwe > 0 && ' · '}
                {x.theyOwe > 0 && <>Nợ bạn {fmt(x.theyOwe)}</>}
              </span>}
              right={<>
                <span className="block text-[12px] opacity-50">{n > 0 ? 'nợ bạn' : n < 0 ? 'bạn nợ' : 'đã cân'}</span>
                <Signed value={n} className="text-[15px]" />
              </>} />
          )
        })}

      <Sub>Toàn nhóm</Sub>
      {v.pairs.length === 0 ? <Note>Không còn công nợ</Note> : v.pairs.map((p) => (
        <div key={p.from + p.to} className="flex items-center gap-2 px-3 py-2 text-[15px]">
          <span className="min-w-0 flex-1 truncate">
            <b>{v.byId[p.from]?.display_name}</b>
            <ArrowRight className="mx-1.5 inline h-4 w-4 opacity-40" />
            <b>{v.byId[p.to]?.display_name}</b>
          </span>
          <span className="tabular shrink-0 font-semibold">{fmt(p.total)}</span>
        </div>
      ))}
      {confirmed > 0 && v.me && <Note>{confirmed} khoản thanh toán đã xác nhận · xem chi tiết trong từng người</Note>}
    </>
  )
}
