import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key)

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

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
