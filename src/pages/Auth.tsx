import { useState, type FormEvent } from 'react'
import { supabase } from '../supabase'
import { useAction, useToast } from '../components/ui'

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset'

const TITLES: Record<Mode, string> = {
  login: 'Đăng nhập', register: 'Tạo tài khoản', verify: 'Xác thực email',
  forgot: 'Quên mật khẩu', reset: 'Đặt lại mật khẩu',
}

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [otp, setOtp] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const em = email.trim().toLowerCase()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password })
        if (error?.message.includes('Email not confirmed')) {
          await supabase.auth.resend({ type: 'signup', email: em })
          setMode('verify')
          toast('Email chưa xác thực, đã gửi lại mã OTP')
          return
        }
        if (error) throw error
      } else if (mode === 'register') {
        if (!name.trim()) throw new Error('Nhập tên hiển thị')
        const { data, error } = await supabase.auth.signUp({
          email: em, password, options: { data: { display_name: name.trim() } },
        })
        if (error) throw error
        if (!data.session) {
          setMode('verify')
          toast('Đã gửi mã OTP tới email')
        }
      } else if (mode === 'verify') {
        const { error } = await supabase.auth.verifyOtp({ email: em, token: otp.trim(), type: 'email' })
        if (error) throw error
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(em)
        if (error) throw error
        setMode('reset')
        toast('Đã gửi mã OTP đặt lại mật khẩu')
      } else {
        const { error } = await supabase.auth.verifyOtp({ email: em, token: otp.trim(), type: 'recovery' })
        if (error) throw error
        const { error: e2 } = await supabase.auth.updateUser({ password })
        if (e2) throw e2
        toast('Đã đổi mật khẩu')
      }
    })
  }

  const resend = () => run(async () => {
    const { error } = mode === 'verify'
      ? await supabase.auth.resend({ type: 'signup', email: em })
      : await supabase.auth.resetPasswordForEmail(em)
    if (error) throw error
  }, 'Đã gửi lại mã')

  const needOtp = mode === 'verify' || mode === 'reset'
  const needPass = mode === 'login' || mode === 'register' || mode === 'reset'

  return (
    <div className="page">
      <div className="auth-logo">
        <img className="mark" src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" />
        <h1>Chung Ví</h1>
        <p className="muted">Chia tiền nhóm, minh bạch và nhẹ nhàng</p>
      </div>
      <form className="card gap" onSubmit={submit}>
        <h2 style={{ margin: 0 }}>{TITLES[mode]}</h2>
        {mode === 'register' && (
          <label className="field"><span>Tên hiển thị</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        )}
        <label className="field"><span>Email</span>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
            autoComplete="email" inputMode="email" disabled={needOtp} />
        </label>
        {needOtp && (
          <label className="field"><span>Mã OTP trong email</span>
            <input className="input code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required
              value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          </label>
        )}
        {needPass && (
          <label className="field"><span>{mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}</span>
            <input className="input" type="password" required minLength={6} value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </label>
        )}
        <button className="btn" disabled={busy}>{busy ? 'Đang xử lý…' : TITLES[mode]}</button>

        {mode === 'login' && <>
          <button type="button" className="btn ghost" onClick={() => setMode('forgot')}>Quên mật khẩu?</button>
          <div className="divider" style={{ margin: 0 }} />
          <button type="button" className="btn secondary" onClick={() => setMode('register')}>Tạo tài khoản mới</button>
        </>}
        {needOtp && <button type="button" className="btn ghost" disabled={busy} onClick={resend}>Gửi lại mã</button>}
        {mode !== 'login' &&
          <button type="button" className="btn ghost" onClick={() => setMode('login')}>← Quay lại đăng nhập</button>}
      </form>
    </div>
  )
}
