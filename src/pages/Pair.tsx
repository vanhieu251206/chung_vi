import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useGroupData, useGroupView, type GroupData } from '../data'
import { rpc } from '../supabase'
import { Avatar, Header, Sheet, Spinner, useAction } from '../components/ui'
import { bankName, fmt, fmtDate, moneyInput, parseMoney, remain, timeAgo, vietQrUrl } from '../utils'
import type { Debt, Member } from '../types'

type View = NonNullable<ReturnType<typeof useGroupView>>
type PayMode = 'full' | 'selected' | 'custom'

const STATUS: Record<string, [string, string]> = {
  pending: ['Chờ xác nhận', 'amber'], confirmed: ['Đã xác nhận', 'green'],
  rejected: ['Bị từ chối', 'red'], cancelled: ['Đã hủy', ''],
}

export default function PairPage() {
  const { gid, mid } = useParams()
  const { data, reload } = useGroupData(gid)
  const v = useGroupView(data)
  const { busy, run } = useAction()
  const [payDir, setPayDir] = useState<'out' | 'in' | null>(null)

  if (!data || !v) return <div className="page"><Header title="" back /><Spinner /></div>
  const other = v.byId[mid!]
  const me = v.me
  if (!other || !me) return <div className="page"><Header title="Công nợ" back /><p className="muted">Không tìm thấy thành viên.</p></div>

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

  const DebtList = ({ list }: { list: Debt[] }) => (
    <div className="list">
      {list.map((d) => {
        const e = exTitle(d.expense_id)
        return (
          <div key={d.id} className="item">
            <div className="grow">
              <div className="ellipsis">{e?.title || 'Khoản chi'}</div>
              <div className="small muted">{e && fmtDate(e.expense_date)}{d.paid_amount > 0 && ` · đã trả ${fmt(d.paid_amount)}/${fmt(d.amount)}`}</div>
            </div>
            <b>{fmt(remain(d))}</b>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="page">
      <Header title={other.display_name} back />
      <div className="card center" style={{ flexDirection: 'column', gap: 6 }}>
        <Avatar name={other.display_name} url={v.avatarOf(other)} size={64} virtual={!other.user_id} />
        <div className="small muted">{net === 0 ? 'Hai bên không còn nợ nhau' : net > 0 ? `${other.display_name} còn nợ bạn` : `Bạn còn nợ ${other.display_name}`}</div>
        {net !== 0 && <div style={{ fontSize: 30, fontWeight: 700 }} className={net > 0 ? 'pos' : 'neg'}>{fmt(Math.abs(net))}</div>}
        {iOwe > 0 && theyOwe > 0 && <div className="small muted">Bạn nợ {fmt(iOwe)} · {other.display_name} nợ bạn {fmt(theyOwe)}</div>}
      </div>

      {pending.map((p) => {
        const mine = p.from_member_id === me.id
        return (
          <div key={p.id} className="card mt gap" style={{ border: '1.5px solid var(--amber)' }}>
            <div className="row">
              <span style={{ fontSize: 24 }}>⏳</span>
              <div className="grow">
                <b>{mine ? `Bạn báo đã trả ${fmt(p.amount)}` : `${other.display_name} báo đã trả bạn ${fmt(p.amount)}`}</b>
                <div className="small muted">{timeAgo(p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
              </div>
            </div>
            {mine
              ? <button className="btn sm secondary" disabled={busy} onClick={() => run(() => rpc('cancel_payment', { p_payment: p.id }), 'Đã hủy')}>Hủy yêu cầu</button>
              : <div className="btn-row">
                  <button className="btn sm danger" disabled={busy} onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: false, p_note: '' }), 'Đã từ chối')}>Chưa nhận được</button>
                  <button className="btn sm" disabled={busy} onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: true, p_note: '' }), 'Đã xác nhận')}>Đã nhận tiền</button>
                </div>}
          </div>
        )
      })}

      {iOwe > 0 && <>
        <div className="section-title row"><span className="grow">Bạn nợ {other.display_name}</span><span>{fmt(iOwe)}</span></div>
        <DebtList list={iOweList} />
        <button className="btn mt" disabled={pending.some((p) => p.from_member_id === me.id)} onClick={() => setPayDir('out')}>
          {other.user_id ? 'Thanh toán' : 'Ghi nhận đã trả'}</button>
      </>}

      {theyOwe > 0 && <>
        <div className="section-title row"><span className="grow">{other.display_name} nợ bạn</span><span>{fmt(theyOwe)}</span></div>
        <DebtList list={theyOweList} />
        <button className="btn secondary mt" disabled={pending.some((p) => p.from_member_id === other.id)} onClick={() => setPayDir('in')}>
          Ghi nhận đã nhận tiền</button>
      </>}

      {history.length > 0 && <>
        <div className="section-title">Lịch sử thanh toán</div>
        <div className="list">
          {history.map((p) => {
            const [label, color] = STATUS[p.status]
            return (
              <div key={p.id} className="item">
                <div className="grow">
                  <div className="small">{p.from_member_id === me.id ? `Bạn → ${other.display_name}` : `${other.display_name} → bạn`}</div>
                  <div className="small muted">{fmtDate(p.resolved_at || p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
                </div>
                <div className="right"><b>{fmt(p.amount)}</b><div><span className={'badge ' + color}>{label}</span></div></div>
              </div>
            )
          })}
        </div>
      </>}

      {payDir && (
        <PaySheet data={data} v={v} me={me} other={other} dir={payDir}
          debts={payDir === 'out' ? iOweList : theyOweList}
          onClose={() => setPayDir(null)} onDone={() => { setPayDir(null); reload() }} />
      )}
    </div>
  )
}

