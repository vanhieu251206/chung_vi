import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Badge, Block, Button, List, ListInput, ListItem, Page } from 'konsta/react'
import { Eye, EyeOff, HandCoins, Inbox, Plus, ReceiptText, Ticket, UsersRound } from 'lucide-react'
import { useAuth } from '../auth'
import { useMyGroups, type MyGroupSummary } from '../data'
import { rpc } from '../supabase'
import { ActivityIcon } from '../components/activity'
import { Avatar, Empty, Loading, MainTabbar, Money, PageTitle, SectionTitle, Sheet, useAction, useToast, Wrap } from '../components/ui'
import { timeAgo } from '../utils'

type SheetKind = 'create' | 'join' | 'pickExpense' | 'pickPay'
const HIDE_KEY = 'chungvi.hideMoney'

export default function Home() {
  const { profile } = useAuth()
  const { list, recent, error, reload } = useMyGroups()
  const [sheet, setSheet] = useState<SheetKind | null>(null)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [code, setCode] = useState('')
  const [hide, setHide] = useState(() => localStorage.getItem(HIDE_KEY) === '1')
  const { busy, run } = useAction()
  const toast = useToast()
  const nav = useNavigate()
  const loc = useLocation()

  // Sidebar (máy tính) yêu cầu mở "Tạo nhóm" / "Nhập mã mời"
  const want = (loc.state as { sheet?: 'create' | 'join' } | null)?.sheet
  useEffect(() => {
    if (want) { setSheet(want); nav('.', { replace: true, state: null }) }
  }, [want, nav])

  const totalOwe = list?.reduce((s, g) => s + g.iOwe, 0) ?? 0
  const totalOwed = list?.reduce((s, g) => s + g.owedToMe, 0) ?? 0
  const net = totalOwed - totalOwe
  const owing = (list ?? []).filter((g) => g.iOwe > 0).sort((a, b) => b.iOwe - a.iOwe)
  const groupName = (gid: string) => list?.find((g) => g.group.id === gid)?.group.name ?? ''

  const toggleHide = () => setHide((h) => { localStorage.setItem(HIDE_KEY, h ? '0' : '1'); return !h })

  const create = () => run(async () => {
    if (!name.trim()) throw new Error('Nhập tên nhóm')
    const gid = await rpc<string>('create_group', { p_name: name, p_description: desc })
    setSheet(null); setName(''); setDesc('')
    nav('/g/' + gid)
  }, 'Đã tạo nhóm')

  const join = () => {
    const c = code.trim().toUpperCase()
    if (c) { setSheet(null); setCode(''); nav('/join/' + c) }
  }

  const openDebts = (gid: string) => { sessionStorage.setItem('tab-' + gid, 'debts'); nav('/g/' + gid) }

  // Nút tắt: 0 nhóm → báo; 1 nhóm → đi thẳng; nhiều nhóm → chọn
  const quickExpense = () => {
    if (!list?.length) return toast('Tạo hoặc tham gia một nhóm trước', 'err')
    if (list.length === 1) return nav(`/g/${list[0].group.id}/expense/new`)
    setSheet('pickExpense')
  }
  const quickPay = () => {
    if (!owing.length) return toast('Bạn không nợ ai 🎉')
    if (owing.length === 1) return openDebts(owing[0].group.id)
    setSheet('pickPay')
  }

  const hidden = <span className="tracking-widest">••••••</span>

  const balance = (
    <div className="hero hero-pattern fade-up mx-4 mt-3 rounded-3xl p-5 text-white">
      <div className="flex items-center justify-between">
        <div className="text-[14px] opacity-80">
          <span className="hidden md:inline">Xin chào {profile?.display_name || ''} 👋 · </span>
          {net > 0 ? 'Tổng được nhận' : net < 0 ? 'Tổng bạn đang nợ' : 'Số dư'}
        </div>
        <button onClick={toggleHide} aria-label={hide ? 'Hiện số tiền' : 'Ẩn số tiền'}
          className="-mr-1 rounded-full p-1.5 opacity-80 hover:bg-white/15 hover:opacity-100">
          {hide ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      <div className="text-[34px] leading-tight font-bold tracking-tight">
        {hide ? hidden : net === 0 ? 'Không nợ ai' : <Money value={Math.abs(net)} />}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white/15 px-3 py-2.5 backdrop-blur">
          <div className="text-[13px] opacity-80">Bạn nợ</div>
          <div className="text-[17px] font-semibold">{hide ? hidden : <Money value={totalOwe} />}</div>
        </div>
        <div className="rounded-2xl bg-white/15 px-3 py-2.5 backdrop-blur">
          <div className="text-[13px] opacity-80">Được nhận</div>
          <div className="text-[17px] font-semibold">{hide ? hidden : <Money value={totalOwed} />}</div>
        </div>
      </div>
    </div>
  )

  const actions = (
    <div className="mx-4 mt-4 grid grid-cols-4 gap-2 rounded-3xl bg-white p-3 shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10">
      <Quick icon={<Plus />} label="Tạo nhóm" onClick={() => setSheet('create')} />
      <Quick icon={<Ticket />} label="Mã mời" onClick={() => setSheet('join')} />
      <Quick icon={<ReceiptText />} label="Thêm chi" onClick={quickExpense} />
      <Quick icon={<HandCoins />} label="Trả nợ" onClick={quickPay} badge={owing.length || undefined} />
    </div>
  )

  const groups = <>
    <SectionTitle>Nhóm của bạn</SectionTitle>
    {error && (
      <Block strong inset className="text-red-500">
        {error} <Button small clear inline onClick={reload}>Thử lại</Button>
      </Block>
    )}
    {!list && !error && <Loading />}
    {list && list.length === 0 && (
      <Empty icon={<UsersRound className="h-8 w-8" />} text="Chưa có nhóm nào. Tạo nhóm mới hoặc nhập mã mời từ bạn bè." />
    )}
    {list && list.length > 0 && (
      <List strongIos insetIos dividersIos>
        {list.map((g) => <GroupRow key={g.group.id} g={g} hide={hide} onClick={() => nav('/g/' + g.group.id)} />)}
      </List>
    )}
  </>

  const activity = list && list.length > 0 && <>
    <SectionTitle>Hoạt động gần đây</SectionTitle>
    {recent.length === 0
      ? <Empty icon={<Inbox className="h-8 w-8" />} text="Chưa có hoạt động" />
      : <List strongIos insetIos dividersIos>
        {recent.map((a) => (
          <ListItem key={a.id} link chevronIos={false} onClick={() => nav('/g/' + a.group_id)}
            media={<ActivityIcon type={a.type} />}
            title={<span className="text-[15px] whitespace-normal">{a.title}</span>}
            subtitle={<span className="text-[13px]">{groupName(a.group_id)} · {timeAgo(a.created_at)}</span>}
            after={a.amount != null && <span className="text-[14px] font-semibold text-black dark:text-white">
              {hide ? '••••' : <Money value={a.amount} />}</span>} />
        ))}
      </List>}
  </>

  return (
    <Page className="pb-24 md:pb-10">
      {/* Điện thoại: header 1 hàng kiểu app Việt (avatar + lời chào | logo) thay large title */}
      <header className="flex items-center gap-3 px-4 pb-2 md:hidden" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}>
        <button onClick={() => nav('/profile')} aria-label="Tài khoản" className="active:opacity-70">
          <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={42} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] opacity-55">Xin chào 👋</div>
          <div className="truncate text-[17px] leading-tight font-semibold">{profile?.display_name || ''}</div>
        </div>
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="Chung Ví" className="h-9 w-9 rounded-[10px]" />
      </header>
      <Wrap className="xl:max-w-6xl">
        <PageTitle title="Tổng quan" />
        {/* Máy tính rộng: trái = số dư + nút tắt + nhóm, phải = hoạt động */}
        <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start xl:gap-2">
          <div className="min-w-0">
            {balance}
            {actions}
            {groups}
          </div>
          <div className="min-w-0 xl:-mt-8">{activity}</div>
        </div>
      </Wrap>

      <Sheet opened={sheet === 'create'} onClose={() => setSheet(null)} title="Tạo nhóm mới">
        <form onSubmit={(e) => { e.preventDefault(); create() }}>
          <List strongIos insetIos>
            <ListInput label="Tên nhóm" type="text" value={name} placeholder="VD: Phòng trọ 302, Đi Đà Lạt…"
              onChange={(e) => setName(e.target.value)} />
            <ListInput label="Mô tả (tuỳ chọn)" type="text" value={desc} onChange={(e) => setDesc(e.target.value)} />
          </List>
          <Block><Button large rounded type="submit" disabled={busy}>Tạo nhóm</Button></Block>
        </form>
      </Sheet>

      <Sheet opened={sheet === 'join'} onClose={() => setSheet(null)} title="Tham gia nhóm">
        <form onSubmit={(e) => { e.preventDefault(); join() }}>
          <Block>
            <input maxLength={12} value={code} placeholder="MÃ MỜI" autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full rounded-2xl bg-black/5 px-4 py-4 text-center font-mono !text-2xl font-bold tracking-[0.25em] outline-none dark:bg-white/10" />
          </Block>
          <Block><Button large rounded type="submit" disabled={!code.trim()}>Tiếp tục</Button></Block>
        </form>
      </Sheet>

      <Sheet opened={sheet === 'pickExpense'} onClose={() => setSheet(null)} title="Thêm khoản chi vào nhóm">
        <List strongIos insetIos dividersIos>
          {list?.map((g) => <GroupRow key={g.group.id} g={g} hide={hide}
            onClick={() => { setSheet(null); nav(`/g/${g.group.id}/expense/new`) }} />)}
        </List>
      </Sheet>

      <Sheet opened={sheet === 'pickPay'} onClose={() => setSheet(null)} title="Trả nợ trong nhóm">
        <List strongIos insetIos dividersIos>
          {owing.map((g) => <GroupRow key={g.group.id} g={g} hide={hide}
            onClick={() => { setSheet(null); openDebts(g.group.id) }} />)}
        </List>
      </Sheet>

      <MainTabbar active="groups" />
    </Page>
  )
}

