import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Block, Button, Chip, List, ListItem, Navbar, Page } from 'konsta/react'
import {
  ArrowRight, ChevronLeft, ClipboardCheck, Clock, Copy, DoorOpen, HandCoins, Inbox, Pencil, Plus, ReceiptText,
  Share2, Sparkles, Trash2, UserPlus,
} from 'lucide-react'
import { useGroupData, useGroupView, type GroupData } from '../data'
import { useAuth } from '../auth'
import { trackEvent } from '../analytics'
import { rpc } from '../supabase'
import { ListInput, Avatar, Back, Empty, Loading, Money, SectionTitle, Sheet, useAction, useDialog, useMinWidth, useToast, Wrap } from '../components/ui'
import { Row, Signed, Sub } from '../components/rows'
import { fmt, fmtDate, inviteLink, remain, timeAgo } from '../utils'
import { ActivityRow } from '../components/activity'
import type { Expense, Group, Member } from '../types'

type Tab = 'expenses' | 'debts' | 'members' | 'activity'
type View = NonNullable<ReturnType<typeof useGroupView>>

const TABS = [['expenses', 'Khoản chi'], ['debts', 'Công nợ'], ['members', 'Thành viên'], ['activity', 'Hoạt động']] as const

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
    <Page>
      <Navbar title="Nhóm" left={<Back to="/" />} />
      <Block strong inset className="text-center">
        <p className="text-red-500">{error}</p>
        <Button rounded tonal className="mt-3" onClick={() => nav('/')}>Về trang chủ</Button>
      </Block>
    </Page>
  )
  if (!data || !v) return <Page><Navbar title="" left={<Back to="/" />} /><Loading /></Page>
  return <GroupView data={data} v={v} xl={xl} tab={tab} pick={pick} reload={reload} />
}

