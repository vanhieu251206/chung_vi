import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Block, Button, Checkbox, List, ListInput, ListItem, Navbar, Page, Segmented, SegmentedButton } from 'konsta/react'
import { CalendarDays, CircleCheck, NotebookPen, Tag, Wallet } from 'lucide-react'
import { useGroupData, useGroupView } from '../data'
import { rpc } from '../supabase'
import { Avatar, Back, Loading, SectionTitle, useAction, Wrap } from '../components/ui'
import { fmt, moneyInput, parseMoney, splitEqual, todayISO } from '../utils'

const ic = 'h-5 w-5 opacity-50'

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
  const toManual = () => {
    if (split === 'equal') setManual(Object.fromEntries(Object.entries(splitEqual(amount, parts)).map(([k, x]) => [k, moneyInput(x)])))
    setSplit('manual')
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

  const pageTitle = eid ? 'Sửa khoản chi' : 'Thêm khoản chi'
  if (!data || !v || !ready) return <Page><Navbar title={pageTitle} left={<Back />} /><Loading /></Page>

  return (
    <Page className="pb-10">
      <Navbar title={pageTitle} left={<Back />}
        right={<Button clear small inline disabled={busy} onClick={save} className="!font-semibold">Lưu</Button>} />
      <Wrap className="max-w-2xl">

      {/* Số tiền lớn */}
      <div className="px-4 pt-6 pb-2 text-center">
        <input inputMode="numeric" placeholder="0" value={amountStr} autoFocus={!eid}
          onChange={(e) => setAmountStr(moneyInput(parseMoney(e.target.value)))}
          className="tabular w-full bg-transparent text-center !text-[44px] font-bold tracking-tight text-primary outline-none placeholder:text-black/20 dark:placeholder:text-white/20" />
        <div className="text-[13px] opacity-50">VNĐ · mẹo: gõ 150k = 150.000đ</div>
      </div>

      <List strongIos insetIos>
        <ListInput label="Nội dung" type="text" placeholder="VD: Ăn lẩu, tiền điện…" value={title}
          media={<Tag className={ic} />} onChange={(e) => setTitle(e.target.value)} />
        <ListInput label="Ngày" type="date" value={date} media={<CalendarDays className={ic} />}
          onChange={(e) => setDate(e.target.value)} />
        <ListInput label="Người trả" type="select" dropdown value={payer} media={<Wallet className={ic} />}
          onChange={(e) => setPayer(e.target.value)}>
          {active.map((m) => <option key={m.id} value={m.id}>{m.display_name}{m.id === v.me?.id ? ' (bạn)' : ''}</option>)}
        </ListInput>
      </List>

      <SectionTitle>Cách chia</SectionTitle>
      <Block className="!mt-8 !mb-2">
        <Segmented strong>
          <SegmentedButton active={split === 'equal'} onClick={() => setSplit('equal')}>Chia đều</SegmentedButton>
          <SegmentedButton active={split === 'manual'} onClick={toManual}>Nhập từng người</SegmentedButton>
        </Segmented>
      </Block>

      <SectionTitle right={
        <Button small clear inline onClick={() => setParts(parts.length === active.length ? [] : active.map((m) => m.id))}>
          {parts.length === active.length ? 'Bỏ chọn hết' : 'Chọn tất cả'}
        </Button>}>
        Người tham gia ({parts.length})
      </SectionTitle>
      <List strongIos insetIos dividersIos>
        {active.map((m) => {
          const on = parts.includes(m.id)
          return (
            <ListItem key={m.id}
              media={<div className="flex items-center gap-3">
                <Checkbox component="div" checked={on} onChange={() => toggle(m.id)} />
                <Avatar name={m.display_name} url={v.avatarOf(m)} size={32} virtual={!m.user_id} />
              </div>}
              title={<span onClick={() => toggle(m.id)} className={on ? '' : 'opacity-45'}>{m.display_name}</span>}
              after={on && (split === 'equal'
                ? <span className="tabular font-semibold text-black dark:text-white">{fmt(shares[m.id] || 0)}</span>
                : <input inputMode="numeric" value={manual[m.id] || ''} placeholder="0"
                  onFocus={() => !manual[m.id] && fillRest(m.id)}
                  onChange={(e) => setManual((x) => ({ ...x, [m.id]: moneyInput(parseMoney(e.target.value)) }))}
                  className="tabular w-32 rounded-lg bg-black/5 px-2.5 py-1.5 text-right text-black outline-none dark:bg-white/10 dark:text-white" />)}
            />
          )
        })}
      </List>
      {split === 'manual' && amount > 0 && (
        <div className={'mx-4 -mt-2 mb-2 flex items-center justify-end gap-1 text-[14px] font-medium ios:mx-8 '
          + (diff === 0 ? 'text-primary' : 'text-red-500')}>
          {diff === 0 ? <><CircleCheck className="h-4 w-4" />Khớp tổng tiền</> : diff > 0 ? `Còn thiếu ${fmt(diff)}` : `Dư ${fmt(-diff)}`}
        </div>
      )}

      <List strongIos insetIos>
        <ListInput label="Ghi chú" type="textarea" placeholder="Tuỳ chọn" value={note} media={<NotebookPen className={ic} />}
          inputClassName="!h-20 resize-none" onChange={(e) => setNote(e.target.value)} />
      </List>

      <Block>
        <Button large rounded disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu khoản chi'}</Button>
      </Block>
      </Wrap>
    </Page>
  )
}
