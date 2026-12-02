import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Block, Button, Checkbox, Chip, List, ListInput, ListItem, Navbar, Page, Segmented, SegmentedButton } from 'konsta/react'
import { ArrowDownLeft, ArrowUpRight, Clock, Landmark } from 'lucide-react'
import { useGroupData, useGroupView, type GroupData } from '../data'
import { rpc } from '../supabase'
import { Avatar, Back, Loading, Money, SectionTitle, Sheet, useAction, Wrap } from '../components/ui'
import { bankName, fmt, fmtDate, moneyInput, parseMoney, remain, timeAgo, vietQrUrl } from '../utils'
import type { Debt, Member } from '../types'

type PayMode = 'full' | 'selected' | 'custom'

const STATUS: Record<string, [string, string]> = {
  pending: ['Chờ xác nhận', 'text-amber-600'], confirmed: ['Đã xác nhận', 'text-primary'],
  rejected: ['Bị từ chối', 'text-red-500'], cancelled: ['Đã hủy', 'opacity-50'],
}

export default function PairPage() {
  const { gid, mid } = useParams()
  const { data, reload } = useGroupData(gid)
  const v = useGroupView(data)
  const { busy, run } = useAction()
  const [payDir, setPayDir] = useState<'out' | 'in' | null>(null)

  if (!data || !v) return <Page><Navbar title="" left={<Back />} /><Loading /></Page>
  const other = v.byId[mid!]
  const me = v.me
  if (!other || !me) return (
    <Page><Navbar title="Công nợ" left={<Back />} /><Block className="text-center opacity-60">Không tìm thấy thành viên.</Block></Page>
  )

  const exTitle = (eid: string) => data.expenses.find((e) => e.id === eid)
  const open = (from: string, to: string) => v.openDebts.filter((d) => d.from_member_id === from && d.to_member_id === to)
  const iOweList = open(me.id, other.id)
  const theyOweList = open(other.id, me.id)
  const iOwe = iOweList.reduce((s, d) => s + remain(d), 0)
  const theyOwe = theyOweList.reduce((s, d) => s + remain(d), 0)
  const between = data.payments.filter((p) =>
    (p.from_member_id === me.id && p.to_member_id === other.id) || (p.from_member_id === other.id && p.to_member_id === me.id))
  const pending = between.filter((p) => p.status === 'pending')
  const history = between.filter((p) => p.status !== 'pending')
  const net = theyOwe - iOwe

  const debtList = (list: Debt[]) => (
    <List strongIos insetIos dividersIos>
      {list.map((d) => {
        const e = exTitle(d.expense_id)
        return (
          <ListItem key={d.id}
            title={e?.title || 'Khoản chi'}
            subtitle={<span className="tabular">{e && fmtDate(e.expense_date)}{d.paid_amount > 0 && ` · đã trả ${fmt(d.paid_amount)}/${fmt(d.amount)}`}</span>}
            after={<span className="tabular font-semibold text-black dark:text-white">{fmt(remain(d))}</span>} />
        )
      })}
    </List>
  )

  return (
    <Page className="pb-10">
      <Navbar title={other.display_name} left={<Back />} />
      <Wrap className="max-w-2xl">

      <div className="fade-up flex flex-col items-center gap-1.5 px-6 pt-6 pb-2 text-center">
        <Avatar name={other.display_name} url={v.avatarOf(other)} size={76} virtual={!other.user_id} />
        <div className="mt-2 text-[15px] opacity-60">
          {net === 0 ? 'Hai bên không còn nợ nhau' : net > 0 ? `${other.display_name} còn nợ bạn` : `Bạn còn nợ ${other.display_name}`}
        </div>
        {net !== 0 && <Money value={net} className={'text-[38px] font-bold tracking-tight ' + (net > 0 ? 'text-primary' : 'text-red-500')} />}
        {iOwe > 0 && theyOwe > 0 &&
          <div className="tabular text-[13px] opacity-50">Bạn nợ {fmt(iOwe)} · {other.display_name} nợ bạn {fmt(theyOwe)}</div>}
      </div>

      {pending.map((p) => {
        const mine = p.from_member_id === me.id
        return (
          <Block key={p.id} strong inset className="space-y-3 ring-2 ring-amber-400/60">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <b>{mine ? `Bạn báo đã trả ${fmt(p.amount)}` : `${other.display_name} báo đã trả bạn ${fmt(p.amount)}`}</b>
                <div className="text-[13px] opacity-50">{timeAgo(p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
              </div>
            </div>
            {mine
              ? <Button rounded tonal disabled={busy} onClick={() => run(() => rpc('cancel_payment', { p_payment: p.id }), 'Đã hủy')}>Hủy yêu cầu</Button>
              : <div className="grid grid-cols-2 gap-2">
                <Button rounded tonal disabled={busy} className="!bg-red-500/10 !text-red-500"
                  onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: false, p_note: '' }), 'Đã từ chối')}>Chưa nhận</Button>
                <Button rounded disabled={busy}
                  onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: true, p_note: '' }), 'Đã xác nhận')}>Đã nhận tiền</Button>
              </div>}
          </Block>
        )
      })}

      {iOwe > 0 && <>
        <SectionTitle right={<span className="tabular text-red-500">{fmt(iOwe)}</span>}>Bạn nợ {other.display_name}</SectionTitle>
        {debtList(iOweList)}
        <Block className="!mt-0">
          <Button large rounded disabled={pending.some((p) => p.from_member_id === me.id)} onClick={() => setPayDir('out')}>
            <ArrowUpRight className="mr-1.5 h-5 w-5" />{other.user_id ? 'Thanh toán' : 'Ghi nhận đã trả'}
          </Button>
        </Block>
      </>}

      {theyOwe > 0 && <>
        <SectionTitle right={<span className="tabular text-primary">{fmt(theyOwe)}</span>}>{other.display_name} nợ bạn</SectionTitle>
        {debtList(theyOweList)}
        <Block className="!mt-0">
          <Button large rounded tonal disabled={pending.some((p) => p.from_member_id === other.id)} onClick={() => setPayDir('in')}>
            <ArrowDownLeft className="mr-1.5 h-5 w-5" />Ghi nhận đã nhận tiền
          </Button>
        </Block>
      </>}

      {history.length > 0 && <>
        <SectionTitle>Lịch sử thanh toán</SectionTitle>
        <List strongIos insetIos dividersIos>
          {history.map((p) => {
            const [label, color] = STATUS[p.status]
            const out = p.from_member_id === me.id
            return (
              <ListItem key={p.id}
                media={<div className={'flex h-9 w-9 items-center justify-center rounded-full '
                  + (out ? 'bg-red-500/10 text-red-500' : 'bg-primary/10 text-primary')}>
                  {out ? <ArrowUpRight className="h-[18px] w-[18px]" /> : <ArrowDownLeft className="h-[18px] w-[18px]" />}
                </div>}
                title={out ? `Bạn → ${other.display_name}` : `${other.display_name} → bạn`}
                subtitle={<>{fmtDate(p.resolved_at || p.created_at)}{p.payer_note && ' · ' + p.payer_note}</>}
                after={<div className="text-right">
                  <div className="tabular font-semibold text-black dark:text-white">{fmt(p.amount)}</div>
                  <div className={'text-[12px] ' + color}>{label}</div>
                </div>} />
            )
          })}
        </List>
      </>}

      {payDir && (
        <PaySheet key={payDir} data={data} me={me} other={other} dir={payDir}
          debts={payDir === 'out' ? iOweList : theyOweList}
          onClose={() => setPayDir(null)} onDone={() => { setPayDir(null); reload() }} />
      )}
      </Wrap>
    </Page>
  )
}

