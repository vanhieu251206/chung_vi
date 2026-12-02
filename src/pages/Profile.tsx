import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth'
import { supabase } from '../supabase'
import { Avatar, Header, useAction } from '../components/ui'
import { BANKS } from '../utils'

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
  const fileRef = useRef<HTMLInputElement>(null)
  const { busy, run } = useAction()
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

  return (
    <div className="page">
      <Header title="Tài khoản" back="/" />
      <div className="center" style={{ flexDirection: 'column', gap: 8, margin: '8px 0 16px' }}>
        <button style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} onClick={() => fileRef.current?.click()}>
          <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={88} />
        </button>
        <button className="btn sm ghost" onClick={() => fileRef.current?.click()}>Đổi ảnh</button>
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} />
        <div className="small muted">{session?.user.email}</div>
      </div>

      <div className="card gap">
        <label className="field"><span>Tên hiển thị</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="divider" style={{ margin: '4px 0' }} />
        <div className="small muted">Tài khoản nhận tiền — để bạn bè quét mã VietQR khi trả nợ</div>
        <label className="field"><span>Ngân hàng</span>
          <select className="input" value={bin} onChange={(e) => setBin(e.target.value)}>
            <option value="">— Chọn ngân hàng —</option>
            {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
          </select></label>
        <label className="field"><span>Số tài khoản</span>
          <input className="input" inputMode="numeric" value={acc} onChange={(e) => setAcc(e.target.value)} /></label>
        <label className="field"><span>Tên chủ tài khoản</span>
          <input className="input" style={{ textTransform: 'uppercase' }} value={holder} onChange={(e) => setHolder(e.target.value)}
            placeholder="NGUYEN VAN A" /></label>
        <button className="btn" disabled={busy} onClick={save}>Lưu</button>
      </div>

      <div className="section-title">Bảo mật</div>
      <div className="card gap">
        <input className="input" type="password" placeholder="Mật khẩu mới" autoComplete="new-password"
          value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="btn secondary" disabled={busy || !pw} onClick={changePw}>Đổi mật khẩu</button>
      </div>

      <button className="btn danger mt" onClick={() => supabase.auth.signOut()}>Đăng xuất</button>
      <p className="small muted center mt">Chung Ví · PWA</p>
    </div>
  )
}
