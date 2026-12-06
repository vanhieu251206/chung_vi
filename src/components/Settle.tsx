import { useEffect, useMemo, useState } from 'react'
import { Block, Button, Preloader, Segmented, SegmentedButton } from 'konsta/react'
import { Copy, Download, Share2 } from 'lucide-react'
import type { GroupData, useGroupView } from '@/data/group'
import { useAuth } from '@/lib/auth'
import { trackEvent } from '@/lib/analytics'
import { Sheet, useToast } from '@/components/ui/base'
import { bankName, vietQrUrl } from '@/lib/bank'
import { fmt, netOf, offsetOf, pairLedgers } from '@/lib/money'
import { fmtDate, todayISO } from '@/lib/date'
import { inviteLink } from '@/lib/link'
import { pairStatement } from '@/lib/statement'
import { settleImage, type SettleReport } from './settleImage'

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

/** Dữ liệu chốt sổ dùng chung cho bản chữ và bản ảnh */
export function settleReport(data: GroupData, v: View, withBank: boolean, link: string): SettleReport {
  const name = (id: string) => v.byId[id]?.display_name || '?'
  const pairs = netPairs(v)
  const bal = new Map<string, number>()
  for (const p of pairs) {
    bal.set(p.from, (bal.get(p.from) || 0) - p.total)
    bal.set(p.to, (bal.get(p.to) || 0) + p.total)
  }
  // Ghi rõ phần nợ hai chiều đã tự cấn nhau
  const offsets = pairLedgers(data.debts, data.payments).filter((l) => offsetOf(l) > 0).map((l) => {
    const name = (id: string) => (v.byId[id]?.display_name || '?').replace(/ /g, ' ')
    const n = netOf(l)
    const paid = l.aPaid + l.bPaid
    return `${name(l.a)} nợ ${name(l.b)} ${fmt(l.aOwes)}, ${name(l.b)} nợ ${name(l.a)} ${fmt(l.bOwes)} → cấn ${fmt(offsetOf(l))}`
      + (paid ? `, đã trả ${fmt(paid)}` : '')
      + (n > 0 ? `, còn ${name(l.a)} → ${name(l.b)} ${fmt(n)}` : n < 0 ? `, còn ${name(l.b)} → ${name(l.a)} ${fmt(-n)}` : ', đã cân')
  })
  // Người nhận chỉ có 1 người chuyển → QR điền sẵn số tiền; nhiều người chuyển → để trống
  const banks = !withBank ? [] : [...new Set(pairs.map((p) => p.to))].flatMap((id) => {
    const inc = pairs.filter((p) => p.to === id)
    return bankOf(data, v, id, inc.length === 1 ? inc[0].total : 0) ?? []
  })
  return {
    group: data.group.name, date: fmtDate(todayISO()), total: v.totalSpent, count: data.expenses.length,
    transfers: pairs.map((p) => ({ from: name(p.from), to: name(p.to), amount: p.total })),
    balances: [...bal.entries()].sort((a, b) => b[1] - a[1]).map(([id, amount]) => ({ name: name(id), amount })),
    offsets, banks, link,
  }
}

/** Thông tin ngân hàng của 1 thành viên (nếu đã cài) */
/** amount > 0 → QR điền sẵn số tiền + nội dung chuyển khoản */
function bankOf(data: GroupData, v: View, id: string, amount = 0) {
  const m = v.byId[id]
  const pr = m?.user_id ? data.profiles[m.user_id] : null
  return pr?.bank_bin && pr.bank_account_number
    ? {
      name: m.display_name,
      line: `${bankName(pr.bank_bin)} ${pr.bank_account_number}${pr.bank_account_name ? ` (${pr.bank_account_name})` : ''}`,
      qr: vietQrUrl(pr.bank_bin, pr.bank_account_number, pr.bank_account_name, amount, amount ? `ChungVi ${data.group.name}`.slice(0, 50) : ''),
    }
    : null
}

