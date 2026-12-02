import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useGroupData, useGroupView, type GroupData } from '../data'
import { rpc } from '../supabase'
import { Avatar, Empty, Header, Sheet, Spinner, useAction, useToast } from '../components/ui'
import { fmt, fmtDate, inviteLink, remain, timeAgo } from '../utils'
import type { Expense, Member } from '../types'

type Tab = 'expenses' | 'debts' | 'members' | 'activity'
type View = NonNullable<ReturnType<typeof useGroupView>>

export default function GroupPage() {
  const { gid } = useParams()
  const { data, error, reload } = useGroupData(gid)
  const v = useGroupView(data)
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('tab-' + gid) as Tab) || 'expenses')
  const nav = useNavigate()

  const pick = (t: Tab) => { setTab(t); sessionStorage.setItem('tab-' + gid, t) }

  if (error) return (
    <div className="page"><Header title="Nhóm" back="/" />
      <div className="card"><p className="neg">{error}</p><button className="btn secondary" onClick={() => nav('/')}>Về trang chủ</button></div>
    </div>
  )
  if (!data || !v) return <div className="page"><Header title="" back="/" /><Spinner /></div>

  return (
    <div className="page">
      <Header title={data.group.name} back="/" />

      <div className="hero" style={{ padding: 16 }}>
        <div className="split">
          <div><span className="small">Bạn nợ</span><b>{fmt(v.iOwe)}</b></div>
          <div><span className="small">Được nhận</span><b>{fmt(v.owedToMe)}</b></div>
          <div><span className="small">Tổng chi nhóm</span><b>{fmt(v.totalSpent)}</b></div>
        </div>
      </div>

      <nav className="tabs mt">
        {([['expenses', 'Khoản chi'], ['debts', 'Công nợ'], ['members', 'Thành viên'], ['activity', 'Hoạt động']] as const).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>
            {l}{k === 'debts' && v.needMyConfirm.length > 0 && <span className="dot" />}
          </button>
        ))}
      </nav>

      {tab === 'expenses' && <ExpensesTab data={data} v={v} reload={reload} />}
      {tab === 'debts' && <DebtsTab data={data} v={v} />}
      {tab === 'members' && <MembersTab data={data} v={v} reload={reload} />}
      {tab === 'activity' && <ActivityTab data={data} />}

      {v.me && (tab === 'expenses' || tab === 'debts') &&
        <button className="fab" onClick={() => nav(`/g/${gid}/expense/new`)}>＋ Thêm khoản chi</button>}
    </div>
  )
}

