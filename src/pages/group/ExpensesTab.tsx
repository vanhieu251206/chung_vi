import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Block, Button, Chip, List, ListItem } from 'konsta/react'
import { Pencil, ReceiptText, Trash2 } from 'lucide-react'
import { type GroupData } from '@/data/group'
import { rpc } from '@/lib/supabase'
import { Avatar, Empty, Money, SectionTitle, Sheet, useAction, useDialog } from '@/components/ui/base'
import { Row, Signed, Sub } from '@/components/ui/rows'
import { fmt, remain } from '@/lib/money'
import { fmtDate } from '@/lib/date'
import type { Expense } from '@/data/types'
import { type View, Note } from './shared'

/* ------------------------------ Khoản chi ------------------------------ */
export function ExpensesTab({ data, v, reload }: { data: GroupData; v: View; reload: () => void }) {
  const [sel, setSel] = useState<Expense | null>(null)
  if (!data.expenses.length) return <Empty icon={<ReceiptText className="h-8 w-8" />} text="Chưa có khoản chi nào. Bấm “Thêm chi” để ghi khoản đầu tiên." />

  const byMonth = new Map<string, Expense[]>()
  for (const e of data.expenses) {
    const k = e.expense_date.slice(0, 7)
    byMonth.set(k, [...(byMonth.get(k) || []), e])
  }
  return (
    <>
      {[...byMonth.entries()].map(([month, list]) => (
        <div key={month}>
          <Sub right={<span className="tabular text-[13px] opacity-55">{fmt(list.reduce((s, e) => s + e.amount, 0))}</span>}>
            Tháng {month.slice(5)}/{month.slice(0, 4)}
          </Sub>
          {list.map((e) => {
            const payer = v.byId[e.payer_member_id]
            const myShare = v.me ? data.shares.find((s) => s.expense_id === e.id && s.member_id === v.me!.id)?.share ?? 0 : 0
            const iPaid = v.me?.id === e.payer_member_id
            const mine = iPaid ? e.amount - myShare : -myShare
            return (
              <Row key={e.id} onClick={() => setSel(e)} chevron={false}
                media={<div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-primary/10 leading-none text-primary">
                  <b className="text-[16px]">{e.expense_date.slice(8, 10)}</b>
                  <span className="text-[10px] opacity-70">th{Number(e.expense_date.slice(5, 7))}</span>
                </div>}
                title={e.title}
                sub={<span className="tabular">{iPaid ? 'Bạn' : payer?.display_name} trả {fmt(e.amount)}</span>}
                right={mine === 0 && !iPaid
                  ? <span className="text-[13px] opacity-40">không tham gia</span>
                  : <>
                    <span className="block text-[12px] opacity-50">{mine > 0 ? 'cho mượn' : mine < 0 ? 'bạn nợ' : 'phần bạn'}</span>
                    <Signed value={mine} className="text-[15px]" />
                  </>} />
            )
          })}
        </div>
      ))}
      <ExpenseSheet data={data} v={v} expense={sel} onClose={() => setSel(null)} reload={reload} />
    </>
  )
}

function ExpenseSheet({ data, v, expense, onClose, reload }:
  { data: GroupData; v: View; expense: Expense | null; onClose: () => void; reload: () => void }) {
  const nav = useNavigate()
  const dialog = useDialog()
  const { busy, run } = useAction()
  const e = expense
  const shares = e ? data.shares.filter((s) => s.expense_id === e.id) : []
  const debts = e ? data.debts.filter((d) => d.expense_id === e.id) : []
  const locked = debts.some((d) => d.paid_amount > 0)
  const del = async () => {
    if (!e || !(await dialog.confirm({ title: 'Xóa khoản chi?', text: e.title, ok: 'Xóa', danger: true }))) return
    run(async () => { await rpc('delete_expense', { p_id: e.id }); onClose(); reload() }, 'Đã xóa')
  }
  return (
    <Sheet opened={!!e} onClose={onClose} title={e?.title}>
      {e && <>
        <div className="flex flex-col items-center px-4 py-3">
          <Money value={e.amount} className="text-[34px] font-bold" />
          <div className="text-[14px] opacity-60">{v.byId[e.payer_member_id]?.display_name} trả · {fmtDate(e.expense_date)}</div>
          <Chip className="mt-2">{e.split_type === 'equal' ? 'Chia đều' : 'Chia thủ công'}</Chip>
        </div>
        {e.note && <Block strong inset className="!my-2 text-[14px]">{e.note}</Block>}
        <SectionTitle>Phần chia</SectionTitle>
        <List strongIos insetIos dividersIos>
          {shares.map((s) => {
            const m = v.byId[s.member_id]
            const d = debts.find((x) => x.from_member_id === s.member_id)
            return (
              <ListItem key={s.member_id}
                media={<Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={32} virtual={!m?.user_id} />}
                title={<>{m?.display_name}{m?.id === v.me?.id && <span className="opacity-50"> (bạn)</span>}</>}
                after={<div className="text-right">
                  <div className="tabular font-semibold text-black dark:text-white">{fmt(s.share)}</div>
                  {s.member_id === e.payer_member_id && <div className="text-[12px] opacity-50">người trả</div>}
                  {d && (remain(d) === 0
                    ? <div className="text-[12px] text-primary">đã trả</div>
                    : d.paid_amount > 0 ? <div className="text-[12px] text-amber-600">còn {fmt(remain(d))}</div> : null)}
                </div>}
              />
            )
          })}
        </List>
        {v.me && <>
          {locked && <Note>Đã có người thanh toán nên không thể sửa / xóa.</Note>}
          <Block className="grid grid-cols-2 gap-3">
            <Button large rounded tonal disabled={locked}
              onClick={() => { onClose(); nav(`/g/${data.group.id}/expense/${e.id}`) }}>
              <Pencil className="mr-1.5 h-4 w-4" />Sửa
            </Button>
            <Button large rounded tonal disabled={locked || busy} onClick={del}
              className="!bg-red-500/10 !text-red-500">
              <Trash2 className="mr-1.5 h-4 w-4" />Xóa
            </Button>
          </Block>
        </>}
      </>}
    </Sheet>
  )
}
