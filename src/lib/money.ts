import type { Debt } from '@/data/types'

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

/** Ẩn số tiền (nút con mắt ở Trang chủ) — key localStorage */
export const HIDE_KEY = 'chungvi.hideMoney'

/** Tổng nợ còn lại theo từng cặp from→to, sắp giảm dần (bỏ khoản đã trả hết) */
export function sumPairs(debts: Debt[]): { from: string; to: string; total: number }[] {
  const map = new Map<string, { from: string; to: string; total: number }>()
  for (const d of debts) {
    const r = remain(d)
    if (r <= 0) continue
    const k = d.from_member_id + '>' + d.to_member_id
    const cur = map.get(k) || { from: d.from_member_id, to: d.to_member_id, total: 0 }
    cur.total += r
    map.set(k, cur)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}
