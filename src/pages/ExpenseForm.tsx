import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useGroupData, useGroupView } from '../data'
import { rpc } from '../supabase'
import { Avatar, Header, Spinner, useAction } from '../components/ui'
import { fmt, moneyInput, parseMoney, splitEqual, todayISO } from '../utils'

export default function ExpenseForm() {
  const { gid, eid } = useParams()
  const { data } = useGroupData(gid)
  const v = useGroupView(data)
  const nav = useNavigate()
  const { busy, run } = useAction()

  const [title, setTitle] = useState('')
  const [amountStr, setAmountStr] = useState('')
  const [payer, setPayer] = useState('')
  const [split, setSplit] = useState<'equal' | 'manual'>('equal')
  const [parts, setParts] = useState<string[]>([])
  const [manual, setManual] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  const [ready, setReady] = useState(false)

  const active = useMemo(() => data?.members.filter((m) => m.active) ?? [], [data])

  // Khởi tạo form (mới hoặc sửa)
  useEffect(() => {
    if (!data || !v || ready) return
    if (eid) {
      const e = data.expenses.find((x) => x.id === eid)
      if (!e) return
      const sh = data.shares.filter((s) => s.expense_id === eid)
      setTitle(e.title); setAmountStr(moneyInput(e.amount)); setPayer(e.payer_member_id)
      setSplit(e.split_type); setNote(e.note); setDate(e.expense_date)
      setParts(sh.filter((s) => s.share > 0 || e.split_type === 'equal').map((s) => s.member_id))
      setManual(Object.fromEntries(sh.map((s) => [s.member_id, moneyInput(s.share)])))
    } else {
      setPayer(v.me?.id || active[0]?.id || '')
      setParts(active.map((m) => m.id))
    }
    setReady(true)
  }, [data, v, eid, ready, active])

  const amount = parseMoney(amountStr)
  const shares: Record<string, number> = split === 'equal'
    ? splitEqual(amount, parts)
    : Object.fromEntries(parts.map((id) => [id, parseMoney(manual[id] || '')]))
  const sum = Object.values(shares).reduce((a, b) => a + b, 0)
  const diff = amount - sum

  const toggle = (id: string) => setParts((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const fillRest = (id: string) => {
    const others = parts.filter((x) => x !== id).reduce((s, x) => s + parseMoney(manual[x] || ''), 0)
    setManual((m) => ({ ...m, [id]: moneyInput(Math.max(0, amount - others)) }))
  }

  const save = () => run(async () => {
    if (!title.trim()) throw new Error('Nhập nội dung khoản chi')
    if (amount <= 0) throw new Error('Nhập số tiền')
    if (!parts.length) throw new Error('Chọn ít nhất 1 người tham gia')
    if (diff !== 0) throw new Error(`Tổng phần chia lệch ${fmt(Math.abs(diff))}`)
    await rpc('save_expense', {
      p_id: eid ?? null, p_group: gid, p_title: title, p_amount: amount, p_payer: payer,
      p_split_type: split, p_note: note, p_date: date,
      p_shares: parts.map((id) => ({ member_id: id, share: shares[id] || 0 })),
    })
    nav(-1)
  }, eid ? 'Đã lưu' : 'Đã thêm khoản chi')

  if (!data || !v || !ready) return <div className="page"><Header title="" back /><Spinner /></div>

  return (
    <div className="page">
      <Header title={eid ? 'Sửa khoản chi' : 'Thêm khoản chi'} back />
      <div className="gap">
        <input className="input money" inputMode="numeric" placeholder="0đ" value={amountStr} autoFocus={!eid}
          onChange={(e) => setAmountStr(moneyInput(parseMoney(e.target.value)))} />
        <div className="small muted center" style={{ marginTop: -6 }}>Mẹo: gõ 150k = 150.000đ</div>

        <label className="field"><span>Nội dung</span>
          <input className="input" placeholder="VD: Ăn lẩu, tiền điện…" value={title} onChange={(e) => setTitle(e.target.value)} /></label>

        <div className="btn-row">
          <label className="field"><span>Ngày</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="field"><span>Người trả</span>
            <select className="input" value={payer} onChange={(e) => setPayer(e.target.value)}>
              {active.map((m) => <option key={m.id} value={m.id}>{m.display_name}{m.id === v.me?.id ? ' (bạn)' : ''}</option>)}
            </select></label>
        </div>

        <div className="field"><span>Cách chia</span>
          <div className="seg">
            <button className={split === 'equal' ? 'on' : ''} onClick={() => setSplit('equal')}>Chia đều</button>
            <button className={split === 'manual' ? 'on' : ''} onClick={() => {
              if (split === 'equal') setManual(Object.fromEntries(Object.entries(splitEqual(amount, parts)).map(([k, x]) => [k, moneyInput(x)])))
              setSplit('manual')
            }}>Nhập từng người</button>
          </div>
        </div>

        <div className="field">
          <span className="row"><span className="grow">Người tham gia ({parts.length})</span>
            <button className="btn sm ghost" onClick={() => setParts(parts.length === active.length ? [] : active.map((m) => m.id))}>
              {parts.length === active.length ? 'Bỏ chọn hết' : 'Chọn tất cả'}</button></span>
          <div className="list">
            {active.map((m) => {
              const on = parts.includes(m.id)
              return (
                <div key={m.id} className="item" style={{ cursor: 'default' }}>
                  <input type="checkbox" className="check" checked={on} onChange={() => toggle(m.id)} />
                  <Avatar name={m.display_name} url={v.avatarOf(m)} size={32} virtual={!m.user_id} />
                  <div className="grow ellipsis" onClick={() => toggle(m.id)}>{m.display_name}</div>
                  {on && (split === 'equal'
                    ? <b>{fmt(shares[m.id] || 0)}</b>
                    : <input className="input" style={{ width: 130, textAlign: 'right', padding: '8px 10px' }} inputMode="numeric"
                        value={manual[m.id] || ''} placeholder="0"
                        onFocus={() => !manual[m.id] && fillRest(m.id)}
                        onChange={(e) => setManual((x) => ({ ...x, [m.id]: moneyInput(parseMoney(e.target.value)) }))} />)}
                </div>
              )
            })}
          </div>
          {split === 'manual' && amount > 0 && (
            <div className={'small right ' + (diff === 0 ? 'pos' : 'neg')}>
              {diff === 0 ? '✓ Khớp tổng tiền' : diff > 0 ? `Còn thiếu ${fmt(diff)}` : `Dư ${fmt(-diff)}`}
            </div>
          )}
        </div>

        <label className="field"><span>Ghi chú</span>
          <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>

        <button className="btn" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu khoản chi'}</button>
      </div>
    </div>
  )
}