function GroupView({ data, v, xl, tab, pick, reload }:
  { data: GroupData; v: View; xl: boolean; tab: Tab; pick: (t: Tab) => void; reload: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const share = useShareInvite(data.group)
  const gid = data.group.id
  const cur: Tab = xl && tab === 'debts' ? 'expenses' : tab
  const addExpense = () => nav(`/g/${gid}/expense/new`)
  const net = v.owedToMe - v.iOwe
  const count = data.members.filter((m) => m.active).length

  return (
    <Page className="pb-10 max-md:!bg-white max-md:dark:!bg-neutral-950">
      <Wrap className="xl:max-w-6xl">
        {/* ---- Vùng mint: tên nhóm + số dư + nút tắt ---- */}
        <section className="bg-[#d4ece1] px-4 pb-10 md:mx-4 md:mt-6 md:rounded-3xl md:p-5 md:pb-4 dark:bg-[#0e2a22]">
          <header className="flex items-center gap-3 pb-3 max-md:pt-[calc(env(safe-area-inset-top)+12px)]">
            <button onClick={() => nav('/')} aria-label="Quay lại"
              className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/70 active:bg-white md:hidden dark:bg-white/10">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <Avatar name={data.group.name} size={40} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[18px] leading-tight font-bold">{data.group.name}</div>
              <div className="text-[13px] opacity-60">{count} thành viên</div>
            </div>
            {v.me && <span className="hidden md:block">
              <Button rounded inline onClick={addExpense}><Plus className="mr-1 h-4 w-4" />Thêm khoản chi</Button>
            </span>}
          </header>

          <div className="fade-up rounded-3xl bg-white p-5 pb-4 shadow-[0_8px_24px_-10px_rgba(15,92,70,.25)] dark:bg-neutral-900 dark:shadow-none">
            <div className="text-[14px] opacity-60">{net > 0 ? 'Bạn được nhận' : net < 0 ? 'Bạn đang nợ' : 'Số dư của bạn'}</div>
            <div className={'text-[30px] leading-tight font-bold tracking-tight ' + (net < 0 ? 'text-red-500' : '')}>
              {net === 0 ? 'Đã cân 🎉' : <Money value={Math.abs(net)} />}
            </div>
            <div className="mt-3 grid grid-cols-3 border-t border-black/[.06] pt-3 dark:border-white/10">
              <Stat label="Bạn nợ" value={v.iOwe} cls="text-red-500" />
              <Stat label="Được nhận" value={v.owedToMe} cls="text-primary" border />
              <Stat label="Tổng chi nhóm" value={v.totalSpent} border />
            </div>
          </div>

          {v.me && (
            <div className="mt-4 grid grid-cols-4 gap-1">
              <Quick icon={<ReceiptText />} label="Thêm chi" onClick={addExpense} />
              <Quick icon={<HandCoins />} label="Trả nợ" onClick={() => (xl ? null : pick('debts'))} dot={v.needMyConfirm.length > 0} />
              <Quick icon={<UserPlus />} label="Mời bạn" onClick={share} />
              <Quick icon={<ClipboardCheck />} label="Chốt sổ" onClick={() => toast('Sắp có: chốt sổ và gửi vào nhóm Zalo')} />
            </div>
          )}
        </section>

        {/* ---- Tấm trắng: tab + nội dung (máy tính: thẻ, xl thêm cột Công nợ) ---- */}
        <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] xl:items-start xl:gap-6 xl:px-4">
          <section className="relative -mt-6 min-w-0 rounded-t-[28px] bg-white px-2 pt-4 md:mx-4 md:mt-4 md:rounded-3xl md:p-2 md:shadow-sm md:ring-1 md:ring-black/5 xl:mx-0 dark:bg-neutral-950 md:dark:bg-neutral-900 md:dark:ring-white/10">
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
          </section>
          {xl && (
            <section className="mt-4 min-w-0 rounded-3xl bg-white p-2 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
              <div className="flex items-center gap-1.5 px-3 pt-2 text-[18px] font-bold">Công nợ
                {v.needMyConfirm.length > 0 && <span className="h-2 w-2 rounded-full bg-red-500" />}</div>
              <DebtsTab data={data} v={v} />
            </section>
          )}
        </div>
      </Wrap>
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

const Note = ({ children }: { children: ReactNode }) => (
  <p className="mx-4 my-2 text-center text-[13px] opacity-50">{children}</p>
)

/* ------------------------------ Khoản chi ------------------------------ */
function ExpensesTab({ data, v, reload }: { data: GroupData; v: View; reload: () => void }) {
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

/* ------------------------------ Công nợ ------------------------------ */
function DebtsTab({ data, v }: { data: GroupData; v: View }) {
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

/* ------------------------------ Thành viên ------------------------------ */
function MembersTab({ data, v, reload, share }: { data: GroupData; v: View; reload: () => void; share: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const dialog = useDialog()
  const { busy, run } = useAction()
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [vname, setVname] = useState('')
  const [gname, setGname] = useState(data.group.name)
  const [gdesc, setGdesc] = useState(data.group.description)
  const active = data.members.filter((m) => m.active)

  const copyCode = async () => { await navigator.clipboard.writeText(data.group.invite_code); trackEvent('invite_copy', data.group.id); toast('Đã copy mã') }

  const addVirtual = () => run(async () => {
    await rpc('add_virtual_member', { p_group: data.group.id, p_name: vname })
    setVname(''); setAddOpen(false); reload()
  }, 'Đã thêm')
  const remove = async (m: Member) => {
    if (!(await dialog.confirm({ title: `Xóa ${m.display_name}?`, text: 'Thành viên sẽ bị xóa khỏi nhóm.', ok: 'Xóa', danger: true }))) return
    run(async () => { await rpc('remove_member', { p_member: m.id }); reload() }, 'Đã xóa thành viên')
  }
  const leave = async () => {
    if (!(await dialog.confirm({ title: 'Rời khỏi nhóm?', text: data.group.name, ok: 'Rời nhóm', danger: true }))) return
    run(async () => { await rpc('leave_group', { p_group: data.group.id }); nav('/', { replace: true }) }, 'Đã rời nhóm')
  }
  const delGroup = async () => {
    const t = await dialog.prompt({
      title: 'Xóa vĩnh viễn nhóm?',
      text: `Toàn bộ dữ liệu của "${data.group.name}" sẽ mất. Gõ XOA để xác nhận.`,
      ok: 'Xóa nhóm', danger: true, input: { placeholder: 'XOA' },
    })
    if (t?.trim().toUpperCase() !== 'XOA') return
    run(async () => { await rpc('delete_group', { p_group: data.group.id }); nav('/', { replace: true }) }, 'Đã xóa nhóm')
  }
  const saveGroup = () => run(async () => {
    await rpc('update_group', { p_group: data.group.id, p_name: gname, p_description: gdesc })
    setEditOpen(false); reload()
  }, 'Đã lưu')

  return (
    <>
      <div className="mx-1 mt-1 rounded-3xl bg-primary/[.07] p-4 text-center">
        <div className="text-[13px] opacity-55">Mã mời nhóm</div>
        <button onClick={copyCode}
          className="my-2 w-full rounded-2xl bg-white py-3 font-mono text-[30px] font-bold tracking-[0.25em] text-primary active:opacity-70 dark:bg-neutral-900">
          {data.group.invite_code}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Button rounded tonal onClick={copyCode}><Copy className="mr-1.5 h-4 w-4" />Copy mã</Button>
          <Button rounded onClick={share}><Share2 className="mr-1.5 h-4 w-4" />Gửi link</Button>
        </div>
      </div>

      <Sub right={<button onClick={() => setAddOpen(true)} className="flex items-center gap-1 text-[14px] font-medium text-primary">
        <UserPlus className="h-4 w-4" />Thành viên ảo</button>}>
        {active.length} thành viên
      </Sub>
      {active.map((m) => (
        <Row key={m.id}
          media={<Avatar name={m.display_name} url={v.avatarOf(m)} size={40} virtual={!m.user_id} />}
          title={<>{m.display_name}{m.id === v.me?.id && <span className="font-normal opacity-50"> (bạn)</span>}</>}
          sub={m.role === 'owner' ? 'Chủ nhóm' : m.user_id ? 'Thành viên' : 'Thành viên ảo'}
          right={v.isOwner && m.role !== 'owner' &&
            <button disabled={busy} onClick={() => remove(m)} aria-label="Xóa"
              className="rounded-full p-2 text-red-500 active:bg-red-500/10"><Trash2 className="h-5 w-5" /></button>} />
      ))}
      <p className="px-3 pt-1 pb-2 text-[13px] opacity-50">Thành viên ảo dùng cho người chưa cài app. Khi họ tham gia bằng mã mời, họ có thể chọn "nhận" thành viên ảo để giữ nguyên lịch sử.</p>

      <Sub>Nhóm</Sub>
      {v.isOwner && <Row onClick={() => setEditOpen(true)} title="Sửa tên / mô tả nhóm"
        media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10"><Pencil className="h-5 w-5 text-primary" /></span>} />}
      {v.isOwner
        ? <Row onClick={delGroup} chevron={false} title={<span className="text-red-500">Xóa nhóm</span>}
          media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10"><Trash2 className="h-5 w-5 text-red-500" /></span>} />
        : <Row onClick={leave} chevron={false} title={<span className="text-red-500">Rời nhóm</span>}
          media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10"><DoorOpen className="h-5 w-5 text-red-500" /></span>} />}

      <Sheet opened={addOpen} onClose={() => setAddOpen(false)} title="Thêm thành viên ảo">
        <form onSubmit={(e) => { e.preventDefault(); addVirtual() }}>
          <List strongIos insetIos>
            <ListInput label="Tên" type="text" placeholder="VD: Nam" value={vname} onChange={(e) => setVname(e.target.value)} />
          </List>
          <Block><Button large rounded type="submit" disabled={busy || !vname.trim()}>Thêm</Button></Block>
        </form>
      </Sheet>
      <Sheet opened={editOpen} onClose={() => setEditOpen(false)} title="Sửa nhóm">
        <List strongIos insetIos>
          <ListInput label="Tên nhóm" type="text" value={gname} onChange={(e) => setGname(e.target.value)} />
          <ListInput label="Mô tả" type="text" value={gdesc} onChange={(e) => setGdesc(e.target.value)} />
        </List>
        <Block><Button large rounded disabled={busy || !gname.trim()} onClick={saveGroup}>Lưu</Button></Block>
      </Sheet>
    </>
  )
}

/* ------------------------------ Hoạt động ------------------------------ */
function ActivityTab({ data }: { data: GroupData }) {
  if (!data.activities.length) return <Empty icon={<Inbox className="h-8 w-8" />} text="Chưa có hoạt động" />
  return <>{data.activities.map((a) => <ActivityRow key={a.id} a={a} />)}</>
}