function Quick({ icon, label, onClick, badge }: { icon: ReactNode; label: string; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-1.5 rounded-2xl py-2 active:scale-95 transition-transform">
      <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15 [&>svg]:h-6 [&>svg]:w-6">
        {icon}
        {badge != null && <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-semibold text-white">{badge}</span>}
      </span>
      <span className="text-[13px] font-medium">{label}</span>
    </button>
  )
}

function GroupRow({ g, hide, onClick }: { g: MyGroupSummary; hide: boolean; onClick: () => void }) {
  const n = g.owedToMe - g.iOwe
  return (
    <ListItem link chevronIos={false} onClick={onClick}
      media={<Avatar name={g.group.name} size={44} />}
      title={<span className="font-semibold">{g.group.name}</span>}
      subtitle={<span className="flex items-center gap-1.5">
        {g.memberCount} thành viên
        {g.pendingForMe > 0 && <Badge className="!bg-amber-500">{g.pendingForMe}</Badge>}
      </span>}
      after={n === 0
        ? <span className="text-[14px] opacity-50">Đã cân</span>
        : <div className="text-right">
          <div className="text-[12px] opacity-50">{n > 0 ? 'được nhận' : 'bạn nợ'}</div>
          <div className={'text-[15px] font-semibold ' + (n > 0 ? 'text-primary' : 'text-red-500')}>
            {hide ? '••••' : <Money value={n} />}
          </div>
        </div>} />
  )
}
