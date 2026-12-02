import { useEffect, useRef, useState } from 'react'
import { Block, BlockFooter, Button, List, ListInput, ListItem, Navbar, Page, Segmented, SegmentedButton } from 'konsta/react'
import { Camera, CreditCard, KeyRound, Landmark, LogOut, UserRound } from 'lucide-react'
import { useAuth } from '../auth'
import { supabase } from '../supabase'
import { Avatar, MainTabbar, SectionTitle, useAction, useDialog } from '../components/ui'
import { getThemePref, setThemePref, type ThemePref } from '../theme'
import { BANKS } from '../utils'

const ic = 'h-5 w-5 opacity-50'

/** Thu nhỏ ảnh về 256px JPEG trước khi upload */
async function resize(file: File, size = 256): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = size
  c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Không xử lý được ảnh'))), 'image/jpeg', 0.85))
}

export default function ProfilePage() {
  const { session, profile, refreshProfile } = useAuth()
  const [name, setName] = useState('')
  const [bin, setBin] = useState('')
  const [acc, setAcc] = useState('')
  const [holder, setHolder] = useState('')
  const [pw, setPw] = useState('')
  const [theme, setTheme] = useState<ThemePref>(getThemePref)
  const fileRef = useRef<HTMLInputElement>(null)
  const { busy, run } = useAction()
  const dialog = useDialog()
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

  const upload = (f: File) => run(async () => {
    const blob = await resize(f)
    const path = `${uid}/avatar-${Date.now()}.jpg`
    const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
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

  const pickTheme = (t: ThemePref) => { setTheme(t); setThemePref(t) }
  const signOut = async () => {
    if (await dialog.confirm({ title: 'Đăng xuất?', ok: 'Đăng xuất', danger: true })) supabase.auth.signOut()
  }

  return (
    <Page className="pb-28">
      <Navbar large transparent centerTitle title="Tài khoản" />

      <div className="flex flex-col items-center gap-1 pt-2 pb-4">
        <button onClick={() => fileRef.current?.click()} className="relative active:opacity-80" aria-label="Đổi ảnh">
          <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={92} />
          <span className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white ring-4 ring-[var(--k-bg,white)] dark:ring-black">
            <Camera className="h-4 w-4" />
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} />
        <div className="mt-2 text-xl font-semibold">{profile?.display_name}</div>
        <div className="text-[14px] opacity-50">{session?.user.email}</div>
      </div>

      <SectionTitle>Hồ sơ</SectionTitle>
      <List strongIos insetIos>
        <ListInput label="Tên hiển thị" type="text" value={name} media={<UserRound className={ic} />}
          onChange={(e) => setName(e.target.value)} />
      </List>

      <SectionTitle>Tài khoản nhận tiền</SectionTitle>
      <BlockFooter className="!-mt-1 !mb-2">Để bạn bè quét mã VietQR khi trả nợ cho bạn.</BlockFooter>
      <List strongIos insetIos>
        <ListInput label="Ngân hàng" type="select" dropdown value={bin} media={<Landmark className={ic} />}
          onChange={(e) => setBin(e.target.value)}>
          <option value="">— Chọn ngân hàng —</option>
          {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
        </ListInput>
        <ListInput label="Số tài khoản" type="text" inputMode="numeric" value={acc} media={<CreditCard className={ic} />}
          onChange={(e) => setAcc(e.target.value)} />
        <ListInput label="Tên chủ tài khoản" type="text" value={holder} placeholder="NGUYEN VAN A"
          inputClassName="uppercase" media={<UserRound className={ic} />} onChange={(e) => setHolder(e.target.value)} />
      </List>
      <Block className="!-mt-2"><Button large rounded disabled={busy} onClick={save}>Lưu hồ sơ</Button></Block>

      <SectionTitle>Giao diện</SectionTitle>
      <Block className="!my-2">
        <Segmented strong>
          {([['auto', 'Tự động'], ['ios', 'iOS'], ['material', 'Android']] as const).map(([k, l]) => (
            <SegmentedButton key={k} active={theme === k} onClick={() => pickTheme(k)}>{l}</SegmentedButton>
          ))}
        </Segmented>
      </Block>

      <SectionTitle>Bảo mật</SectionTitle>
      <List strongIos insetIos>
        <ListInput label="Mật khẩu mới" type="password" autoComplete="new-password" value={pw} placeholder="Tối thiểu 6 ký tự"
          media={<KeyRound className={ic} />} onChange={(e) => setPw(e.target.value)} />
      </List>
      <Block className="!-mt-2"><Button large rounded tonal disabled={busy || !pw} onClick={changePw}>Đổi mật khẩu</Button></Block>

      <List strongIos insetIos>
        <ListItem link chevronIos={false} title={<span className="text-red-500">Đăng xuất</span>}
          media={<LogOut className="h-5 w-5 text-red-500" />} onClick={signOut} />
      </List>
      <p className="text-center text-[12px] opacity-40">Chung Ví · PWA</p>

      <MainTabbar active="me" />
    </Page>
  )
}
