import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key)

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  // PKCE: Google trả về ?code=… ; tự xử lý trong consumeOAuthRedirect() (HashRouter không hợp với token ở #)
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
})

const OAUTH_ERR_KEY = 'oauth_error'
let oauthOnce: Promise<void> | null = null

/** Nếu URL có ?code= (Google vừa redirect về) → đổi lấy phiên rồi xoá query. Chỉ chạy 1 lần. */
export function consumeOAuthRedirect(): Promise<void> {
  return (oauthOnce ??= (async () => {
    await consumeGoogleReturn()
    const q = new URLSearchParams(location.search)
    const code = q.get('code')
    const err = q.get('error_description') || q.get('error')
    if (!code && !err) return
    history.replaceState(null, '', location.pathname + location.hash)
    if (err) return void localStorage.setItem(OAUTH_ERR_KEY, err)
    const { error } = await supabase.auth.exchangeCodeForSession(code!)
    if (error) localStorage.setItem(OAUTH_ERR_KEY, error.message)
  })())
}

/** Lấy (và xoá) lỗi đăng nhập Google lần trước để hiển thị */
export function takeOAuthError(): string | null {
  const e = localStorage.getItem(OAUTH_ERR_KEY)
  if (e) localStorage.removeItem(OAUTH_ERR_KEY)
  return e
}

/** Trình duyệt nhúng trong app (Zalo, Facebook, Instagram…) — Google chặn đăng nhập ở đây */
export function inAppBrowser(): 'android' | 'ios' | null {
  const ua = navigator.userAgent
  if (!/FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|TikTok|musical_ly|Messenger|; wv\)/i.test(ua)) return null
  return /Android/i.test(ua) ? 'android' : 'ios'
}

/*
 * Đăng nhập Google kiểu "id_token": Google redirect thẳng về app (vanhieu251206.github.io) thay vì <ref>.supabase.co
 * → màn Google hiện tên miền của mình (và tên "Chung Ví" sau khi verify branding). App nhận id_token ở #fragment
 * rồi đưa cho Supabase qua signInWithIdToken. Chưa cấu hình client ID → dùng luồng redirect cũ của Supabase.
 * Client ID Google là thông tin công khai (luôn nằm trên URL đăng nhập), không phải secret.
 */
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || ''
const NONCE_KEY = 'chungvi.gnonce'
const appUrl = () => location.origin + location.pathname // không kèm #route; link mời đã lưu ở storage

// Đọc #id_token ngay khi tải module, trước khi HashRouter coi fragment là đường dẫn
const googleReturn = (() => {
  const h = new URLSearchParams(location.hash.slice(1))
  const token = h.get('id_token'), err = h.get('error')
  if (!token && !err) return null
  history.replaceState(null, '', location.pathname + location.search)
  return { token, err, state: h.get('state') }
})()

const randomHex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')
const sha256Hex = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

async function consumeGoogleReturn() {
  if (!googleReturn) return
  const saved = localStorage.getItem(NONCE_KEY)
  localStorage.removeItem(NONCE_KEY)
  if (googleReturn.err) return void localStorage.setItem(OAUTH_ERR_KEY, googleReturn.err)
  const [state, nonce] = (saved || '').split(':')
  if (!nonce || state !== googleReturn.state) return void localStorage.setItem(OAUTH_ERR_KEY, 'code verifier')
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: googleReturn.token!, nonce })
  if (error) localStorage.setItem(OAUTH_ERR_KEY, error.message)
}

export async function signInWithGoogle() {
  if (GOOGLE_CLIENT_ID) {
    const nonce = randomHex(16), state = randomHex(8)
    localStorage.setItem(NONCE_KEY, `${state}:${nonce}`) // localStorage: sống qua lần redirect ra ngoài PWA iOS
    const q = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID, redirect_uri: appUrl(), response_type: 'id_token',
      scope: 'openid email profile', nonce: await sha256Hex(nonce), state, prompt: 'select_account',
    })
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q)
    return new Promise<never>(() => {}) // đang chuyển trang
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: appUrl(), queryParams: { prompt: 'select_account' } },
  })
  if (error) throw error
}

/** Lấy message lỗi thân thiện từ lỗi Supabase/JS */
export function errMsg(e: unknown): string {
  if (!e) return 'Có lỗi xảy ra'
  const m = (e as { message?: string }).message || String(e)
  const map: Record<string, string> = {
    'Invalid login credentials': 'Sai email hoặc mật khẩu',
    'Email not confirmed': 'Email chưa được xác thực',
    'User already registered': 'Email này đã được đăng ký',
    'Token has expired or is invalid': 'Mã OTP sai hoặc đã hết hạn',
    'Failed to fetch': 'Không có kết nối mạng',
    'Unsupported provider': 'Đăng nhập Google chưa được bật trên máy chủ',
    'code verifier': 'Phiên đăng nhập Google bị gián đoạn, thử lại',
    'access_denied': 'Bạn đã huỷ đăng nhập Google',
  }
  for (const k of Object.keys(map)) if (m.includes(k)) return map[k]
  if (m.includes('Password should be at least')) return 'Mật khẩu tối thiểu 6 ký tự'
  if (m.includes('rate limit')) return 'Gửi quá nhiều lần, thử lại sau ít phút'
  return m
}

/** Gọi RPC, ném lỗi nếu có */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}
