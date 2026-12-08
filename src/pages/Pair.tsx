import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Block, Button, Checkbox, Chip, List, ListItem, Page, Segmented, SegmentedButton } from 'konsta/react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Clock, Landmark, ReceiptText } from 'lucide-react'
import { useGroupData, useGroupView, type GroupData } from '@/data/group'
import { rpc } from '@/lib/supabase'
import { ListInput, Avatar, Money, Sheet, useAction, useGoBack, Wrap } from '@/components/ui/base'
import { MintStatus, MintTop, Row, Sub, WhiteCard, WhiteSheet } from '@/components/ui/rows'
import { bankName, vietQrUrl } from '@/lib/bank'
import { fmt, moneyInput, parseMoney, remain } from '@/lib/money'
import { fmtDate, timeAgo } from '@/lib/date'
import type { Debt, Member } from '@/data/types'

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
  const back = useGoBack(`/g/${gid}`)

  if (!data || !v) return <MintStatus onBack={back} />
  const other = v.byId[mid!]
  const me = v.me
  if (!other || !me) return (
    <MintStatus title="Công nợ" onBack={back}><p className="py-4 text-center opacity-60">Không tìm thấy thành viên.</p></MintStatus>
  )

  const exTitle = (eid: string | null) => data.expenses.find((e) => e.id === eid)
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
  // Nợ gốc 2 chiều → phần tự bù trừ (server đã cấn sẵn vào paid_amount)
  const rawSum = (from: string, to: string) =>
    data.debts.filter((d) => d.kind !== 'overpay' && d.from_member_id === from && d.to_member_id === to).reduce((s, d) => s + d.amount, 0)
  const rawIOwe = rawSum(me.id, other.id)
  const rawTheyOwe = rawSum(other.id, me.id)
  const offset = Math.min(rawIOwe, rawTheyOwe)

  const debtList = (list: Debt[]) => list.map((d) => {
    const e = exTitle(d.expense_id)
    return (
      <Row key={d.id} title={d.kind === 'overpay' ? 'Trả dư — cần hoàn lại' : e?.title || 'Khoản chi'}
        media={<span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-black/5 dark:bg-white/10"><ReceiptText className="h-5 w-5 opacity-60" /></span>}
        sub={<span className="tabular">{d.kind === 'overpay' ? 'Đã trả nhiều hơn số nợ sau khi sửa khoản chi' : e && fmtDate(e.expense_date)}{d.paid_amount > 0 && ` · đã trừ ${fmt(d.paid_amount)}/${fmt(d.amount)}`}</span>}
        right={<span className="tabular text-[15px] font-semibold">{fmt(remain(d))}</span>} />
    )
  })
  const outPending = pending.some((p) => p.from_member_id === me.id)
  const inPending = pending.some((p) => p.from_member_id === other.id)

  return (
    <Page className="pb-10 max-md:!bg-white max-md:dark:!bg-neutral-950">
      <Wrap className="max-w-2xl">
        {/* ---- Vùng mint: thẻ tóm tắt ở giữa + nút hành động ---- */}
        <MintTop title={`Công nợ với ${other.display_name}`} onBack={back}>
          <WhiteCard className="flex flex-col items-center px-5 pt-6 pb-5 text-center">
            <Avatar name={other.display_name} url={v.avatarOf(other)} size={72} virtual={!other.user_id} />
            <div className="mt-3 text-[15px] opacity-60">
              {net === 0 ? 'Hai bên không còn nợ nhau' : net > 0 ? `${other.display_name} còn nợ bạn` : `Bạn còn nợ ${other.display_name}`}
            </div>
            {net !== 0 && <Money value={net} sign className={'text-[36px] font-bold tracking-tight ' + (net > 0 ? 'text-primary' : 'text-red-500')} />}
            <div className="mt-1 text-[13px] opacity-50">{data.group.name}</div>

            {(iOwe > 0 || theyOwe > 0) && (
              <div className="mt-4 grid w-full grid-cols-2 border-t border-black/[.06] pt-3 text-left dark:border-white/10">
                <div>
                  <div className="text-[12px] opacity-55">Bạn nợ</div>
                  <div className="text-[16px] font-semibold text-red-500"><Money value={iOwe} /></div>
                </div>
                <div className="border-l border-black/[.06] pl-4 dark:border-white/10">
                  <div className="text-[12px] opacity-55">Nợ bạn</div>
                  <div className="text-[16px] font-semibold text-primary"><Money value={theyOwe} /></div>
                </div>
              </div>
            )}

            <div className="mt-4 flex w-full flex-col gap-2">
              {iOwe > 0 && (
                <Button large rounded disabled={outPending} onClick={() => setPayDir('out')}>
                  <ArrowUpRight className="mr-1.5 h-5 w-5" />{other.user_id ? 'Thanh toán' : 'Ghi nhận đã trả'}
                </Button>
              )}
              {theyOwe > 0 && (
                <Button large rounded outline disabled={inPending} onClick={() => setPayDir('in')}>
                  <ArrowDownLeft className="mr-1.5 h-5 w-5" />Ghi nhận đã nhận tiền
                </Button>
              )}
            </div>
          </WhiteCard>
        </MintTop>

        {/* ---- Tấm trắng: yêu cầu chờ, chi tiết khoản, lịch sử ---- */}
        <WhiteSheet className="px-2 pt-4 pb-4 md:p-2">
          {pending.map((p) => {
            const mine = p.from_member_id === me.id
            return (
              <div key={p.id} className="mx-1 mb-3 space-y-3 rounded-2xl bg-amber-500/[.08] p-3 ring-1 ring-amber-500/30">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <b>{mine ? `Bạn báo đã trả ${fmt(p.amount)}` : `${other.display_name} báo đã trả bạn ${fmt(p.amount)}`}</b>
                    <div className="text-[13px] opacity-55">{timeAgo(p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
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
              </div>
            )
          })}

          {iOwe > 0 && <>
            <Sub right={<span className="tabular text-[15px] font-semibold text-red-500">{fmt(iOwe)}</span>}>Bạn nợ {other.display_name}</Sub>
            {debtList(iOweList)}
          </>}
          {theyOwe > 0 && <>
            <Sub right={<span className="tabular text-[15px] font-semibold text-primary">{fmt(theyOwe)}</span>}>{other.display_name} nợ bạn</Sub>
            {debtList(theyOweList)}
          </>}

          {offset > 0 && <>
            <Sub>Tự bù trừ hai chiều</Sub>
            <Row title={`Đã cấn ${fmt(offset)}`}
              media={<span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-500"><ArrowLeftRight className="h-5 w-5" /></span>}
              sub={<span className="tabular">{other.display_name} nợ bạn {fmt(rawTheyOwe)} · bạn nợ {other.display_name} {fmt(rawIOwe)}</span>} />
          </>}

          {history.length > 0 && <>
            <Sub>Lịch sử thanh toán</Sub>
            {history.map((p) => {
              const [label, color] = STATUS[p.status]
              const out = p.from_member_id === me.id
              return (
                <Row key={p.id}
                  media={<div className={'flex h-10 w-10 items-center justify-center rounded-full '
                    + (out ? 'bg-red-500/10 text-red-500' : 'bg-primary/10 text-primary')}>
                    {out ? <ArrowUpRight className="h-[18px] w-[18px]" /> : <ArrowDownLeft className="h-[18px] w-[18px]" />}
                  </div>}
                  title={out ? `Bạn → ${other.display_name}` : `${other.display_name} → bạn`}
                  sub={<>{fmtDate(p.resolved_at || p.created_at)}{p.payer_note && ' · ' + p.payer_note}</>}
                  right={<>
                    <span className="tabular block text-[15px] font-semibold">{fmt(p.amount)}</span>
                    <span className={'block text-[12px] ' + color}>{label}</span>
                  </>} />
              )
            })}
          </>}
          {net === 0 && !offset && !pending.length && !history.length &&
            <p className="py-6 text-center text-[14px] opacity-50">Chưa có khoản nào giữa hai bạn.</p>}
        </WhiteSheet>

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
              <ListItem key={d.id} label title={d.kind === 'overpay' ? 'Trả dư — cần hoàn lại' : e?.title}
                media={<Checkbox component="div" checked={on}
                  onChange={() => setPicked((p) => (on ? p.filter((x) => x !== d.id) : [...p, d.id]))} />}
                after={<span className="tabular font-semibold text-black dark:text-white">{fmt(remain(d))}</span>} />
            )
          })}
        </List>
      )}
      {mode === 'custom' && (
        <div className="px-4 pt-2 text-center">
          <input aria-label="Số tiền trả" inputMode="numeric" placeholder="0" autoFocus value={custom}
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
