import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Block, BlockFooter, Button, Chip, Fab, List, ListInput, ListItem, Navbar, Page, Segmented, SegmentedButton } from 'konsta/react'
import {
  ArrowRightLeft, Ban, CircleCheck, CircleX, Clock, Copy, DoorOpen, Hand, Inbox, Pencil, Plus, ReceiptText,
  Share2, Sparkles, Trash2, UserPlus, UserRound,
} from 'lucide-react'
import { useGroupData, useGroupView, type GroupData } from '../data'
import { rpc } from '../supabase'
import { Avatar, Back, Empty, Loading, Money, SectionTitle, Sheet, useAction, useDialog, useMinWidth, useToast, Wrap } from '../components/ui'
import { fmt, fmtDate, inviteLink, remain, timeAgo } from '../utils'
import type { Expense, Member } from '../types'

type Tab = 'expenses' | 'debts' | 'members' | 'activity'
type View = NonNullable<ReturnType<typeof useGroupView>>

const TABS = [['expenses', 'Chi tiêu'], ['debts', 'Công nợ'], ['members', 'Thành viên'], ['activity', 'Hoạt động']] as const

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

  const cur: Tab = xl && tab === 'debts' ? 'expenses' : tab
  const showFab = v.me && (cur === 'expenses' || cur === 'debts')
  const addExpense = () => nav(`/g/${gid}/expense/new`)

  return (
    <Page className={showFab ? 'pb-28 md:pb-10' : 'pb-8'}>
      <Navbar title={data.group.name} subtitle={`${data.members.filter((m) => m.active).length} thành viên`}
        left={<span className="md:hidden"><Back to="/" /></span>}
        right={v.me && (
          <span className="mr-2 hidden md:block">
            <Button small rounded inline onClick={addExpense}><Plus className="mr-1 h-4 w-4" />Thêm khoản chi</Button>
          </span>
        )}
        subnavbar={
          <div className="mx-auto w-full max-w-xl">
          <Segmented strong>
            {TABS.filter(([k]) => !(xl && k === 'debts')).map(([k, l]) => (
              <SegmentedButton key={k} active={cur === k} onClick={() => pick(k)}>
                <span className="relative">
                  {l}
                  {k === 'debts' && v.needMyConfirm.length > 0 &&
                    <span className="absolute -top-0.5 -right-2 h-2 w-2 rounded-full bg-red-500" />}
                </span>
              </SegmentedButton>
            ))}
          </Segmented>
          </div>
        } />

      <Wrap className="xl:max-w-6xl">
      <div className="hero mx-4 mt-4 grid grid-cols-3 gap-2 rounded-3xl p-4 text-white">
        <Stat label="Bạn nợ" value={v.iOwe} />
        <Stat label="Được nhận" value={v.owedToMe} />
        <Stat label="Tổng chi" value={v.totalSpent} />
      </div>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] xl:items-start">
        <div key={cur} className="fade-up min-w-0">
          {cur === 'expenses' && <ExpensesTab data={data} v={v} reload={reload} />}
          {cur === 'debts' && <DebtsTab data={data} v={v} />}
          {cur === 'members' && <MembersTab data={data} v={v} reload={reload} />}
          {cur === 'activity' && <ActivityTab data={data} />}
        </div>
        {xl && (
          <div className="min-w-0">
            <SectionTitle>
              <span className="flex items-center gap-1.5">Công nợ
                {v.needMyConfirm.length > 0 && <span className="h-2 w-2 rounded-full bg-red-500" />}</span>
            </SectionTitle>
            <DebtsTab data={data} v={v} />
          </div>
        )}
      </div>
      </Wrap>

      {showFab && (
        <Fab className="fixed right-4 z-20 md:hidden" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
          icon={<Plus className="h-6 w-6" />} text="Thêm khoản chi" textPosition="after"
          onClick={addExpense} />
      )}
    </Page>
  )
}

const Stat = ({ label, value }: { label: string; value: number }) => (
  <div className="min-w-0">
    <div className="text-[12px] opacity-80">{label}</div>
    <Money value={value} className="block truncate text-[16px] font-semibold" />
  </div>
)

const Note = ({ children }: { children: ReactNode }) => (
  <p className="mx-4 my-2 text-center text-[13px] opacity-50 ios:mx-8">{children}</p>
)

