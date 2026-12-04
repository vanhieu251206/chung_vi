import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import NumberFlow from '@number-flow/react'
import { BlockTitle, Dialog, DialogButton, ListInput as KListInput, NavbarBackLink, Preloader, Sheet as KSheet } from 'konsta/react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { errMsg } from '@/lib/supabase'

/* ---------------- Responsive ---------------- */
/** Breakpoint giống Tailwind: md 768 (tablet), lg 1024, xl 1280 */
export function useMinWidth(px: number) {
  const q = `(min-width: ${px}px)`
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia(q).matches,
  )
}

/** Giới hạn bề rộng nội dung trên màn hình lớn (dòng chữ / form không bị kéo giãn) */
export const Wrap = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={'mx-auto w-full max-w-3xl ' + className}>{children}</div>
)

/** Tiêu đề trang trên máy tính (thay large navbar của điện thoại, thẳng hàng với nội dung) */
export const PageTitle = ({ title, right }: { title: ReactNode; right?: ReactNode }) => (
  <div className="hidden items-end justify-between gap-4 px-4 pt-8 pb-6 md:flex">
    <h1 className="text-[28px] leading-tight font-bold tracking-tight">{title}</h1>
    {right}
  </div>
)

/** Tiêu đề trang trên điện thoại: 1 hàng sát trên, không chừa khoảng trống như large navbar */
export const MobileTitle = ({ title, right }: { title: ReactNode; right?: ReactNode }) => (
  <header className="flex items-center justify-between gap-3 px-5 pb-3 md:hidden" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
    <h1 className="text-[26px] leading-tight font-bold tracking-tight">{title}</h1>{right}
  </header>
)

/** Thẻ trắng nhóm nội dung — chỉ hiện khung trên máy tính, điện thoại giữ nguyên */
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={'md:overflow-hidden md:rounded-2xl md:bg-white md:shadow-sm md:ring-1 md:ring-black/5 md:dark:bg-neutral-900 md:dark:ring-white/10 '
    + 'md:[&>.k-block-title:first-child]:mt-5 ' + className}>
    {children}
  </section>
)

/* ---------------- Avatar ---------------- */
const COLORS = ['#0f9d76', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#6366f1']
function colorOf(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}
export function Avatar({ name, url, size = 40, virtual }: { name: string; url?: string | null; size?: number; virtual?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  return (
    <div
      className={'flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white select-none'
        + (virtual ? ' ring-2 ring-dashed ring-offset-2 ring-black/20 dark:ring-white/30 ring-offset-transparent opacity-90' : '')}
      style={{ width: size, height: size, fontSize: size * 0.38, background: url ? undefined : `linear-gradient(135deg, ${colorOf(name)}, ${colorOf(name + '!')})` }}
    >
      {url ? <img src={url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : initials}
    </div>
  )
}

/* ---------------- Tiền (số chạy mượt) ---------------- */
export function Money({ value, sign, className }: { value: number; sign?: boolean; className?: string }) {
  return (
    <NumberFlow
      className={'money tabular ' + (className || '')}
      value={sign ? value : Math.abs(value)}
      locales="vi-VN"
      format={{ maximumFractionDigits: 0, signDisplay: sign ? 'exceptZero' : 'auto' }}
      suffix="đ"
    />
  )
}

/* ---------------- Trạng thái ---------------- */
export const Loading = () => <div className="flex justify-center py-16"><Preloader /></div>

export function Empty({ icon, text, children }: { icon: ReactNode; text: string; children?: ReactNode }) {
  return (
    <div className="fade-up flex flex-col items-center px-8 py-14 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-primary">{icon}</div>
      <p className="text-[15px] opacity-60">{text}</p>
      {children}
    </div>
  )
}

export const SectionTitle = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <BlockTitle className="!flex items-center justify-between">
    <span>{children}</span>{right}
  </BlockTitle>
)

/** ListInput của Konsta hiển thị nhãn bằng <div> → input không có tên cho screen reader / getByLabel.
 *  Bọc lại: gán id cho input rồi đặt aria-label = nhãn (hoặc placeholder nếu không có nhãn). */
export function ListInput(props: ComponentProps<typeof KListInput>) {
  const id = useId()
  const name = typeof props.label === 'string' ? props.label : props.placeholder
  useLayoutEffect(() => {
    const el = document.getElementById(props.inputId ?? id)
    if (el && name) el.setAttribute('aria-label', String(name))
  }, [id, props.inputId, name, props.type])
  return <KListInput {...props} inputId={props.inputId ?? id} />
}

/** Quay lại trang trước trong app; nếu trang được mở thẳng (link, reload, PWA mở lại)
 *  thì không có lịch sử → về `fallback` thay vì thoát app / về trang lạ. */
export function useGoBack(fallback = '/') {
  const nav = useNavigate()
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) nav(-1)
    else nav(fallback, { replace: true })
  }, [nav, fallback])
}

