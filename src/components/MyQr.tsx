import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Block, Button } from 'konsta/react'
import { Copy, Landmark, Share2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { trackEvent } from '@/lib/analytics'
import { Sheet, useToast } from '@/components/ui/base'
import { bankName, vietQrUrl } from '@/lib/bank'
import { fmt, moneyInput, parseMoney } from '@/lib/money'

/** Sheet "Mã QR nhận tiền của tôi": VietQR từ tài khoản ngân hàng trong hồ sơ, có thể kèm số tiền */
export function MyQrSheet({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { profile } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const [amountStr, setAmountStr] = useState('')
  const amount = parseMoney(amountStr)
  const ready = !!(profile?.bank_bin && profile.bank_account_number)

  if (!ready) return (
    <Sheet opened={opened} onClose={onClose} title="Mã QR nhận tiền">
      <div className="flex flex-col items-center px-6 pt-2 pb-2 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary"><Landmark className="h-7 w-7" /></span>
        <p className="mt-3 text-[15px] opacity-70">Thêm tài khoản ngân hàng trong hồ sơ để tạo mã VietQR — bạn bè quét là chuyển khoản đúng số tài khoản của bạn.</p>
      </div>
      <Block><Button large rounded onClick={() => { onClose(); nav('/profile') }}>Thêm tài khoản ngân hàng</Button></Block>
    </Sheet>
  )

  const bank = bankName(profile.bank_bin)
  const acc = profile.bank_account_number!
  const holder = profile.bank_account_name
  const url = vietQrUrl(profile.bank_bin!, acc, holder, amount, '')
  const info = `${bank} · ${acc}${holder ? ` · ${holder}` : ''}`

  const copyAcc = async () => { await navigator.clipboard.writeText(acc); toast('Đã copy số tài khoản') }
  const share = async () => {
    const text = `Chuyển khoản cho ${profile.display_name}${amount ? ` ${fmt(amount)}` : ''}\n${info}\nMã VietQR: ${url}`
    trackEvent('qr_share')
    if (!navigator.share) { await navigator.clipboard.writeText(text); return toast('Đã copy thông tin chuyển khoản') }
    try {
      // Ưu tiên gửi ảnh QR (Zalo hiện ảnh luôn); máy/trình duyệt không hỗ trợ file → gửi chữ + link ảnh
      const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject()))
      const file = new File([blob], 'vietqr.png', { type: blob.type || 'image/png' })
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
    }
    try { await navigator.share({ text }) } catch { /* huỷ */ }
  }

  return (
    <Sheet opened={opened} onClose={onClose} title="Mã QR nhận tiền">
      <div className="flex flex-col items-center px-4 pt-1">
        <img alt="Mã VietQR nhận tiền" src={url} className="aspect-square w-full max-w-[260px] rounded-2xl bg-white" />
        <div className="mt-2 text-[17px] font-semibold">{holder || profile.display_name}</div>
        <button onClick={copyAcc} className="flex items-center gap-1.5 text-[14px] opacity-60 active:opacity-40">
          {bank} · <span className="tabular">{acc}</span><Copy className="h-3.5 w-3.5" />
        </button>
        <input aria-label="Số tiền muốn nhận" inputMode="numeric" placeholder="Số tiền (tuỳ chọn)" value={amountStr}
          onChange={(e) => setAmountStr(moneyInput(parseMoney(e.target.value)))}
          className="tabular mt-4 w-full max-w-[260px] rounded-2xl bg-black/5 px-4 py-3 text-center text-[17px] font-semibold outline-none dark:bg-white/10" />
      </div>
      <Block className="grid grid-cols-2 gap-3">
        <Button large rounded tonal onClick={copyAcc}><Copy className="mr-1.5 h-4 w-4" />Copy STK</Button>
        <Button large rounded onClick={share}><Share2 className="mr-1.5 h-4 w-4" />Chia sẻ</Button>
      </Block>
    </Sheet>
  )
}
