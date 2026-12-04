import { useEffect, useRef, useState } from 'react'
import { Block, BlockFooter, Button, List, ListItem, Page, Segmented, SegmentedButton } from 'konsta/react'
import { Camera, ChartColumn, CreditCard, KeyRound, Landmark, LogOut, MessageSquareText, Moon, ShieldCheck, Sun, SunMoon, UserRound } from 'lucide-react'
import { setScheme, useScheme, type Scheme } from '@/lib/theme'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { ListInput, Avatar, Card, PageTitle, SectionTitle, useAction, useDialog, useMinWidth, Wrap } from '@/components/ui/base'
import { BANKS } from '@/lib/bank'
import { MainTabbar } from '@/components/layout/Tabbar'
import { MintTop, WhiteCard } from '@/components/ui/rows'
import { useIsAdmin } from '@/lib/analytics'
import { useNavigate } from 'react-router-dom'
import { AvatarCropper } from '@/components/AvatarCropper'
import { FeedbackSheet } from '@/components/Feedback'

const ic = 'h-5 w-5 opacity-50'
const SCHEMES = [['system', 'Tự động', SunMoon], ['light', 'Sáng', Sun], ['dark', 'Tối', Moon]] as const satisfies readonly (readonly [Scheme, string, unknown])[]

