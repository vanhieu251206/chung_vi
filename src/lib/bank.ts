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
  // Gọi thẳng .svg: link .png chuyển hướng 301 không kèm CORS → fetch() bị chặn
  return `https://img.vietqr.io/image/${bin}-${encodeURIComponent(acc)}-compact2.svg?${q}`
}

/** Nạp ảnh QR (SVG) thành <img> dùng được với canvas */
export async function loadQrImage(url: string): Promise<HTMLImageElement> {
  const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('QR'))))
  const src = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(src), 0)
  }
}

/** Ảnh QR dạng PNG để chia sẻ (Zalo không hiện file SVG) */
export async function qrPngBlob(url: string, width = 720): Promise<Blob> {
  const img = await loadQrImage(url)
  const cv = document.createElement('canvas')
  cv.width = width
  cv.height = Math.round((width * (img.naturalHeight || 1)) / (img.naturalWidth || 1))
  const c = cv.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, cv.width, cv.height)
  c.drawImage(img, 0, 0, cv.width, cv.height)
  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('QR'))), 'image/png'))
}
