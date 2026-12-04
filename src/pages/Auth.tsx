import { useEffect, useState, type FormEvent } from 'react'
import { Block, Button, List, Page } from 'konsta/react'
import { KeyRound, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { errMsg, inAppBrowser, signInWithGoogle, supabase, takeOAuthError } from '@/lib/supabase'
import { ListInput, useAction, useDialog, useToast } from '@/components/ui/base'
import { MINT_BG } from '@/components/ui/rows'

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)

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
  const dialog = useDialog()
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

  // Lỗi từ lần đăng nhập Google trước (huỷ, cấu hình sai…)
  useEffect(() => {
    const e = takeOAuthError()
    if (e) toast(errMsg({ message: e }))
  }, [toast])

  const google = async () => {
    const iab = inAppBrowser()
    if (iab === 'android') {
      // Mở lại trang hiện tại bằng Chrome (Google chặn đăng nhập trong WebView)
      const ok = await dialog.confirm({ title: 'Mở bằng Chrome', text: 'Google không cho đăng nhập trong trình duyệt của ứng dụng này. Mở Chung Ví bằng Chrome để tiếp tục?', ok: 'Mở Chrome' })
      if (ok) location.href = `intent://${location.host}${location.pathname}${location.hash}#Intent;scheme=https;package=com.android.chrome;end`
      return
    }
    if (iab === 'ios') {
      const ok = await dialog.confirm({ title: 'Mở bằng Safari', text: 'Google không cho đăng nhập trong trình duyệt của ứng dụng này. Bấm ⋯ / biểu tượng chia sẻ → "Mở trong Safari", hoặc sao chép link rồi dán vào Safari.', ok: 'Sao chép link' })
      if (ok) { await navigator.clipboard?.writeText(location.href).catch(() => {}); toast('Đã sao chép link') }
      return
    }
    run(signInWithGoogle)
  }

  const needOtp = mode === 'verify' || mode === 'reset'
  const needPass = mode === 'login' || mode === 'register' || mode === 'reset'

  return (
    <Page className="!bg-white dark:!bg-neutral-950">
      {/* Vùng mint với logo, form nằm trên tấm trắng bo góc */}
      <div className={`flex flex-col items-center ${MINT_BG} px-6 pt-[calc(env(safe-area-inset-top)+48px)] pb-14`}>
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt=""
          className="h-20 w-20 rounded-[22px] shadow-xl shadow-primary/30" />
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Chung Ví</h1>
        <p className="mt-1 text-[15px] opacity-55">Chia tiền nhóm, minh bạch và nhẹ nhàng</p>
      </div>

      <form onSubmit={submit} key={mode}
        className="fade-up relative mx-auto -mt-7 max-w-md rounded-t-[28px] bg-white pt-3 pb-4 md:mb-10 md:rounded-3xl md:shadow-xl md:shadow-black/5 md:ring-1 md:ring-black/5 dark:bg-neutral-950 md:dark:bg-neutral-900 md:dark:ring-white/10">
        <div className="px-4 pt-4 pb-1 text-[22px] font-semibold ios:px-8">{TITLES[mode]}</div>
        <List strongIos insetIos>
          {mode === 'register' && (
            <ListInput outline label="Tên hiển thị" type="text" placeholder="VD: Minh Anh" value={name} autoComplete="name"
              media={<UserRound className={ic} />} onChange={(e) => setName(e.target.value)} />
          )}
          <ListInput outline label="Email" type="email" placeholder="ban@gmail.com" value={email} required
            autoComplete="email" inputMode="email" disabled={needOtp}
            media={<Mail className={ic} />} onChange={(e) => setEmail(e.target.value)} />
          {needOtp && (
            <ListInput outline label="Mã OTP trong email" type="text" inputMode="numeric" autoComplete="one-time-code"
              maxLength={10} required value={otp} placeholder="••••••"
              inputClassName="!text-2xl !font-semibold tracking-[0.3em]"
              media={<ShieldCheck className={ic} />} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          )}
          {needPass && (
            <ListInput outline label={mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'} type="password" required minLength={6}
              value={password} placeholder="Tối thiểu 6 ký tự"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              media={<KeyRound className={ic} />} onChange={(e) => setPassword(e.target.value)} />
          )}
        </List>

        <Block className="space-y-3">
          <Button large rounded type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : TITLES[mode]}</Button>
          {mode === 'login' && <>
            <div className="flex items-center gap-3 py-1 text-[13px] opacity-45">
              <div className="h-px flex-1 bg-current opacity-30" />hoặc<div className="h-px flex-1 bg-current opacity-30" />
            </div>
            <Button large rounded outline type="button" disabled={busy} onClick={google} className="gap-2">
              <GoogleLogo /> Tiếp tục với Google
            </Button>
            <Button large rounded tonal type="button" onClick={() => setMode('register')}>Tạo tài khoản mới</Button>
            <Button clear type="button" onClick={() => setMode('forgot')}>Quên mật khẩu?</Button>
          </>}
          {needOtp && <Button clear type="button" disabled={busy} onClick={resend}>Gửi lại mã</Button>}
          {mode !== 'login' && <Button clear type="button" onClick={() => setMode('login')}>Quay lại đăng nhập</Button>}
        </Block>
      </form>
      <p className="mx-auto max-w-md px-8 pt-2 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center text-[12px] opacity-50">
        Khi tiếp tục, bạn đồng ý với <a href="#/privacy" className="font-medium text-primary underline">Chính sách quyền riêng tư</a> của Chung Ví.
      </p>
    </Page>
  )
}
