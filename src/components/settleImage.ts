/** Vẽ ảnh báo cáo Chốt sổ (PNG, dọc 1080px) bằng Canvas — không cần thư viện.
 *  Bố cục "nhìn là hiểu": việc cần làm (ai chuyển cho ai) lên đầu → số dư từng người → QR nhận tiền → bù trừ. */
import { fmt } from '@/lib/money'
import { loadQrImage } from '@/lib/bank'

export interface SettleReport {
  group: string
  date: string
  total: number
  count: number
  transfers: { from: string; to: string; amount: number }[]
  balances: { name: string; amount: number }[]
  offsets: string[]
  banks: { name: string; line: string; qr: string }[]
  link: string
  /** Chốt sổ giữa 2 người: "Hiếu ↔ Lan" (vẽ dưới tên nhóm) */
  subtitle?: string
  /** Thay dòng "Tổng chi … · … khoản" */
  headline?: string
  /** Câu khi không ai nợ ai */
  even?: string
  /** Sao kê từng khoản; sign: + làm tăng nợ theo chiều kết quả, − làm giảm */
  details?: { date: string; title: string; text: string; amount: number; sign: 1 | -1 }[]
}

const W = 1080
const PAD = 64
const BRAND = '#0f9d76'
const RED = '#e5484d'
const INK = '#111827'
const MUTED = '#6b7280'
const SOFT = '#f3f6f5'
const FONT = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const AVATAR = ['#0f9d76', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1']

const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT}`
const colorOf = (name: string) => AVATAR[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR.length]
const initial = (name: string) => (name.trim()[0] || '?').toUpperCase()

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
}

function avatar(c: CanvasRenderingContext2D, name: string, cx: number, cy: number, r: number) {
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.fillStyle = colorOf(name)
  c.fill()
  c.fillStyle = '#fff'
  c.font = font(Math.round(r * 0.95), 700)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(initial(name), cx, cy + 2)
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
}

/** Cắt chữ cho vừa chiều rộng (thêm …) */
function fit(c: CanvasRenderingContext2D, s: string, max: number) {
  if (c.measureText(s).width <= max) return s
  let t = s
  while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1)
  return t + '…'
}

/** Xuống dòng theo chiều rộng */
function wrap(c: CanvasRenderingContext2D, s: string, max: number) {
  const out: string[] = []
  let line = ''
  for (const w of s.split(' ')) {
    const t = line ? line + ' ' + w : w
    if (c.measureText(t).width > max && line) { out.push(line); line = w } else line = t
  }
  if (line) out.push(line)
  return out
}

function section(c: CanvasRenderingContext2D, title: string, y: number) {
  c.fillStyle = MUTED
  c.font = font(28, 700)
  c.fillText(title.toUpperCase(), PAD, y)
  return y + 28
}

/** Vẽ toàn bộ báo cáo, trả về chiều cao đã dùng */
function draw(c: CanvasRenderingContext2D, r: SettleReport, qrs: (HTMLImageElement | null)[]) {
  const inner = W - PAD * 2

  // ---- Đầu trang (nền thương hiệu) ----
  c.font = font(64, 800)
  const titleLines = wrap(c, r.group, inner).slice(0, 2)
  const subH = r.subtitle ? 56 : 0
  const headH = 236 + titleLines.length * 76 + subH
  c.fillStyle = BRAND
  c.fillRect(0, 0, W, headH)
  c.fillStyle = 'rgba(255,255,255,.85)'
  c.font = font(30, 600)
  c.fillText(`CHỐT SỔ · ${r.date}`, PAD, 92)
  c.fillStyle = '#fff'
  c.font = font(64, 800)
  titleLines.forEach((t, i) => c.fillText(t, PAD, 170 + i * 76))
  if (r.subtitle) {
    c.font = font(44, 700)
    c.fillText(fit(c, r.subtitle, inner), PAD, 170 + titleLines.length * 76 + 6)
  }
  c.font = font(34, 500)
  c.fillStyle = 'rgba(255,255,255,.92)'
  c.fillText(r.headline ?? `Tổng chi ${fmt(r.total)} · ${r.count} khoản`, PAD, 170 + titleLines.length * 76 + subH + 4)
  let y = headH + 72

  // ---- 1. Cần chuyển khoản ----
  if (!r.transfers.length) {
    roundRect(c, PAD, y - 10, inner, 150, 32, SOFT)
    c.fillStyle = BRAND
    c.font = font(44, 800)
    c.textAlign = 'center'
    c.fillText(r.even ?? 'Mọi người đã cân 🎉', W / 2, y + 60)
    c.fillStyle = MUTED
    c.font = font(30, 500)
    c.fillText('Không ai nợ ai', W / 2, y + 108)
    c.textAlign = 'left'
    y += 200
  } else {
    y = section(c, 'Cần chuyển khoản', y) + 20
    for (const t of r.transfers) {
      const h = 140
      roundRect(c, PAD, y, inner, h, 32, SOFT)
      avatar(c, t.from, PAD + 70, y + h / 2, 42)
      c.font = font(52, 800)
      c.fillStyle = INK
      c.textAlign = 'right'
      const amt = fmt(t.amount)
      c.fillText(amt, W - PAD - 36, y + 88)
      const amtW = c.measureText(amt).width
      c.textAlign = 'left'
      const textW = inner - 140 - amtW - 70
      c.font = font(40, 700)
      c.fillText(fit(c, t.from, textW), PAD + 136, y + 62)
      c.font = font(30, 500)
      c.fillStyle = MUTED
      c.fillText(fit(c, `→ chuyển cho ${t.to}`, textW), PAD + 136, y + 108)
      y += h + 20
    }
    y += 40
  }

  // ---- 1b. Sao kê từng khoản (chốt sổ giữa 2 người) ----
  if (r.details?.length) {
    y = section(c, 'Chi tiết', y) + 20
    const rowH = 96
    roundRect(c, PAD, y, inner, r.details.length * rowH + 24, 32, SOFT)
    y += 12
    r.details.forEach((d, i) => {
      if (i) {
        c.fillStyle = '#e5e7eb'
        c.fillRect(PAD + 32, y, inner - 64, 2)
      }
      const amt = (d.sign > 0 ? '+' : '−') + fmt(d.amount)
      c.font = font(34, 700)
      c.fillStyle = d.sign > 0 ? INK : BRAND
      c.textAlign = 'right'
      c.fillText(amt, W - PAD - 32, y + 58)
      const textW = inner - 64 - c.measureText(amt).width - 32
      c.textAlign = 'left'
      c.fillStyle = INK
      c.font = font(32, 600)
      c.fillText(fit(c, `${d.date} · ${d.title}`, textW), PAD + 32, y + 42)
      c.fillStyle = MUTED
      c.font = font(26, 500)
      c.fillText(fit(c, d.text, textW), PAD + 32, y + 78)
      y += rowH
    })
    y += 12 + 56
  }

  // ---- 2. Số dư từng người ----
  if (r.balances.length) {
    y = section(c, 'Số dư từng người', y) + 24
    const max = Math.max(...r.balances.map((b) => Math.abs(b.amount)), 1)
    c.font = font(36, 700)
    const amtW = Math.max(...r.balances.map((b) => c.measureText('+' + fmt(Math.abs(b.amount))).width))
    const nameW = inner - 96 - amtW - 40
    for (const b of r.balances) {
      const pos = b.amount > 0
      const col = pos ? BRAND : RED
      avatar(c, b.name, PAD + 36, y + 40, 36)
      const amt = (pos ? '+' : '−') + fmt(Math.abs(b.amount))
      c.textAlign = 'right'
      c.fillStyle = col
      c.font = font(26, 600)
      c.fillText(pos ? 'được nhận' : 'phải trả', W - PAD, y + 78)
      c.font = font(36, 700)
      c.fillText(amt, W - PAD, y + 40)
      c.textAlign = 'left'
      c.fillStyle = INK
      c.font = font(34, 600)
      c.fillText(fit(c, b.name, nameW), PAD + 96, y + 34)
      // Thanh tỉ lệ: dài = nhiều
      roundRect(c, PAD + 96, y + 56, nameW, 14, 7, '#e5e7eb')
      roundRect(c, PAD + 96, y + 56, Math.max(14, (nameW * Math.abs(b.amount)) / max), 14, 7, col)
      y += 112
    }
    y += 32
  }

  // ---- 3. Mã QR nhận tiền ----
  const qrItems = r.banks.map((b, i) => ({ ...b, img: qrs[i] })).filter((b) => b.img)
  if (qrItems.length) {
    y = section(c, 'Quét mã để chuyển khoản', y) + 24
    const cols = qrItems.length === 1 ? 1 : 2
    const cellW = (inner - (cols - 1) * 32) / cols
    const qrS = Math.min(cellW - 48, 400)
    for (let i = 0; i < qrItems.length; i += cols) {
      const row = qrItems.slice(i, i + cols)
      const cellH = qrS + 150
      row.forEach((b, j) => {
        const x = PAD + j * (cellW + 32)
        roundRect(c, x, y, cellW, cellH, 32, SOFT)
        roundRect(c, x + (cellW - qrS) / 2 - 8, y + 24, qrS + 16, qrS + 16, 20, '#fff')
        c.drawImage(b.img!, x + (cellW - qrS) / 2, y + 32, qrS, qrS)
        c.textAlign = 'center'
        c.fillStyle = INK
        c.font = font(34, 700)
        c.fillText(fit(c, b.name, cellW - 40), x + cellW / 2, y + qrS + 92)
        c.fillStyle = MUTED
        c.font = font(26, 500)
        c.fillText(fit(c, b.line, cellW - 40), x + cellW / 2, y + qrS + 130)
        c.textAlign = 'left'
      })
      y += cellH + 32
    }
    y += 16
  }

  // ---- 4. Bù trừ hai chiều (chi tiết, chữ nhạt) ----
  if (r.offsets.length) {
    y = section(c, 'Bù trừ hai chiều (đã cấn tự động)', y) + 20
    c.font = font(28, 500)
    const lines = r.offsets.flatMap((s) => wrap(c, '• ' + s, inner - 56))
    const h = lines.length * 42 + 44
    roundRect(c, PAD, y, inner, h, 28, SOFT)
    c.fillStyle = '#374151'
    lines.forEach((t, i) => c.fillText(t, PAD + 28, y + 56 + i * 42))
    y += h + 48
  }

  // ---- Chân trang ----
  c.strokeStyle = '#e5e7eb'
  c.lineWidth = 2
  c.beginPath(); c.moveTo(PAD, y); c.lineTo(W - PAD, y); c.stroke()
  c.textAlign = 'center'
  c.fillStyle = BRAND
  c.font = font(30, 800)
  c.fillText('Chung Ví', W / 2, y + 56)
  c.fillStyle = MUTED
  c.font = font(24, 500)
  c.fillText('Xem chi tiết & báo đã trả trong app', W / 2, y + 94)
  c.textAlign = 'left'
  return y + 132
}

const loadQr = (url: string) => loadQrImage(url).catch(() => null) // lỗi mạng → bỏ QR, ảnh vẫn tạo được

/** Tạo ảnh PNG của báo cáo */
export async function settleImage(r: SettleReport): Promise<Blob> {
  const qrs = await Promise.all(r.banks.map((b) => loadQr(b.qr)))
  // Lượt 1: đo chiều cao trên canvas nháp; lượt 2: vẽ thật đúng kích thước
  const probe = document.createElement('canvas')
  probe.width = W
  probe.height = 8000
  const h = Math.ceil(draw(probe.getContext('2d')!, r, qrs))
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = h
  const c = cv.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, W, h)
  draw(c, r, qrs)
  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('Không tạo được ảnh'))), 'image/png'))
}
