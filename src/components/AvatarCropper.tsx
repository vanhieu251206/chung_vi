import { useEffect, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { Minus, Plus } from 'lucide-react'

const OUT = 384 // px — đủ nét cho avatar trên màn hình retina, file nhỏ

/** Cắt vùng đã chọn ra JPEG vuông */
async function cropToBlob(src: string, area: Area): Promise<Blob> {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = OUT
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff' // ảnh PNG trong suốt → nền trắng
  ctx.fillRect(0, 0, OUT, OUT)
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, OUT, OUT)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Không xử lý được ảnh'))), 'image/jpeg', 0.88))
}

/** Màn hình cắt ảnh đại diện: kéo để chọn vùng, chụm 2 ngón / thanh trượt để phóng to */
export function AvatarCropper({ file, onCancel, onDone }: { file: File; onCancel: () => void; onDone: (b: Blob) => void }) {
  const [src, setSrc] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const u = URL.createObjectURL(file)
    setSrc(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onCancel])

  const done = async () => {
    if (!area) return
    setBusy(true)
    try { onDone(await cropToBlob(src, area)) } finally { setBusy(false) }
  }
  const step = (d: number) => setZoom((z) => Math.min(4, Math.max(1, +(z + d).toFixed(2))))

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white" role="dialog" aria-modal="true">
      <div className="flex items-center justify-between px-4 pb-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <button onClick={onCancel} className="rounded-full px-3 py-1.5 text-[16px] opacity-80 hover:bg-white/10">Huỷ</button>
        <span className="text-[17px] font-semibold">Chọn vùng ảnh</span>
        <button onClick={done} disabled={busy || !area}
          className="rounded-full bg-primary px-4 py-1.5 text-[16px] font-semibold disabled:opacity-50">{busy ? 'Đang lưu…' : 'Xong'}</button>
      </div>

      <div className="relative flex-1">
        {src && (
          <Cropper image={src} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false}
            minZoom={1} maxZoom={4} zoomSpeed={0.15}
            onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, px) => setArea(px)} />
        )}
      </div>

      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-6 pt-4 pb-2">
        <button onClick={() => step(-0.2)} aria-label="Thu nhỏ" className="rounded-full p-2 hover:bg-white/10"><Minus className="h-5 w-5" /></button>
        <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(+e.target.value)}
          aria-label="Mức thu phóng" className="flex-1 accent-[#0f9d76]" />
        <button onClick={() => step(0.2)} aria-label="Phóng to" className="rounded-full p-2 hover:bg-white/10"><Plus className="h-5 w-5" /></button>
      </div>
      <p className="pb-[calc(env(safe-area-inset-bottom)+14px)] text-center text-[13px] opacity-50">Kéo để di chuyển · chụm hai ngón để phóng to</p>
    </div>
  )
}