/* ------------------------------ Khoản chi ------------------------------ */
function ExpensesTab({ data, v, reload }: { data: GroupData; v: View; reload: () => void }) {
  const [sel, setSel] = useState<Expense | null>(null)
  if (!data.expenses.length) return <Empty icon={<ReceiptText className="h-8 w-8" />} text="Chưa có khoản chi nào" />

  const byMonth = new Map<string, Expense[]>()
  for (const e of data.expenses) {
    const k = e.expense_date.slice(0, 7)
    byMonth.set(k, [...(byMonth.get(k) || []), e])
  }
  return (
    <>
      {[...byMonth.entries()].map(([month, list]) => (
        <div key={month}>
          <SectionTitle right={<span className="tabular font-normal opacity-60">{fmt(list.reduce((s, e) => s + e.amount, 0))}</span>}>
            Tháng {month.slice(5)}/{month.slice(0, 4)}
          </SectionTitle>
          <List strongIos insetIos dividersIos>
            {list.map((e) => {
              const payer = v.byId[e.payer_member_id]
              const myShare = v.me ? data.shares.find((s) => s.expense_id === e.id && s.member_id === v.me!.id)?.share ?? 0 : 0
              const iPaid = v.me?.id === e.payer_member_id
              return (
                <ListItem key={e.id} link chevronIos={false} onClick={() => setSel(e)}
                  media={<div className="flex h-11 w-11 flex-col items-center justify-center rounded-xl bg-primary/10 leading-none text-primary">
                    <b className="text-[16px]">{e.expense_date.slice(8, 10)}</b>
                    <span className="text-[10px] opacity-70">th{Number(e.expense_date.slice(5, 7))}</span>
                  </div>}
                  title={<span className="font-medium">{e.title}</span>}
                  subtitle={<span className="tabular">{iPaid ? 'Bạn' : payer?.display_name} trả {fmt(e.amount)}</span>}
                  after={iPaid
                    ? (e.amount - myShare > 0
                      ? <Amt label="cho mượn" value={e.amount - myShare} pos />
                      : <span className="opacity-40">—</span>)
                    : myShare > 0 ? <Amt label="bạn nợ" value={myShare} />
                      : <span className="text-[13px] opacity-40">không tham gia</span>}
                />
              )
            })}
          </List>
        </div>
      ))}
      <ExpenseSheet data={data} v={v} expense={sel} onClose={() => setSel(null)} reload={reload} />
    </>
  )
}

const Amt = ({ label, value, pos }: { label: string; value: number; pos?: boolean }) => (
  <div className="text-right">
    <div className="text-[12px] opacity-50">{label}</div>
    <div className={'tabular text-[15px] font-semibold ' + (pos ? 'text-primary' : 'text-red-500')}>{fmt(value)}</div>
  </div>
)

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
        <SectionTitle>Chờ bạn xác nhận</SectionTitle>
        {v.needMyConfirm.map((p) => {
          const m = v.byId[p.from_member_id]
          return (
            <Block key={p.id} strong inset className="!my-2 space-y-3 ring-2 ring-amber-400/60">
              <div className="flex items-center gap-3">
                <Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={40} />
                <div className="min-w-0 flex-1">
                  <div><b>{m?.display_name}</b> báo đã trả bạn</div>
                  <div className="truncate text-[13px] opacity-50">{timeAgo(p.created_at)}{p.payer_note && ' · ' + p.payer_note}</div>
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
            </Block>
          )
        })}
      </>}

      {myPendingOut.length > 0 && <>
        <SectionTitle>Bạn đã báo trả · chờ xác nhận</SectionTitle>
        <List strongIos insetIos dividersIos>
          {myPendingOut.map((p) => (
            <ListItem key={p.id} link onClick={() => nav(`/g/${gid}/pair/${p.to_member_id}`)}
              media={<Clock className="h-5 w-5 text-amber-500" />}
              title={<>Trả cho <b>{v.byId[p.to_member_id]?.display_name}</b></>}
              after={<span className="tabular font-semibold text-amber-600">{fmt(p.amount)}</span>} />
          ))}
        </List>
      </>}

      <SectionTitle>Của bạn</SectionTitle>
      {!v.me ? <Note>Bạn không còn trong nhóm.</Note> : others.length === 0
        ? <Empty icon={<Sparkles className="h-8 w-8" />} text="Bạn không nợ ai và không ai nợ bạn" />
        : (
          <List strongIos insetIos dividersIos>
            {others.map(([mid, x]) => {
              const m = v.byId[mid]
              const n = x.theyOwe - x.iOwe
              return (
                <ListItem key={mid} link onClick={() => nav(`/g/${gid}/pair/${mid}`)}
                  media={<Avatar name={m?.display_name || '?'} url={v.avatarOf(m)} size={40} virtual={!m?.user_id} />}
                  title={<span className="font-medium">{m?.display_name}</span>}
                  subtitle={<span className="tabular">
                    {x.iOwe > 0 && <>Bạn nợ {fmt(x.iOwe)}</>}
                    {x.iOwe > 0 && x.theyOwe > 0 && ' · '}
                    {x.theyOwe > 0 && <>Nợ bạn {fmt(x.theyOwe)}</>}
                  </span>}
                  after={<Money value={n} sign className={'font-semibold ' + (n >= 0 ? 'text-primary' : 'text-red-500')} />}
                />
              )
            })}
          </List>
        )}

      <SectionTitle>Toàn nhóm</SectionTitle>
      {v.pairs.length === 0 ? <Note>Không còn công nợ</Note> : (
        <List strongIos insetIos dividersIos>
          {v.pairs.map((p) => (
            <ListItem key={p.from + p.to}
              media={<ArrowRightLeft className="h-4 w-4 opacity-40" />}
              title={<span className="text-[15px]">
                <b>{v.byId[p.from]?.display_name}</b> <span className="opacity-50">nợ</span> <b>{v.byId[p.to]?.display_name}</b>
              </span>}
              after={<span className="tabular font-semibold text-black dark:text-white">{fmt(p.total)}</span>} />
          ))}
        </List>
      )}
      {confirmed > 0 && v.me && <Note>{confirmed} khoản thanh toán đã xác nhận · xem chi tiết trong từng người</Note>}
    </>
  )
}