function PaySheet({ data, me, other, dir, debts, onClose, onDone }: {
  data: GroupData; me: Member; other: Member; dir: 'out' | 'in'; debts: Debt[]; onClose: () => void; onDone: () => void
}) {
  const [mode, setMode] = useState<PayMode>('full')
  const [picked, setPicked] = useState<string[]>([])
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState('')
  const { busy, run } = useAction()

  const total = debts.reduce((s, d) => s + remain(d), 0)
  const amount = mode === 'full' ? total
    : mode === 'selected' ? debts.filter((d) => picked.includes(d.id)).reduce((s, d) => s + remain(d), 0)
      : Math.min(parseMoney(custom), total)

  const receiver = dir === 'out' ? other : me
  const bank = receiver.user_id ? data.profiles[receiver.user_id] : undefined
  const hasBank = dir === 'out' && bank?.bank_bin && bank?.bank_account_number
  const willPend = dir === 'out' && !!other.user_id

  const submit = () => run(async () => {
    if (amount <= 0) throw new Error(mode === 'selected' ? 'Chọn ít nhất 1 khoản' : 'Nhập số tiền')
    await rpc('create_payment', {
      p_group: data.group.id,
      p_from: dir === 'out' ? me.id : other.id,
      p_to: dir === 'out' ? other.id : me.id,
      p_mode: mode, p_amount: amount, p_debt_ids: mode === 'selected' ? picked : null, p_note: note,
    })
    onDone()
  }, willPend ? `Đã báo ${other.display_name}, chờ xác nhận` : 'Đã ghi nhận thanh toán')

  return (
    <Sheet opened onClose={onClose} title={dir === 'out' ? `Trả ${other.display_name}` : `${other.display_name} trả bạn`}>
      <Block className="!my-3">
        <Segmented strong>
          <SegmentedButton active={mode === 'full'} onClick={() => setMode('full')}>Trả hết</SegmentedButton>
          <SegmentedButton active={mode === 'selected'} onClick={() => setMode('selected')}>Chọn khoản</SegmentedButton>
          <SegmentedButton active={mode === 'custom'} onClick={() => setMode('custom')}>Một phần</SegmentedButton>
        </Segmented>
      </Block>

      {mode === 'selected' && (
        <List strongIos insetIos dividersIos>
          {debts.map((d) => {
            const e = data.expenses.find((x) => x.id === d.expense_id)
            const on = picked.includes(d.id)
            return (
              <ListItem key={d.id} label title={e?.title}
                media={<Checkbox component="div" checked={on}
                  onChange={() => setPicked((p) => (on ? p.filter((x) => x !== d.id) : [...p, d.id]))} />}
                after={<span className="tabular font-semibold text-black dark:text-white">{fmt(remain(d))}</span>} />
            )
          })}
        </List>
      )}
      {mode === 'custom' && (
        <div className="px-4 pt-2 text-center">
          <input inputMode="numeric" placeholder="0" autoFocus value={custom}
            onChange={(e) => setCustom(moneyInput(parseMoney(e.target.value)))}
            className="tabular w-full rounded-2xl bg-black/5 py-3 text-center !text-[30px] font-bold text-primary outline-none dark:bg-white/10" />
          <div className="mt-1 text-[13px] opacity-50">Tối đa {fmt(total)} · trừ vào các khoản cũ nhất trước</div>
        </div>
      )}

      <div className="flex flex-col items-center py-3">
        <span className="text-[13px] opacity-50">Số tiền</span>
        <Money value={amount} className="text-[32px] font-bold" />
      </div>

      {hasBank && amount > 0 && (
        <Block strong inset className="!my-2 flex flex-col items-center gap-2 text-center">
          <img alt="VietQR" className="aspect-square w-full max-w-[260px] rounded-xl bg-white"
            src={vietQrUrl(bank!.bank_bin!, bank!.bank_account_number!, bank!.bank_account_name, amount, `ChungVi ${data.group.name}`.slice(0, 50))} />
          <Chip media={<Landmark className="h-4 w-4" />}>{bankName(bank!.bank_bin)} · {bank!.bank_account_number}</Chip>
          <div className="text-[14px] font-medium">{bank!.bank_account_name}</div>
          <p className="text-[13px] opacity-50">Quét bằng app ngân hàng, chuyển xong bấm nút bên dưới</p>
        </Block>
      )}
      {dir === 'out' && other.user_id && !hasBank &&
        <p className="px-6 text-center text-[13px] opacity-50">{other.display_name} chưa thêm tài khoản ngân hàng trong hồ sơ.</p>}

      <List strongIos insetIos>
        <ListInput type="text" placeholder="Ghi chú (tuỳ chọn)" value={note} onChange={(e) => setNote(e.target.value)} />
      </List>
      <Block className="!mb-2">
        <Button large rounded disabled={busy || amount <= 0} onClick={submit}>
          {willPend ? 'Tôi đã chuyển tiền' : 'Xác nhận đã thanh toán'}
        </Button>
        {willPend && <p className="mt-2 text-center text-[13px] opacity-50">{other.display_name} sẽ xác nhận khi nhận được tiền.</p>}
      </Block>
    </Sheet>
  )
}
