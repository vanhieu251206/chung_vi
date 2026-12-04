import { useMemo, useState } from 'react'
import { Block, Button } from 'konsta/react'
import { Copy, Share2 } from 'lucide-react'
import type { GroupData, useGroupView } from '@/data/group'
import { useAuth } from '@/lib/auth'
import { trackEvent } from '@/lib/analytics'
import { Sheet, useToast } from '@/components/ui/base'
import { bankName } from '@/lib/bank'
import { fmt, netOf, offsetOf, pairLedgers } from '@/lib/money'
import { fmtDate, todayISO } from '@/lib/date'
import { inviteLink } from '@/lib/link'

type View = NonNullable<ReturnType<typeof useGroupView>>

/** Số dư ròng giữa từng cặp (A nợ B 100, B nợ A 30 → A → B 70) — khớp cách trả nợ theo cặp trong app */
export function netPairs(v: View) {
  const m = new Map<string, { from: string; to: string; total: number }>()
  for (const p of v.pairs) {
    const k = [p.from, p.to].sort().join('|')
    const cur = m.get(k)
    if (!cur) m.set(k, { ...p })
    else if (cur.from === p.from) cur.total += p.total
    else {
      const d = cur.total - p.total
      m.set(k, d >= 0 ? { ...cur, total: d } : { from: p.from, to: p.to, total: -d })
    }
  }
  return [...m.values()].filter((p) => p.total > 0).sort((a, b) => b.total - a.total)
}

/** Nội dung chốt sổ dạng tin nhắn để dán vào nhóm Zalo */
export function settleText(data: GroupData, v: View, withBank: boolean, link: string) {
  const name = (id: string) => v.byId[id]?.display_name || '?'
  const pairs = netPairs(v)
  const bal = new Map<string, number>()
  for (const p of pairs) {
    bal.set(p.from, (bal.get(p.from) || 0) - p.total)
    bal.set(p.to, (bal.get(p.to) || 0) + p.total)
  }
  const signed = (n: number) => (n > 0 ? '+' : '−') + fmt(Math.abs(n))
  const L: string[] = [
    `📒 CHỐT SỔ "${data.group.name}" · ${fmtDate(todayISO())}`,
    `Tổng chi: ${fmt(v.totalSpent)} · ${data.expenses.length} khoản`,
    '',
  ]
  if (!pairs.length) {
    L.push('Mọi người đã cân, không ai nợ ai 🎉')
  } else {
    L.push('Số dư từng người:')
    for (const [id, n] of [...bal.entries()].sort((a, b) => b[1] - a[1])) L.push(`• ${name(id)}: ${signed(n)}`)
    L.push('', 'Cần chuyển khoản:')
    pairs.forEach((p, i) => L.push(`${i + 1}. ${name(p.from)} → ${name(p.to)}: ${fmt(p.total)}`))
    if (withBank) {
      const banks = [...new Set(pairs.map((p) => p.to))].flatMap((id) => {
        const pr = v.byId[id]?.user_id ? data.profiles[v.byId[id].user_id!] : null
        return pr?.bank_bin && pr.bank_account_number
          ? [`• ${name(id)}: ${bankName(pr.bank_bin)} ${pr.bank_account_number}${pr.bank_account_name ? ` (${pr.bank_account_name})` : ''}`]
          : []
      })
      if (banks.length) L.push('', 'Tài khoản nhận:', ...banks)
    }
  }
  // Ghi rõ phần nợ hai chiều đã tự cấn nhau
  const offsets = pairLedgers(data.debts, data.payments).filter((l) => offsetOf(l) > 0)
  if (offsets.length) {
    L.push('', 'Bù trừ hai chiều (đã cấn tự động):')
    for (const l of offsets) {
      const n = netOf(l)
      const paid = l.aPaid + l.bPaid
      L.push(`• ${name(l.a)} nợ ${name(l.b)} ${fmt(l.aOwes)}, ${name(l.b)} nợ ${name(l.a)} ${fmt(l.bOwes)} → cấn ${fmt(offsetOf(l))}`
        + (paid ? `, đã trả ${fmt(paid)}` : '')
        + (n > 0 ? `, còn ${name(l.a)} → ${name(l.b)} ${fmt(n)}` : n < 0 ? `, còn ${name(l.b)} → ${name(l.a)} ${fmt(-n)}` : ', đã cân'))
    }
  }
  L.push('', `Xem chi tiết, quét VietQR và báo đã trả trên Chung Ví: ${link}`)
  return L.join('\n')
}

/** Sheet "Chốt sổ": xem trước tin nhắn tổng kết, copy hoặc chia sẻ (Zalo, Messenger…) */
export function SettleSheet({ data, v, opened, onClose }: { data: GroupData; v: View; opened: boolean; onClose: () => void }) {
  const toast = useToast()
  const { session } = useAuth()
  const [withBank, setWithBank] = useState(true)
  const text = useMemo(
    () => settleText(data, v, withBank, inviteLink(data.group.invite_code, session?.user.id)),
    [data, v, withBank, session],
  )

  const copy = async () => {
    await navigator.clipboard.writeText(text)
    trackEvent('settle_share', data.group.id)
    toast('Đã copy — dán vào nhóm Zalo')
  }
  const share = async () => {
    if (!navigator.share) return copy()
    try {
      await navigator.share({ text })
      trackEvent('settle_share', data.group.id)
    } catch { /* huỷ */ }
  }

  return (
    <Sheet opened={opened} onClose={onClose} title="Chốt sổ">
      <div className="px-4 pt-1">
        <pre aria-label="Nội dung chốt sổ"
          className="max-h-[45vh] overflow-auto rounded-2xl bg-black/[.04] p-4 font-sans text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-white/[.06]">
          {text}
        </pre>
        <label className="mt-3 flex items-center gap-2.5 text-[14px]">
          <input type="checkbox" checked={withBank} onChange={(e) => setWithBank(e.target.checked)} className="h-4 w-4 accent-primary" />
          Kèm số tài khoản nhận tiền
        </label>
      </div>
      <Block className="grid grid-cols-2 gap-3">
        <Button large rounded tonal onClick={copy}><Copy className="mr-1.5 h-4 w-4" />Copy</Button>
        <Button large rounded onClick={share}><Share2 className="mr-1.5 h-4 w-4" />Gửi nhóm Zalo</Button>
      </Block>
    </Sheet>
  )
}
