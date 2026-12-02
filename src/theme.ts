import { useEffect, useState } from 'react'

export const isAppleDevice = () =>
  /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

localStorage.removeItem('chungvi.theme') // bỏ lựa chọn tay cũ

/** Tự theo thiết bị: iPhone / iPad / Mac → iOS, còn lại (Android, Windows…) → Material */
export function useKonstaTheme(): 'ios' | 'material' {
  const [theme] = useState<'ios' | 'material'>(() => (isAppleDevice() ? 'ios' : 'material'))
  return theme
}

/** Bật class .dark theo chế độ sáng/tối của máy */
export function useSystemDark() {
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.classList.toggle('dark', mq.matches)
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', mq.matches ? '#000000' : '#f2f2f7')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])
}
