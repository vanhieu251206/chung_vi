import { useEffect, useState } from 'react'

export type ThemePref = 'auto' | 'ios' | 'material'
const KEY = 'chungvi.theme'

export const isAppleDevice = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const getThemePref = (): ThemePref => (localStorage.getItem(KEY) as ThemePref) || 'auto'

export function setThemePref(p: ThemePref) {
  localStorage.setItem(KEY, p)
  window.dispatchEvent(new Event('chungvi-theme'))
}

const resolve = (p: ThemePref): 'ios' | 'material' => (p === 'auto' ? (isAppleDevice() ? 'ios' : 'material') : p)

/** iPhone → iOS, còn lại → Material (có thể chỉnh trong Tài khoản) */
export function useKonstaTheme() {
  const [theme, setTheme] = useState(() => resolve(getThemePref()))
  useEffect(() => {
    const on = () => setTheme(resolve(getThemePref()))
    window.addEventListener('chungvi-theme', on)
    return () => window.removeEventListener('chungvi-theme', on)
  }, [])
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