/* ------------------------------ Thành viên ------------------------------ */
function MembersTab({ data, v, reload }: { data: GroupData; v: View; reload: () => void }) {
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
      <Block strong inset className="text-center">
        <div className="text-[13px] opacity-50">Mã mời nhóm</div>
        <button onClick={copyCode}
          className="my-2 w-full rounded-2xl bg-primary/10 py-3 font-mono text-[30px] font-bold tracking-[0.25em] text-primary active:opacity-70">
          {data.group.invite_code}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Button rounded tonal onClick={copyCode}><Copy className="mr-1.5 h-4 w-4" />Copy mã</Button>
          <Button rounded onClick={share}><Share2 className="mr-1.5 h-4 w-4" />Gửi link</Button>
        </div>
      </Block>

      <SectionTitle right={<Button small clear inline onClick={() => setAddOpen(true)}>
        <UserPlus className="mr-1 h-4 w-4" />Thành viên ảo</Button>}>
        {active.length} thành viên
      </SectionTitle>
      <List strongIos insetIos dividersIos className="!mb-2">
        {active.map((m) => (
          <ListItem key={m.id}
            media={<Avatar name={m.display_name} url={v.avatarOf(m)} size={40} virtual={!m.user_id} />}
            title={<span className="font-medium">{m.display_name}{m.id === v.me?.id && <span className="opacity-50"> (bạn)</span>}</span>}
            subtitle={m.role === 'owner' ? 'Chủ nhóm' : m.user_id ? 'Thành viên' : 'Thành viên ảo'}
            after={v.isOwner && m.role !== 'owner' &&
              <button disabled={busy} onClick={() => remove(m)} aria-label="Xóa"
                className="rounded-full p-2 text-red-500 active:bg-red-500/10"><Trash2 className="h-5 w-5" /></button>}
          />
        ))}
      </List>
      <BlockFooter>Thành viên ảo dùng cho người chưa cài app. Khi họ tham gia bằng mã mời, họ có thể chọn "nhận" thành viên ảo để giữ nguyên lịch sử.</BlockFooter>

      <SectionTitle>Nhóm</SectionTitle>
      <List strongIos insetIos dividersIos>
        {v.isOwner && <ListItem link title="Sửa tên / mô tả nhóm" media={<Pencil className="h-5 w-5 text-primary" />}
          onClick={() => setEditOpen(true)} />}
        {v.isOwner
          ? <ListItem link chevronIos={false} title={<span className="text-red-500">Xóa nhóm</span>}
            media={<Trash2 className="h-5 w-5 text-red-500" />} onClick={delGroup} />
          : <ListItem link chevronIos={false} title={<span className="text-red-500">Rời nhóm</span>}
            media={<DoorOpen className="h-5 w-5 text-red-500" />} onClick={leave} />}
      </List>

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
const ACT: Record<string, [typeof Plus, string]> = {
  group_created: [Sparkles, 'text-violet-500 bg-violet-500/10'],
  member_joined: [Hand, 'text-sky-500 bg-sky-500/10'],
  member_left: [DoorOpen, 'text-neutral-500 bg-neutral-500/10'],
  member_removed: [Ban, 'text-red-500 bg-red-500/10'],
  virtual_member_created: [UserRound, 'text-sky-500 bg-sky-500/10'],
  expense_created: [ReceiptText, 'text-primary bg-primary/10'],
  expense_updated: [Pencil, 'text-amber-500 bg-amber-500/10'],
  expense_deleted: [Trash2, 'text-red-500 bg-red-500/10'],
  payment_created: [Clock, 'text-amber-500 bg-amber-500/10'],
  payment_confirmed: [CircleCheck, 'text-primary bg-primary/10'],
  payment_rejected: [CircleX, 'text-red-500 bg-red-500/10'],
}
function ActivityTab({ data }: { data: GroupData }) {
  if (!data.activities.length) return <Empty icon={<Inbox className="h-8 w-8" />} text="Chưa có hoạt động" />
  return (
    <List strongIos insetIos dividersIos className="!mt-4">
      {data.activities.map((a) => {
        const [Icon, cls] = ACT[a.type] || [Sparkles, 'opacity-50 bg-black/5']
        return (
          <ListItem key={a.id}
            media={<div className={'flex h-9 w-9 items-center justify-center rounded-full ' + cls}><Icon className="h-[18px] w-[18px]" /></div>}
            title={<span className="text-[15px] whitespace-normal">{a.title}</span>}
            subtitle={timeAgo(a.created_at)}
            after={a.amount != null && <span className="tabular text-[14px] font-semibold text-black dark:text-white">{fmt(a.amount)}</span>}
          />
        )
      })}
    </List>
  )
}