/** Chốt sổ giữa tôi (`me`) và một người (`other`) trong nhóm: sao kê từng khoản + kết quả ai chuyển cho ai */
export function pairReport(data: GroupData, v: View, me: string, other: string, withBank: boolean, link: string): SettleReport {
  const name = (id: string) => v.byId[id]?.display_name || '?'
  const s = pairStatement(me, other, data.debts, data.payments, data.expenses)
  const [from, to] = s.net > 0 ? [other, me] : [me, other]
  const amount = Math.abs(s.net)
  const bank = withBank && amount ? bankOf(data, v, to, amount) : null
  const debtCount = s.lines.filter((l) => l.kind === 'debt').length
  return {
    group: data.group.name, date: fmtDate(todayISO()), total: 0, count: debtCount,
    subtitle: `${name(me)} ↔ ${name(other)}`,
    headline: s.lines.length ? `${debtCount} khoản chung · ${s.lines.length - debtCount} lần đã trả` : 'Chưa có khoản nào giữa hai người',
    even: 'Hai bạn đã cân 🎉',
    transfers: amount ? [{ from: name(from), to: name(to), amount }] : [],
    balances: [],
    // Dấu theo chiều kết quả: khoản làm tăng số "from phải trả to" là +
    details: s.lines.map((l) => ({
      date: fmtDate(l.date).slice(0, 5), title: l.title,
      text: l.kind === 'debt' ? `${name(l.from)} nợ ${name(l.to)}` : `${name(l.from)} đã trả ${name(l.to)}`,
      amount: l.amount,
      sign: (s.net >= 0 ? l.delta : -l.delta) > 0 ? 1 : -1,
    })),
    offsets: [], banks: bank ? [bank] : [], link,
  }
}

/** Nội dung chốt sổ dạng tin nhắn để dán vào nhóm Zalo */
export function settleText(r: SettleReport) {
  const signed = (n: number) => (n > 0 ? '+' : '−') + fmt(Math.abs(n))
  if (r.details) {
    const L = [`📒 CHỐT SỔ "${r.group}" · ${r.subtitle} · ${r.date}`, '']
    if (r.details.length) {
      L.push('Chi tiết:')
      for (const d of r.details) L.push(`• ${d.date} ${d.title}: ${d.text} ${fmt(d.amount)}`)
      L.push('')
    } else L.push(r.headline || '', '')
    const t = r.transfers[0]
    L.push(t ? `👉 Còn lại: ${t.from} chuyển cho ${t.to} ${fmt(t.amount)}` : r.even || '')
    if (r.banks.length) L.push('', ...r.banks.map((b) => `Tài khoản nhận: ${b.name} · ${b.line}`))
    L.push('', `Xem chi tiết, quét VietQR và báo đã trả trên Chung Ví: ${r.link}`)
    return L.join('\n')
  }
  const L: string[] = [`📒 CHỐT SỔ "${r.group}" · ${r.date}`, `Tổng chi: ${fmt(r.total)} · ${r.count} khoản`, '']
  if (!r.transfers.length) {
    L.push('Mọi người đã cân, không ai nợ ai 🎉')
  } else {
    L.push('Số dư từng người:')
    for (const b of r.balances) L.push(`• ${b.name}: ${signed(b.amount)}`)
    L.push('', 'Cần chuyển khoản:')
    r.transfers.forEach((t, i) => L.push(`${i + 1}. ${t.from} → ${t.to}: ${fmt(t.amount)}`))
    if (r.banks.length) L.push('', 'Tài khoản nhận:', ...r.banks.map((b) => `• ${b.name}: ${b.line}`))
  }
  if (r.offsets.length) L.push('', 'Bù trừ hai chiều (đã cấn tự động):', ...r.offsets.map((s) => '• ' + s))
  L.push('', `Xem chi tiết, quét VietQR và báo đã trả trên Chung Ví: ${r.link}`)
  return L.join('\n')
}