function PaySheet({ data, me, other, dir, debts, onClose, onDone }: {
  data: GroupData; v: View; me: Member; other: Member; dir: 'out' | 'in'; debts: Debt[]; onClose: () => void; onDone: () => void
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
    <Sheet open onClose={onClose} title={dir === 'out' ? `Trả ${other.display_name}` : `${other.display_name} trả bạn`}>
      <div className="gap">
        <div className="seg">
          <button className={mode === 'full' ? 'on' : ''} onClick={() => setMode('full')}>Trả hết</button>
          <button className={mode === 'selected' ? 'on' : ''} onClick={() => setMode('selected')}>Chọn khoản</button>
          <button className={mode === 'custom' ? 'on' : ''} onClick={() => setMode('custom')}>Một phần</button>
        </div>

        {mode === 'selected' && (
          <div className="list">
            {debts.map((d) => {
              const e = data.expenses.find((x) => x.id === d.expense_id)
              const on = picked.includes(d.id)
              return (
                <label key={d.id} className="item">
                  <input type="checkbox" className="check" checked={on}
                    onChange={() => setPicked((p) => (on ? p.filter((x) => x !== d.id) : [...p, d.id]))} />
                  <div className="grow ellipsis">{e?.title}</div>
                  <b>{fmt(remain(d))}</b>
                </label>
              )
            })}
          </div>
        )}
        {mode === 'custom' && <>
          <input className="input money" inputMode="numeric" placeholder="0đ" autoFocus value={custom}
            onChange={(e) => setCustom(moneyInput(parseMoney(e.target.value)))} />
          <div className="small muted center">Tối đa {fmt(total)} · trừ vào các khoản cũ nhất trước</div>
        </>}

        <div className="card center" style={{ flexDirection: 'column' }}>
          <span className="small muted">Số tiền</span>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{fmt(amount)}</div>
        </div>

        {hasBank && amount > 0 && (
          <div className="card gap">
            <img className="qr" alt="VietQR"
              src={vietQrUrl(bank!.bank_bin!, bank!.bank_account_number!, bank!.bank_account_name, amount, `ChungVi ${data.group.name}`.slice(0, 50))} />
            <div className="small center">
              <b>{bankName(bank!.bank_bin)}</b> · {bank!.bank_account_number}<br />{bank!.bank_account_name}
            </div>
            <p className="small muted center" style={{ margin: 0 }}>Quét bằng app ngân hàng, chuyển xong bấm nút bên dưới</p>
          </div>
        )}
        {dir === 'out' && other.user_id && !hasBank &&
          <p className="small muted center">{other.display_name} chưa thêm tài khoản ngân hàng trong hồ sơ.</p>}

        <input className="input" placeholder="Ghi chú (tuỳ chọn)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn" disabled={busy || amount <= 0} onClick={submit}>
          {willPend ? 'Tôi đã chuyển tiền' : 'Xác nhận đã thanh toán'}</button>
        {willPend && <p className="small muted center" style={{ margin: 0 }}>{other.display_name} sẽ xác nhận khi nhận được tiền.</p>}
      </div>
    </Sheet>
  )
}
