import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Block, Button, List, Page } from 'konsta/react'
import { ClipboardCheck, Eye, EyeOff, HandCoins, Inbox, QrCode, ReceiptText, UsersRound } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useMyGroups } from '@/data/me'
import { rpc } from '@/lib/supabase'
import { HIDE_KEY } from '@/lib/money'
import { ActivityRow } from '@/components/ActivityRow'
import { GroupRow, MintTop, Panel, PanelSheet, WhiteCard } from '@/components/ui/rows'
import { MainTabbar } from '@/components/layout/Tabbar'
import { MyQrSheet } from '@/components/MyQr'
import { ListInput, Avatar, Empty, Loading, Money, PageTitle, Sheet, useAction, useMinWidth, useToast, Wrap } from '@/components/ui/base'

type SheetKind = 'create' | 'join' | 'pickExpense' | 'pickSettle' | 'qr'

export default function Home() {
  const { profile } = useAuth()
  const { list, recent, people, groupName, error, reload } = useMyGroups()
  const [sheet, setSheet] = useState<SheetKind | null>(null)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [code, setCode] = useState('')
  const [hide, setHide] = useState(() => localStorage.getItem(HIDE_KEY) === '1')
  const { busy, run } = useAction()
  const toast = useToast()
  const nav = useNavigate()
  const loc = useLocation()
  const xl = useMinWidth(1280)

  // Sidebar / nút (+) yêu cầu mở "Tạo nhóm" / "Nhập mã mời"
  const want = (loc.state as { sheet?: 'create' | 'join' } | null)?.sheet
  useEffect(() => {
    if (want) { setSheet(want); nav('.', { replace: true, state: null }) }
  }, [want, nav])

  const totalOwe = list?.reduce((s, g) => s + g.iOwe, 0) ?? 0
  const totalOwed = list?.reduce((s, g) => s + g.owedToMe, 0) ?? 0
  const net = totalOwed - totalOwe
  const iOwePeople = people.filter((p) => p.net < 0).length

  const toggleHide = () => setHide((h) => { localStorage.setItem(HIDE_KEY, h ? '0' : '1'); return !h })
  const eye = (cls: string) => (
    <button onClick={toggleHide} aria-label={hide ? 'Hiện số tiền' : 'Ẩn số tiền'} className={cls}>
      {hide ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
    </button>
  )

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

  // 0 nhóm → báo; 1 nhóm → đi thẳng; nhiều nhóm → chọn
  const quickExpense = () => {
    if (!list) return toast('Đang tải danh sách nhóm, thử lại sau giây lát')
    if (!list.length) return toast('Tạo hoặc tham gia một nhóm trước', 'err')
    if (list.length === 1) return nav(`/g/${list[0].group.id}/expense/new`)
    setSheet('pickExpense')
  }

  // Chốt sổ: giống Thêm chi — 1 nhóm đi thẳng, nhiều nhóm thì chọn; trang nhóm tự mở sheet chốt sổ
  const quickSettle = () => {
    if (!list) return toast('Đang tải danh sách nhóm, thử lại sau giây lát')
    if (!list.length) return toast('Tạo hoặc tham gia một nhóm trước', 'err')
    if (list.length === 1) return nav('/g/' + list[0].group.id, { state: { settle: true } })
    setSheet('pickSettle')
  }

  const hidden = <span className="tracking-widest">••••••</span>

  /* ---- Vùng mint: lời chào + thẻ số dư + nút tắt ---- */
  const top = (
    <MintTop tab className="md:pb-4 xl:mx-0"
      media={<button onClick={() => nav('/profile')} aria-label="Tài khoản" className="active:opacity-70">
        <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={42} />
      </button>}
      title={<>
        <div className="text-[13px] font-normal opacity-60">Xin chào 👋</div>
        <div className="truncate text-[17px] leading-tight font-semibold">{profile?.display_name || ''}</div>
      </>}
      right={eye('flex h-10 w-10 items-center justify-center rounded-full bg-white/70 active:bg-white dark:bg-white/10')}>
      <WhiteCard className="p-5 pb-4">
        <div className="flex items-center justify-between">
          <div className="text-[14px] opacity-60">
            <span className="hidden md:inline">Xin chào {profile?.display_name || ''} 👋 · </span>
            {net > 0 ? 'Tổng được nhận' : net < 0 ? 'Tổng bạn đang nợ' : 'Số dư'}
          </div>
          {eye('-mr-1 hidden rounded-full p-1.5 opacity-60 hover:bg-black/5 hover:opacity-100 md:block dark:hover:bg-white/10')}
        </div>
        <div className={'text-[32px] leading-tight font-bold tracking-tight ' + (net < 0 ? 'text-red-500' : '')}>
          {hide ? hidden : net === 0 ? 'Không nợ ai 🎉' : <Money value={Math.abs(net)} />}
        </div>
        <div className="mt-3 grid grid-cols-2 border-t border-black/[.06] pt-3 dark:border-white/10">
          <div>
            <div className="text-[12px] opacity-55">Bạn nợ</div>
            <div className="text-[16px] font-semibold text-red-500">{hide ? hidden : <Money value={totalOwe} />}</div>
          </div>
          <div className="border-l border-black/[.06] pl-4 dark:border-white/10">
            <div className="text-[12px] opacity-55">Được nhận</div>
            <div className="text-[16px] font-semibold text-primary">{hide ? hidden : <Money value={totalOwed} />}</div>
          </div>
        </div>
      </WhiteCard>

      <div className="mt-4 grid grid-cols-4 gap-1">
        <Quick icon={<ReceiptText />} label="Thêm chi" onClick={quickExpense} />
        <Quick icon={<HandCoins />} label="Trả nợ" onClick={() => nav('/debts')} badge={iOwePeople || undefined} />
        <Quick icon={<ClipboardCheck />} label="Chốt sổ" onClick={quickSettle} />
        <Quick icon={<QrCode />} label="Mã QR" onClick={() => setSheet('qr')} />
      </div>
    </MintTop>
  )

  const groups = (
    <Panel title="Nhóm của bạn" className="xl:col-start-1">
      {error && (
        <div className="px-3 py-2 text-[14px] text-red-500">
          {error} <Button small clear inline onClick={reload}>Thử lại</Button>
        </div>
      )}
      {!list && !error && <Loading />}
      {list?.length === 0 && (
        <Empty icon={<UsersRound className="h-8 w-8" />} text="Chưa có nhóm nào. Bấm nút + để tạo nhóm hoặc nhập mã mời từ bạn bè." />
      )}
      {list?.map((g) => <GroupRow key={g.group.id} g={g} hide={hide} onClick={() => nav('/g/' + g.group.id)} />)}
    </Panel>
  )

  const shown = recent.slice(0, xl ? 10 : 5)
  const activity = !!list?.length && (
    <Panel title="Hoạt động gần đây" className="xl:col-start-2 xl:row-span-2 xl:row-start-1"
      right={<button onClick={() => nav('/activity')} className="text-[14px] font-medium text-primary">Xem tất cả</button>}>
      {shown.length === 0
        ? <Empty icon={<Inbox className="h-8 w-8" />} text="Chưa có hoạt động" />
        : shown.map((a) => <ActivityRow key={a.id} a={a} group={groupName[a.group_id]} hide={hide} onClick={() => nav('/g/' + a.group_id)} />)}
    </Panel>
  )

  return (
    <Page className="pb-28 max-md:!bg-white md:pb-10 max-md:dark:!bg-neutral-950">
      <Wrap className="xl:max-w-6xl">
        <PageTitle title="Tổng quan" />
        <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start xl:gap-x-6 xl:gap-y-4 xl:px-4">
          <div className="xl:col-start-1">{top}</div>
          {/* điện thoại: tấm nền trắng bo góc đè lên vùng mint; máy tính: các thẻ riêng */}
          <PanelSheet className="xl:contents">
            {groups}
            {activity}
          </PanelSheet>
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
            <input aria-label="Mã mời" maxLength={12} value={code} placeholder="MÃ MỜI" autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full rounded-2xl bg-black/5 px-4 py-4 text-center font-mono !text-2xl font-bold tracking-[0.25em] outline-none dark:bg-white/10" />
          </Block>
          <Block><Button large rounded type="submit" disabled={!code.trim()}>Tiếp tục</Button></Block>
        </form>
      </Sheet>

      <Sheet opened={sheet === 'pickExpense'} onClose={() => setSheet(null)} title="Thêm khoản chi vào nhóm">
        <div className="px-2 pt-1">
          {list?.map((g) => <GroupRow key={g.group.id} g={g} hide={hide}
            onClick={() => { setSheet(null); nav(`/g/${g.group.id}/expense/new`) }} />)}
        </div>
      </Sheet>

      <Sheet opened={sheet === 'pickSettle'} onClose={() => setSheet(null)} title="Chốt sổ nhóm nào?">
        <div className="px-2 pt-1">
          {list?.map((g) => <GroupRow key={g.group.id} g={g} hide={hide}
            onClick={() => { setSheet(null); nav('/g/' + g.group.id, { state: { settle: true } }) }} />)}
        </div>
      </Sheet>

      <MyQrSheet opened={sheet === 'qr'} onClose={() => setSheet(null)} />

      <MainTabbar active="home" />
    </Page>
  )
}

function Quick({ icon, label, onClick, badge }: { icon: ReactNode; label: string; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 py-1 transition-transform active:scale-95">
      <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white text-primary shadow-[0_2px_6px_rgba(15,92,70,.12)] dark:bg-neutral-900 [&>svg]:h-[22px] [&>svg]:w-[22px]">
        {icon}
        {badge != null && <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-semibold text-white">{badge}</span>}
      </span>
      <span className="text-[13px] font-medium">{label}</span>
    </button>
  )
}