/** Sheet "Chốt sổ": xem trước ảnh báo cáo hoặc bản chữ, tải / copy / chia sẻ (Zalo, Messenger…) */
export function SettleSheet({ data, v, opened, onClose }: { data: GroupData; v: View; opened: boolean; onClose: () => void }) {
  const toast = useToast()
  const { session } = useAuth()
  const [withBank, setWithBank] = useState(true)
  const [mode, setMode] = useState<'image' | 'text'>('image')
  // '' = cả nhóm; id thành viên = chốt sổ giữa tôi và người đó
  const [withId, setWithId] = useState('')
  const me = v.me?.id
  // Người có công nợ/đã trả với tôi lên trước, rồi các thành viên đang hoạt động còn lại
  const others = useMemo(() => {
    if (!me) return []
    const touched = new Set<string>()
    for (const d of data.debts) if (d.from_member_id === me || d.to_member_id === me) touched.add(d.from_member_id === me ? d.to_member_id : d.from_member_id)
    for (const p of data.payments) if (p.status === 'confirmed' && (p.from_member_id === me || p.to_member_id === me)) touched.add(p.from_member_id === me ? p.to_member_id : p.from_member_id)
    return data.members
      .filter((m) => m.id !== me && (m.active || touched.has(m.id)))
      .sort((a, b) => Number(touched.has(b.id)) - Number(touched.has(a.id)) || a.display_name.localeCompare(b.display_name, 'vi'))
  }, [data, me])
  const other = others.find((m) => m.id === withId)
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null)
  const report = useMemo(() => {
    const link = inviteLink(data.group.invite_code, session?.user.id)
    return me && other ? pairReport(data, v, me, other.id, withBank, link) : settleReport(data, v, withBank, link)
  }, [data, v, withBank, session, me, other])
  const text = useMemo(() => settleText(report), [report])

  // Vẽ lại ảnh khi mở sheet ở chế độ ảnh hoặc dữ liệu đổi
  useEffect(() => {
    if (!opened || mode !== 'image') return
    let alive = true
    let url = ''
    setImg(null)
    settleImage(report).then((blob) => {
      url = URL.createObjectURL(blob)
      if (alive) setImg({ blob, url }); else URL.revokeObjectURL(url)
    }).catch(() => { if (alive) toast('Không tạo được ảnh') })
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [opened, mode, report, toast])

  const slug = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()
  const fileName = `chot-so-${slug(data.group.name)}${other ? '-' + slug(other.display_name) : ''}.png`
  const download = () => {
    if (!img) return
    const a = document.createElement('a')
    a.href = img.url
    a.download = fileName
    a.click()
    trackEvent('settle_share', data.group.id)
  }
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    trackEvent('settle_share', data.group.id)
    toast('Đã copy — dán vào nhóm Zalo')
  }
  const share = async () => {
    if (mode === 'image') {
      if (!img) return
      const file = new File([img.blob], fileName, { type: 'image/png' })
      if (!navigator.canShare?.({ files: [file] })) return download()
      try {
        await navigator.share({ files: [file] })
        trackEvent('settle_share', data.group.id)
      } catch { /* huỷ */ }
      return
    }
    if (!navigator.share) return copy()
    try {
      await navigator.share({ text })
      trackEvent('settle_share', data.group.id)
    } catch { /* huỷ */ }
  }

  return (
    <Sheet opened={opened} onClose={onClose} title="Chốt sổ">
      <Block className="!my-2">
        <Segmented strong>
          <SegmentedButton active={mode === 'image'} onClick={() => setMode('image')}>Ảnh</SegmentedButton>
          <SegmentedButton active={mode === 'text'} onClick={() => setMode('text')}>Chữ</SegmentedButton>
        </Segmented>
      </Block>
      <div className="px-4 pt-1">
        {others.length > 0 && (
          <label className="mb-3 flex items-center gap-2.5 text-[14px]">
            <span className="shrink-0 opacity-70">Chốt sổ với</span>
            <select aria-label="Chốt sổ với" value={withId} onChange={(e) => setWithId(e.target.value)}
              className="min-w-0 flex-1 rounded-xl bg-black/[.04] px-3 py-2 text-[15px] font-medium dark:bg-white/[.06]">
              <option value="">Cả nhóm</option>
              {others.map((m) => <option key={m.id} value={m.id}>Riêng tôi ↔ {m.display_name}</option>)}
            </select>
          </label>
        )}
        {mode === 'image'
          ? <div className="flex max-h-[50vh] justify-center overflow-auto rounded-2xl bg-black/[.04] p-3 dark:bg-white/[.06]">
            {img ? <img src={img.url} alt="Ảnh báo cáo chốt sổ" className="h-auto w-full max-w-[360px] self-start rounded-xl shadow-sm" />
              : <div className="py-16"><Preloader /></div>}
          </div>
          : <pre aria-label="Nội dung chốt sổ"
            className="max-h-[45vh] overflow-auto rounded-2xl bg-black/[.04] p-4 font-sans text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-white/[.06]">
            {text}
          </pre>}
        <label className="mt-3 flex items-center gap-2.5 text-[14px]">
          <input type="checkbox" checked={withBank} onChange={(e) => setWithBank(e.target.checked)} className="h-4 w-4 accent-primary" />
          {mode === 'image' ? 'Kèm mã QR + số tài khoản nhận tiền' : 'Kèm số tài khoản nhận tiền'}
        </label>
      </div>
      <Block className="grid grid-cols-2 gap-3">
        {mode === 'image'
          ? <Button large rounded tonal disabled={!img} onClick={download}><Download className="mr-1.5 h-4 w-4" />Tải ảnh</Button>
          : <Button large rounded tonal onClick={copy}><Copy className="mr-1.5 h-4 w-4" />Copy</Button>}
        <Button large rounded disabled={mode === 'image' && !img} onClick={share}><Share2 className="mr-1.5 h-4 w-4" />{other ? `Gửi ${other.display_name}` : 'Gửi nhóm Zalo'}</Button>
      </Block>
    </Sheet>
  )
}
