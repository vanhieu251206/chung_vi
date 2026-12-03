import type { Debt } from './types'

export const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n)) + 'đ'

/** "120.000" / "120000" / "120k" → 120000 */
export function parseMoney(s: string): number {
  const t = s.trim().toLowerCase().replace(/\s/g, '')
  if (!t) return 0
  const k = t.endsWith('k')
  const body = t.replace(/k$/, '')
  // "1,5k" / "2.25k" → số thập phân; còn lại "." "," là dấu phân cách nghìn ("1.500.000")
  const n = k && /^\d+[.,]\d{1,2}$/.test(body) ? Number(body.replace(',', '.')) : Number(body.replace(/[.,]/g, ''))
  if (!Number.isFinite(n)) return 0
  return Math.round(k ? n * 1000 : n)
}
export const moneyInput = (n: number) => (n ? new Intl.NumberFormat('vi-VN').format(n) : '')

/** Chia đều, phần dư (đồng lẻ) dồn cho những người đầu */
export function splitEqual(amount: number, ids: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  if (!ids.length) return out
  const base = Math.floor(amount / ids.length)
  let rem = amount - base * ids.length
  for (const id of ids) {
    out[id] = base + (rem > 0 ? 1 : 0)
    if (rem > 0) rem--
  }
  return out
}

export const remain = (d: Debt) => Math.max(0, d.amount - d.paid_amount)

export function fmtDate(s: string) {
  const d = new Date(s.length === 10 ? s + 'T00:00:00' : s)
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
export function timeAgo(s: string) {
  const diff = (Date.now() - new Date(s).getTime()) / 1000
  if (diff < 60) return 'vừa xong'
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} ngày trước`
  return fmtDate(s)
}
export const todayISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** Link mời: <app>/#/join/CODE */
export const inviteLink = (code: string, ref?: string) => `${location.origin}${location.pathname}#/join/${code}${ref ? '?ref=' + ref : ''}`

/** Ngân hàng hỗ trợ VietQR (mã BIN Napas) */
export const BANKS: { bin: string; name: string }[] = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970437', name: 'HDBank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970443', name: 'SHB' },
  { bin: '970426', name: 'MSB' },
  { bin: '970448', name: 'OCB' },
  { bin: '970440', name: 'SeABank' },
  { bin: '970449', name: 'LPBank' },
  { bin: '970431', name: 'Eximbank' },
  { bin: '970428', name: 'Nam A Bank' },
]
export const bankName = (bin?: string | null) => BANKS.find((b) => b.bin === bin)?.name || ''

export function vietQrUrl(bin: string, acc: string, holder: string | null, amount: number, info: string) {
  const q = new URLSearchParams()
  if (amount > 0) q.set('amount', String(amount))
  if (info) q.set('addInfo', info)
  if (holder) q.set('accountName', holder)
  return `https://img.vietqr.io/image/${bin}-${encodeURIComponent(acc)}-compact2.png?${q}`
}

/** Ẩn số tiền (nút con mắt ở Trang chủ) */
export const HIDE_KEY = 'chungvi.hideMoney'