export default function ProfilePage() {
  const { session, profile, refreshProfile } = useAuth()
  const [name, setName] = useState('')
  const [bin, setBin] = useState('')
  const [acc, setAcc] = useState('')
  const [holder, setHolder] = useState('')
  const [pw, setPw] = useState('')
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [fbOpen, setFbOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const { busy, run } = useAction()
  const dialog = useDialog()
  const wide = useMinWidth(768)
  const scheme = useScheme()
  const admin = useIsAdmin(session?.user.id)
  const nav = useNavigate()
  const uid = session!.user.id

  useEffect(() => {
    if (!profile) return
    setName(profile.display_name)
    setBin(profile.bank_bin || '')
    setAcc(profile.bank_account_number || '')
    setHolder(profile.bank_account_name || '')
  }, [profile])

  const save = () => run(async () => {
    if (!name.trim()) throw new Error('Tên không được trống')
    const { error } = await supabase.from('profiles').update({
      display_name: name.trim(),
      bank_bin: bin || null,
      bank_account_number: acc.replace(/\s/g, '') || null,
      bank_account_name: holder.trim().toUpperCase() || null,
    }).eq('id', uid)
    if (error) throw error
    await refreshProfile()
  }, 'Đã lưu hồ sơ')

  const upload = (blob: Blob) => run(async () => {
    setCropFile(null)
    const path = `${uid}/avatar-${Date.now()}.jpg`
    const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw error
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
    const { error: e2 } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', uid)
    if (e2) throw e2
    await refreshProfile()
  }, 'Đã đổi ảnh đại diện')

  const changePw = () => run(async () => {
    if (pw.length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) throw error
    setPw('')
  }, 'Đã đổi mật khẩu')

  const signOut = async () => {
    if (await dialog.confirm({ title: 'Đăng xuất?', ok: 'Đăng xuất', danger: true })) supabase.auth.signOut()
  }

  const avatarBlock = (
    <div className="flex flex-col items-center gap-1 pt-2 pb-4 md:pt-6">
      <button onClick={() => fileRef.current?.click()} className="relative active:opacity-80" aria-label="Đổi ảnh">
        <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={92} />
        <span className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white ring-4 ring-[var(--k-bg,white)] dark:ring-black">
          <Camera className="h-4 w-4" />
        </span>
      </button>
      <div className="mt-2 text-xl font-semibold">{profile?.display_name}</div>
      <div className="max-w-full truncate px-4 text-[14px] opacity-50">{session?.user.email}</div>
    </div>
  )

  return (
    <Page className="pb-28 max-md:!bg-white md:pb-10 max-md:dark:!bg-neutral-950">
      <Wrap className="max-w-5xl">
      {/* Điện thoại: thẻ hồ sơ trên nền mint */}
      <div className="md:hidden">
        <MintTop tab title="Tài khoản">
          <WhiteCard>{avatarBlock}</WhiteCard>
        </MintTop>
      </div>
      <PageTitle title="Tài khoản" />

      <div className="md:grid md:grid-cols-[260px_minmax(0,1fr)] md:items-start md:gap-6 md:px-4">
        {/* Cột trái (máy tính): thẻ hồ sơ + đăng xuất */}
        <Card className="hidden md:sticky md:top-6 md:block md:pb-4">
          {avatarBlock}
          <div className="hidden space-y-2 px-4 md:block">
            <Button rounded tonal onClick={() => setFbOpen(true)}>
              <MessageSquareText className="mr-2 h-4 w-4" />Góp ý / Báo lỗi
            </Button>
            <Button rounded outline className="!text-red-500" onClick={signOut}>
              <LogOut className="mr-2 h-4 w-4" />Đăng xuất
            </Button>
            <button onClick={() => nav('/privacy')} className="w-full pt-1 text-center text-[13px] opacity-50 hover:underline">
              Chính sách quyền riêng tư
            </button>
          </div>
        </Card>

        <div className="relative -mt-6 rounded-t-[28px] bg-white pt-1 md:mt-0 md:space-y-6 md:rounded-none md:bg-transparent md:pt-0 dark:bg-neutral-950 md:dark:bg-transparent">
          <Card>
            <SectionTitle>Hồ sơ</SectionTitle>
            <List strongIos insetIos className="md:!mt-10 md:!mb-4">
              <ListInput outline label="Tên hiển thị" type="text" value={name} media={<UserRound className={ic} />}
                onChange={(e) => setName(e.target.value)} />
            </List>

            <SectionTitle>Tài khoản nhận tiền</SectionTitle>
            <BlockFooter className="!mt-7 !mb-2">Để bạn bè quét mã VietQR khi trả nợ cho bạn.</BlockFooter>
            <List strongIos insetIos className="md:!mt-2 md:!mb-4">
              <ListInput outline label="Ngân hàng" type="select" dropdown value={bin} media={<Landmark className={ic} />}
                onChange={(e) => setBin(e.target.value)}>
                <option value="">— Chọn ngân hàng —</option>
                {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
              </ListInput>
              <ListInput outline label="Số tài khoản" type="text" inputMode="numeric" value={acc} media={<CreditCard className={ic} />}
                onChange={(e) => setAcc(e.target.value)} />
              <ListInput outline label="Tên chủ tài khoản" type="text" value={holder} placeholder="NGUYEN VAN A"
                inputClassName="uppercase" media={<UserRound className={ic} />} onChange={(e) => setHolder(e.target.value)} />
            </List>
            <Block className="!-mt-2 md:!mt-0 md:!mb-5 md:flex md:justify-end">
              <Button large={!wide} rounded inline={wide} className="md:px-8" disabled={busy} onClick={save}>Lưu hồ sơ</Button>
            </Block>
          </Card>

          <Card>
            <SectionTitle>Giao diện</SectionTitle>
            <Block className="!mt-8 md:!mt-10 md:!mb-5">
              <Segmented strong>
                {SCHEMES.map(([k, label, Icon]) => (
                  <SegmentedButton key={k} active={scheme === k} onClick={() => setScheme(k)}>
                    <span className="flex items-center justify-center gap-1.5"><Icon className="h-4 w-4" />{label}</span>
                  </SegmentedButton>
                ))}
              </Segmented>
              <p className="mt-2 text-[13px] opacity-50">"Tự động" đổi theo chế độ sáng / tối của máy.</p>
            </Block>
          </Card>

          <Card>
            <SectionTitle>Bảo mật</SectionTitle>
            <List strongIos insetIos className="md:!mt-10 md:!mb-4">
              <ListInput outline label="Mật khẩu mới" type="password" autoComplete="new-password" value={pw} placeholder="Tối thiểu 6 ký tự"
                media={<KeyRound className={ic} />} onChange={(e) => setPw(e.target.value)} />
            </List>
            <Block className="!-mt-2 md:!mt-0 md:!mb-5 md:flex md:justify-end">
              <Button large={!wide} rounded tonal inline={wide} className="md:px-8" disabled={busy || !pw} onClick={changePw}>Đổi mật khẩu</Button>
            </Block>
          </Card>
        </div>
      </div>

      <List strongIos insetIos className="md:hidden">
        <ListItem link title="Góp ý / Báo lỗi" media={<MessageSquareText className="h-5 w-5 text-primary" />} onClick={() => setFbOpen(true)} />
        <ListItem link title="Chính sách quyền riêng tư" media={<ShieldCheck className="h-5 w-5 text-primary" />} onClick={() => nav('/privacy')} />
        {admin && <ListItem link title="Quản trị" media={<ChartColumn className="h-5 w-5 text-primary" />} onClick={() => nav('/admin')} />}
        <ListItem link chevronIos={false} title={<span className="text-red-500">Đăng xuất</span>}
          media={<LogOut className="h-5 w-5 text-red-500" />} onClick={signOut} />
      </List>
      <p className="text-center text-[12px] opacity-40 md:mt-8">Chung Ví · PWA</p>
      </Wrap>

      {/* 1 ô chọn file dùng chung (khối avatar hiện ở 2 chỗ: điện thoại / máy tính) */}
      <input ref={fileRef} type="file" accept="image/*" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) setCropFile(f); e.target.value = '' }} />
      {cropFile && <AvatarCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={upload} />}

      <FeedbackSheet opened={fbOpen} onClose={() => setFbOpen(false)} />

      <MainTabbar active="me" />
    </Page>
  )
}
