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