/* ------------------------------ Khoản chi ------------------------------ */
function ExpensesTab({ data, v, reload }: { data: GroupData; v: View; reload: () => void }) {
  const [sel, setSel] = useState<Expense | null>(null)
  if (!data.expenses.length) return <Empty icon="🧾" text="Chưa có khoản chi nào" />

  // nhóm theo tháng
  const byMonth = new Map<string, Expense[]>()
  for (const e of data.expenses) {
    const k = e.expense_date.slice(0, 7)
    byMonth.set(k, [...(byMonth.get(k) || []), e])
  }
  return (
    <>
      {[...byMonth.entries()].map(([month, list]) => (
        <div key={month}>
          <div className="section-title row">
            <span className="grow">Tháng {month.slice(5)}/{month.slice(0, 4)}</span>
            <span>{fmt(list.reduce((s, e) => s + e.amount, 0))}</span>
          </div>
          <div className="list">
            {list.map((e) => {
              const payer = v.byId[e.payer_member_id]
              const myShare = v.me ? data.shares.find((s) => s.expense_id === e.id && s.member_id === v.me!.id)?.share ?? 0 : 0
              const iPaid = v.me?.id === e.payer_member_id
              return (
                <button key={e.id} className="item" onClick={() => setSel(e)}>
                  <div className="center" style={{ width: 44, flexDirection: 'column', lineHeight: 1.1 }}>
                    <b>{e.expense_date.slice(8, 10)}</b>
                    <span className="small muted">th{Number(e.expense_date.slice(5, 7))}</span>
                  </div>
                  <div className="grow">
                    <div className="title ellipsis">{e.title}</div>
                    <div className="small muted ellipsis">{iPaid ? 'Bạn' : payer?.display_name} trả {fmt(e.amount)}</div>
                  </div>
                  <div className="right small">
                    {iPaid
                      ? (e.amount - myShare > 0 ? <><div className="muted">cho mượn</div><b className="pos">{fmt(e.amount - myShare)}</b></> : <span className="muted">—</span>)
                      : myShare > 0 ? <><div className="muted">bạn nợ</div><b className="neg">{fmt(myShare)}</b></>
                        : <span className="muted">không tham gia</span>}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <ExpenseSheet data={data} v={v} expense={sel} onClose={() => setSel(null)} reload={reload} />
    </>
  )
}

function ExpenseSheet({ data, v, expense, onClose, reload }:
  { data: GroupData; v: View; expense: Expense | null; onClose: () => void; reload: () => void }) {
  const nav = useNavigate()
  const { busy, run } = useAction()
  if (!expense) return null
  const shares = data.shares.filter((s) => s.expense_id === expense.id)
  const debts = data.debts.filter((d) => d.expense_id === expense.id)
  const locked = debts.some((d) => d.paid_amount > 0)
  const del = () => {
    if (!confirm('Xóa khoản chi này?')) return
    run(async () => { await rpc('delete_expense', { p_id: expense.id }); onClose(); reload() }, 'Đã xóa')
  }
  return (
    <Sheet open onClose={onClose} title={expense.title}>
      <div className="card center" style={{ flexDirection: 'column' }}>
        <div style={{ fontSize: 32, fontWeight: 700 }}>{fmt(expense.amount)}</div>
        <div className="small muted">{v.byId[expense.payer_member_id]?.display_name} trả · {fmtDate(expense.expense_date)}</div>
        <span className="badge mt">{expense.split_type === 'equal' ? 'Chia đều' : 'Chia thủ công'}</span>
      </div>
      {expense.note && <p className="card small">{expense.note}</p>}
      <div className="section-title">Phần chia</div>
      <div className="list">
        {shares.map((s) => {
          const m = v.byId[s.member_id]
          const d = debts.find((x) => x.from_member_id === s.member_id)
          return (
            <div key={s.member_id} className="item">
              <Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={32} virtual={!m?.user_id} />
              <div className="grow">{m?.display_name}{m?.id === v.me?.id && ' (bạn)'}</div>
              <div className="right">
                <b>{fmt(s.share)}</b>
                {d && <div className="small">{remain(d) === 0
                  ? <span className="badge green">đã trả</span>
                  : d.paid_amount > 0 ? <span className="badge amber">còn {fmt(remain(d))}</span> : null}</div>}
                {s.member_id === expense.payer_member_id && <div className="small muted">người trả</div>}
              </div>
            </div>
          )
        })}
      </div>
      {v.me && <>
        {locked && <p className="small muted center mt">Đã có người thanh toán nên không thể sửa/xóa.</p>}
        <div className="btn-row mt">
          <button className="btn secondary" disabled={locked} onClick={() => nav(`/g/${data.group.id}/expense/${expense.id}`)}>Sửa</button>
          <button className="btn danger" disabled={locked || busy} onClick={del}>Xóa</button>
        </div>
      </>}
    </Sheet>
  )
}

/* ------------------------------ Công nợ ------------------------------ */
function DebtsTab({ data, v }: { data: GroupData; v: View }) {
  const gid = data.group.id
  const { busy, run } = useAction()
  const others = [...v.withMe.entries()].sort((a, b) => (b[1].theyOwe - b[1].iOwe) - (a[1].theyOwe - a[1].iOwe))
  const myPendingOut = v.me ? v.pending.filter((p) => p.from_member_id === v.me!.id) : []

  return (
    <>
      {v.needMyConfirm.length > 0 && <>
        <div className="section-title">Chờ bạn xác nhận</div>
        <div className="list">
          {v.needMyConfirm.map((p) => {
            const m = v.byId[p.from_member_id]
            return (
              <div key={p.id} className="item" style={{ flexWrap: 'wrap' }}>
                <Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={36} />
                <div className="grow">
                  <div><b>{m?.display_name}</b> báo đã trả bạn</div>
                  <div className="small muted">{timeAgo(p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
                </div>
                <b className="pos">{fmt(p.amount)}</b>
                <div className="btn-row" style={{ width: '100%' }}>
                  <button className="btn sm danger" disabled={busy}
                    onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: false, p_note: '' }), 'Đã từ chối')}>Chưa nhận được</button>
                  <button className="btn sm" disabled={busy}
                    onClick={() => run(() => rpc('respond_payment', { p_payment: p.id, p_accept: true, p_note: '' }), 'Đã xác nhận')}>Đã nhận tiền</button>
                </div>
              </div>
            )
          })}
        </div>
      </>}

      {myPendingOut.length > 0 && <>
        <div className="section-title">Bạn đã báo trả (chờ xác nhận)</div>
        <div className="list">
          {myPendingOut.map((p) => (
            <Link key={p.id} to={`/g/${gid}/pair/${p.to_member_id}`} className="item">
              <div className="grow">Trả cho <b>{v.byId[p.to_member_id]?.display_name}</b></div>
              <span className="badge amber">{fmt(p.amount)}</span>
            </Link>
          ))}
        </div>
      </>}

      <div className="section-title">Của bạn</div>
      {!v.me ? <p className="muted">Bạn không còn trong nhóm.</p> : others.length === 0
        ? <div className="card center muted">🎉 Bạn không nợ ai và không ai nợ bạn</div>
        : (
          <div className="list">
            {others.map(([mid, x]) => {
              const m = v.byId[mid]
              const n = x.theyOwe - x.iOwe
              return (
                <Link key={mid} to={`/g/${gid}/pair/${mid}`} className="item">
                  <Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={40} virtual={!m?.user_id} />
                  <div className="grow">
                    <div className="title">{m?.display_name}</div>
                    <div className="small muted">
                      {x.iOwe > 0 && <>Bạn nợ {fmt(x.iOwe)}</>}
                      {x.iOwe > 0 && x.theyOwe > 0 && ' · '}
                      {x.theyOwe > 0 && <>Nợ bạn {fmt(x.theyOwe)}</>}
                    </div>
                  </div>
                  <b className={n >= 0 ? 'pos' : 'neg'}>{n >= 0 ? '+' : '−'}{fmt(Math.abs(n))}</b>
                  <span className="muted">›</span>
                </Link>
              )
            })}
          </div>
        )}

      <div className="section-title">Toàn nhóm</div>
      {v.pairs.length === 0 ? <div className="card center muted">Không còn công nợ</div> : (
        <div className="list">
          {v.pairs.map((p) => (
            <div key={p.from + p.to} className="item">
              <div className="grow small">
                <b>{v.byId[p.from]?.display_name}</b> <span className="muted">nợ</span> <b>{v.byId[p.to]?.display_name}</b>
              </div>
              <b>{fmt(p.total)}</b>
            </div>
          ))}
        </div>
      )}
      <MyPaymentsHint data={data} v={v} />
    </>
  )
}

function MyPaymentsHint({ data, v }: { data: GroupData; v: View }) {
  const n = data.payments.filter((p) => p.status === 'confirmed').length
  if (!n || !v.me) return null
  return <p className="small muted center mt">{n} khoản thanh toán đã xác nhận · xem chi tiết trong từng người</p>
}

/* ------------------------------ Thành viên ------------------------------ */
function MembersTab({ data, v, reload }: { data: GroupData; v: View; reload: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const { busy, run } = useAction()
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [vname, setVname] = useState('')
  const [gname, setGname] = useState(data.group.name)
  const [gdesc, setGdesc] = useState(data.group.description)
  const active = data.members.filter((m) => m.active)
  const link = inviteLink(data.group.invite_code)

  const share = async () => {
    const text = `Tham gia nhóm "${data.group.name}" trên Chung Ví. Mã mời: ${data.group.invite_code}`
    if (navigator.share) {
      try { await navigator.share({ title: 'Chung Ví', text, url: link }) } catch { /* huỷ */ }
    } else {
      await navigator.clipboard.writeText(`${text}\n${link}`)
      toast('Đã copy link mời')
    }
  }
  const copyCode = async () => { await navigator.clipboard.writeText(data.group.invite_code); toast('Đã copy mã') }

  const addVirtual = () => run(async () => {
    await rpc('add_virtual_member', { p_group: data.group.id, p_name: vname })
    setVname(''); setAddOpen(false); reload()
  }, 'Đã thêm')
  const remove = (m: Member) => {
    if (!confirm(`Xóa ${m.display_name} khỏi nhóm?`)) return
    run(async () => { await rpc('remove_member', { p_member: m.id }); reload() }, 'Đã xóa thành viên')
  }
  const leave = () => {
    if (!confirm('Rời khỏi nhóm này?')) return
    run(async () => { await rpc('leave_group', { p_group: data.group.id }); nav('/', { replace: true }) }, 'Đã rời nhóm')
  }
  const delGroup = () => {
    if (prompt(`Gõ "XOA" để xóa vĩnh viễn nhóm "${data.group.name}" và toàn bộ dữ liệu`)?.trim().toUpperCase() !== 'XOA') return
    run(async () => { await rpc('delete_group', { p_group: data.group.id }); nav('/', { replace: true }) }, 'Đã xóa nhóm')
  }
  const saveGroup = () => run(async () => {
    await rpc('update_group', { p_group: data.group.id, p_name: gname, p_description: gdesc })
    setEditOpen(false); reload()
  }, 'Đã lưu')

  return (
    <>
      <div className="card gap">
        <div className="small muted center">Mã mời nhóm</div>
        <div className="code" onClick={copyCode}>{data.group.invite_code}</div>
        <div className="btn-row">
          <button className="btn secondary" onClick={copyCode}>Copy mã</button>
          <button className="btn" onClick={share}>Gửi link mời</button>
        </div>
      </div>

      <div className="section-title row"><span className="grow">{active.length} thành viên</span>
        <button className="btn sm ghost" onClick={() => setAddOpen(true)}>＋ Thành viên ảo</button></div>
      <div className="list">
        {active.map((m) => (
          <div key={m.id} className="item">
            <Avatar name={m.display_name} url={v.avatarOf(m)} size={40} virtual={!m.user_id} />
            <div className="grow">
              <div className="title">{m.display_name}{m.id === v.me?.id && ' (bạn)'}</div>
              <div className="small muted">
                {m.role === 'owner' ? 'Chủ nhóm' : m.user_id ? 'Thành viên' : 'Thành viên ảo — chưa có tài khoản'}
              </div>
            </div>
            {v.isOwner && m.role !== 'owner' &&
              <button className="btn sm danger" disabled={busy} onClick={() => remove(m)}>Xóa</button>}
          </div>
        ))}
      </div>
      <p className="small muted" style={{ margin: '8px 4px' }}>
        Thành viên ảo dùng cho người chưa cài app. Khi họ tham gia bằng mã mời, họ có thể chọn "nhận" thành viên ảo để giữ nguyên lịch sử.
      </p>

      <div className="section-title">Nhóm</div>
      <div className="gap">
        {v.isOwner && <button className="btn secondary" onClick={() => setEditOpen(true)}>Sửa tên / mô tả nhóm</button>}
        {v.isOwner
          ? <button className="btn danger" disabled={busy} onClick={delGroup}>Xóa nhóm</button>
          : <button className="btn danger" disabled={busy} onClick={leave}>Rời nhóm</button>}
      </div>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Thêm thành viên ảo">
        <form className="gap" onSubmit={(e) => { e.preventDefault(); addVirtual() }}>
          <input className="input" autoFocus placeholder="Tên (VD: Nam)" value={vname} onChange={(e) => setVname(e.target.value)} />
          <button className="btn" disabled={busy || !vname.trim()}>Thêm</button>
        </form>
      </Sheet>
      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title="Sửa nhóm">
        <div className="gap">
          <label className="field"><span>Tên nhóm</span><input className="input" value={gname} onChange={(e) => setGname(e.target.value)} /></label>
          <label className="field"><span>Mô tả</span><input className="input" value={gdesc} onChange={(e) => setGdesc(e.target.value)} /></label>
          <button className="btn" disabled={busy || !gname.trim()} onClick={saveGroup}>Lưu</button>
        </div>
      </Sheet>
    </>
  )
}

/* ------------------------------ Hoạt động ------------------------------ */
const ACT_ICON: Record<string, string> = {
  group_created: '✨', member_joined: '👋', member_left: '🚪', member_removed: '🚫', virtual_member_created: '👤',
  expense_created: '🧾', expense_updated: '✏️', expense_deleted: '🗑️',
  payment_created: '⏳', payment_confirmed: '✅', payment_rejected: '❌',
}
function ActivityTab({ data }: { data: GroupData }) {
  if (!data.activities.length) return <Empty icon="📭" text="Chưa có hoạt động" />
  return (
    <div className="list">
      {data.activities.map((a) => (
        <div key={a.id} className="item">
          <div style={{ fontSize: 22, width: 32, textAlign: 'center' }}>{ACT_ICON[a.type] || '•'}</div>
          <div className="grow">
            <div className="small">{a.title}</div>
            <div className="small muted">{timeAgo(a.created_at)}</div>
          </div>
          {a.amount != null && <b className="small">{fmt(a.amount)}</b>}
        </div>
      ))}
    </div>
  )
}
