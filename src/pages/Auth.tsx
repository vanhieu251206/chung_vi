import { useState, type FormEvent } from 'react'
import { Block, Button, List, ListInput, Page } from 'konsta/react'
import { KeyRound, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { supabase } from '../supabase'
import { useAction, useToast } from '../components/ui'

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset'

const TITLES: Record<Mode, string> = {
  login: 'Đăng nhập', register: 'Tạo tài khoản', verify: 'Xác thực email',
  forgot: 'Quên mật khẩu', reset: 'Đặt lại mật khẩu',
}
const ic = 'h-5 w-5 opacity-50'

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [otp, setOtp] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const em = email.trim().toLowerCase()

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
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
    <Page>
      <div className="flex flex-col items-center px-6 pt-[calc(env(safe-area-inset-top)+56px)] pb-4">
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt=""
          className="h-20 w-20 rounded-[22px] shadow-xl shadow-primary/30" />
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Chung Ví</h1>
        <p className="mt-1 text-[15px] opacity-55">Chia tiền nhóm, minh bạch và nhẹ nhàng</p>
      </div>

      <form onSubmit={submit} key={mode} className="fade-up">
        <div className="px-4 pt-4 pb-1 text-[22px] font-semibold ios:px-8">{TITLES[mode]}</div>
        <List strongIos insetIos>
          {mode === 'register' && (
            <ListInput label="Tên hiển thị" type="text" placeholder="VD: Minh Anh" value={name} autoComplete="name"
              media={<UserRound className={ic} />} onChange={(e) => setName(e.target.value)} />
          )}
          <ListInput label="Email" type="email" placeholder="ban@gmail.com" value={email} required
            autoComplete="email" inputMode="email" disabled={needOtp}
            media={<Mail className={ic} />} onChange={(e) => setEmail(e.target.value)} />
          {needOtp && (
            <ListInput label="Mã OTP trong email" type="text" inputMode="numeric" autoComplete="one-time-code"
              maxLength={10} required value={otp} placeholder="••••••"
              inputClassName="!text-2xl !font-semibold tracking-[0.3em]"
              media={<ShieldCheck className={ic} />} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          )}
          {needPass && (
            <ListInput label={mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'} type="password" required minLength={6}
              value={password} placeholder="Tối thiểu 6 ký tự"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              media={<KeyRound className={ic} />} onChange={(e) => setPassword(e.target.value)} />
          )}
        </List>

        <Block className="space-y-3">
          <Button large rounded type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : TITLES[mode]}</Button>
          {mode === 'login' && <>
            <Button large rounded tonal type="button" onClick={() => setMode('register')}>Tạo tài khoản mới</Button>
            <Button clear type="button" onClick={() => setMode('forgot')}>Quên mật khẩu?</Button>
          </>}
          {needOtp && <Button clear type="button" disabled={busy} onClick={resend}>Gửi lại mã</Button>}
          {mode !== 'login' && <Button clear type="button" onClick={() => setMode('login')}>Quay lại đăng nhập</Button>}
        </Block>
      </form>
    </Page>
  )
}