export function Back({ to }: { to?: string }) {
  const nav = useNavigate()
  const back = useGoBack()
  return <NavbarBackLink text="Quay lại" onClick={() => (to ? nav(to) : back())} />
}

/* ---------------- Bottom sheet (điện thoại) / hộp thoại giữa (máy tính) ---------------- */
export function Sheet({ opened, onClose, title, children }: { opened: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  const wide = useMinWidth(768)
  // giữ nội dung lúc đang đóng (animation)
  const last = useRef<ReactNode>(children)
  if (opened) last.current = children

  useEffect(() => {
    if (!opened || !wide) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [opened, wide, onClose])

  if (wide) return (
    <>
      <div onClick={onClose} className={'fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 '
        + (opened ? 'opacity-100' : 'pointer-events-none opacity-0')} />
      <div role="dialog" aria-modal="true" inert={!opened} className={'fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-3xl bg-[#f2f2f7] shadow-2xl transition duration-200 dark:bg-neutral-900 '
        + (opened ? '-translate-y-1/2 scale-100 opacity-100' : 'pointer-events-none -translate-y-[46%] scale-95 opacity-0')}>
        <div className="flex items-center gap-2 px-5 pt-4 pb-1">
          <div className="flex-1 text-[17px] font-semibold">{title}</div>
          <button onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 opacity-60 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain pb-4">{last.current}</div>
      </div>
    </>
  )

  return (
    <KSheet opened={opened} onBackdropClick={onClose} className="pb-safe">
      <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
      <div inert={!opened} className="max-h-[85vh] overflow-y-auto overscroll-contain pb-4">
        {title && <div className="px-4 pt-3 pb-1 text-center text-[17px] font-semibold">{title}</div>}
        {last.current}
      </div>
    </KSheet>
  )
}

/* ---------------- Toast ---------------- */
type ToastItem = { id: number; text: string; kind: 'ok' | 'err' }
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'err') => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x.slice(-2), { id, text, kind }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === 'err' ? 4000 : 2600)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
        {items.map((t) => (
          <div key={t.id}
            className="toast-in flex max-w-md items-center gap-2 rounded-full bg-white/85 px-4 py-2.5 text-[15px] font-medium shadow-lg shadow-black/10 ring-1 ring-black/5 backdrop-blur-xl dark:bg-neutral-800/85 dark:ring-white/10">
            {t.kind === 'ok'
              ? <CircleCheck className="h-5 w-5 shrink-0 text-primary" />
              : <CircleAlert className="h-5 w-5 shrink-0 text-red-500" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

/* ---------------- Dialog xác nhận / nhập liệu ---------------- */
interface DialogOpts { title: string; text?: string; ok?: string; danger?: boolean; input?: { placeholder?: string } }
type DialogState = DialogOpts & { resolve: (v: string | null) => void }
const DialogCtx = createContext<(o: DialogOpts) => Promise<string | null>>(async () => null)

export function DialogProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<DialogState | null>(null)
  const [open, setOpen] = useState(false)
  const [val, setVal] = useState('')
  const ask = useCallback((o: DialogOpts) => new Promise<string | null>((resolve) => {
    setVal(''); setSt({ ...o, resolve }); setOpen(true)
  }), [])
  const close = (v: string | null) => { st?.resolve(v); setOpen(false) }
  return (
    <DialogCtx.Provider value={ask}>
      {children}
      <Dialog
        opened={open}
        onBackdropClick={() => close(null)}
        title={st?.title}
        content={<>
          {st?.text && <div>{st.text}</div>}
          {st?.input && (
            <input autoFocus aria-label={typeof st.title === 'string' ? st.title : st.input.placeholder} value={val} onChange={(e) => setVal(e.target.value)} placeholder={st.input.placeholder}
              className="mt-3 w-full rounded-xl bg-black/5 px-3 py-2.5 text-center text-black outline-none dark:bg-white/10 dark:text-white" />
          )}
        </>}
        buttons={<>
          <DialogButton onClick={() => close(null)}>Huỷ</DialogButton>
          <DialogButton strong className={st?.danger ? '!text-red-500' : ''} onClick={() => close(st?.input ? val : 'ok')}>
            {st?.ok || 'Đồng ý'}
          </DialogButton>
        </>}
      />
    </DialogCtx.Provider>
  )
}
/** confirm → true/false; prompt → chuỗi hoặc null */
export function useDialog() {
  const ask = useContext(DialogCtx)
  return {
    confirm: async (o: Omit<DialogOpts, 'input'>) => (await ask(o)) !== null,
    prompt: (o: DialogOpts) => ask({ ...o, input: o.input || {} }),
  }
}

/* ---------------- Action async + toast lỗi ---------------- */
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

