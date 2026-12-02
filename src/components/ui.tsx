import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { errMsg } from '../supabase'

const COLORS = ['#0f9d76', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#6366f1']
function colorOf(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}
export function Avatar({ name, url, size = 40, virtual }: { name: string; url?: string | null; size?: number; virtual?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  return (
    <div className={'avatar' + (virtual ? ' virtual' : '')}
      style={{ width: size, height: size, fontSize: size * 0.38, background: url ? undefined : colorOf(name) }}>
      {url ? <img src={url} alt="" /> : initials}
    </div>
  )
}

export function Header({ title, back, right }: { title: ReactNode; back?: boolean | string; right?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="topbar">
      {back ? (
        <button className="icon-btn" aria-label="Quay lại"
          onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}>‹</button>
      ) : <span className="icon-spacer" />}
      <h1>{title}</h1>
      {right ?? <span className="icon-spacer" />}
    </header>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        {title && <h2 className="sheet-title">{title}</h2>}
        {children}
      </div>
    </div>
  )
}

export const Spinner = () => <div className="center pad"><div className="spinner" /></div>

export function Empty({ icon = '🫙', text, children }: { icon?: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <p>{text}</p>
      {children}
    </div>
  )
}

/* ---------- Toast ---------- */
type Toast = { id: number; text: string; kind: 'ok' | 'err' }
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'err') => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, text, kind }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        {items.map((t) => <div key={t.id} className={'toast ' + t.kind}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

/** Chạy action async với trạng thái busy + toast lỗi */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = useCallback(async (fn: () => Promise<unknown>, okText?: string) => {
    setBusy(true)
    try {
      await fn()
      if (okText) toast(okText)
      return true
    } catch (e) {
      toast(errMsg(e), 'err')
      return false
    } finally {
      setBusy(false)
    }
  }, [toast])
  return { busy, run }
}
