import { useEffect, useState, useSyncExternalStore } from 'react'

export const isAppleDevice = () =>
  /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

localStorage.removeItem('chungvi.theme') // bỏ lựa chọn tay cũ

/** Tự theo thiết bị: iPhone / iPad / Mac → iOS, còn lại (Android, Windows…) → Material */
export function useKonstaTheme(): 'ios' | 'material' {
  const [theme] = useState<'ios' | 'material'>(() => (isAppleDevice() ? 'ios' : 'material'))
  return theme
}

/* ---- Chế độ sáng / tối: người dùng chọn, mặc định theo máy ---- */
export type Scheme = 'system' | 'light' | 'dark'
const SCHEME_KEY = 'chungvi.colorScheme'
const subs = new Set<() => void>()
export const getScheme = (): Scheme => (localStorage.getItem(SCHEME_KEY) as Scheme) || 'system'
export function setScheme(s: Scheme) {
  if (s === 'system') localStorage.removeItem(SCHEME_KEY); else localStorage.setItem(SCHEME_KEY, s)
  subs.forEach((f) => f())
}
export function useScheme() {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, getScheme)
}

/** Bật class .dark theo lựa chọn (hoặc theo máy nếu chọn "Tự động") */
export function useSystemDark() {
  const scheme = useScheme()
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = scheme === 'dark' || (scheme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [scheme])
}
