import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Badge, Block, Button, List, ListInput, ListItem, Navbar, Page } from 'konsta/react'
import { Plus, Ticket, UsersRound } from 'lucide-react'
import { useAuth } from '../auth'
import { useMyGroups } from '../data'
import { rpc } from '../supabase'
import { Avatar, Empty, Loading, MainTabbar, Money, PageTitle, SectionTitle, Sheet, useAction, Wrap } from '../components/ui'

export default function Home() {
  const { profile } = useAuth()
  const { list, error, reload } = useMyGroups()
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [code, setCode] = useState('')
  const { busy, run } = useAction()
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

  return (
    <Page className="pb-24 md:pb-10">
      <Navbar large transparent centerTitle title="Chung Ví" className="md:hidden"
        right={<button onClick={() => nav('/profile')} aria-label="Tài khoản" className="mr-2 md:hidden">
          <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={34} />
        </button>} />
      <Wrap>
      <PageTitle title="Tổng quan" />

      <div className="hero fade-up mx-4 mt-2 rounded-3xl p-5 text-white">
        <div className="text-[15px] opacity-85">Xin chào {profile?.display_name || ''} 👋</div>
        <div className="mt-1 text-[34px] font-bold leading-tight tracking-tight">
          {net === 0 ? 'Không nợ ai' : <Money value={net} sign />}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/15 px-3 py-2.5 backdrop-blur">
            <div className="text-[13px] opacity-80">Bạn nợ</div>
            <Money value={totalOwe} className="text-[17px] font-semibold" />
          </div>
          <div className="rounded-2xl bg-white/15 px-3 py-2.5 backdrop-blur">
            <div className="text-[13px] opacity-80">Được nhận</div>
            <Money value={totalOwed} className="text-[17px] font-semibold" />
          </div>
        </div>
      </div>

      <Block className="!my-5 grid grid-cols-2 gap-3">
        <Button large rounded onClick={() => setSheet('create')}><Plus className="mr-1 h-5 w-5" />Tạo nhóm</Button>
        <Button large rounded tonal onClick={() => setSheet('join')}><Ticket className="mr-1 h-5 w-5" />Mã mời</Button>
      </Block>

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
          {list.map((g) => {
            const n = g.owedToMe - g.iOwe
            return (
              <ListItem key={g.group.id} link chevronIos={false} onClick={() => nav('/g/' + g.group.id)}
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
                    <Money value={n} className={'text-[15px] font-semibold ' + (n > 0 ? 'text-primary' : 'text-red-500')} />
                  </div>}
              />
            )
          })}
        </List>
      )}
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

      <MainTabbar active="groups" />
    </Page>
  )
}
