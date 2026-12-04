import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/* Số liệu sử dụng: chỉ đếm (mở app theo ngày, nguồn đăng ký, lời mời) — không gửi nội dung khoản chi. */

const SRC_KEY = 'chungvi.src'
const REF_KEY = 'chungvi.ref'
const DAY_KEY = 'chungvi.openDay'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Ghi nhớ ?src= / ?ref= trên link (kể cả trong phần #/route?…) trước khi đăng nhập */
function captureAttribution() {
  const h = location.hash
  const lists = [new URLSearchParams(location.search), new URLSearchParams(h.includes('?') ? h.slice(h.indexOf('?') + 1) : '')]
  for (const p of lists) {
    const src = p.get('src')?.trim().slice(0, 40)
    const ref = p.get('ref')?.trim()
    if (src && !localStorage.getItem(SRC_KEY)) localStorage.setItem(SRC_KEY, src)
    if (ref && UUID.test(ref) && !localStorage.getItem(REF_KEY)) localStorage.setItem(REF_KEY, ref)
  }
}
captureAttribution() // chạy ngay khi tải app (trước khi xử lý đăng nhập Google xoá query)

/** Đang chạy dạng app đã cài (thêm vào màn hình chính) */
export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

const vnToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

/** Ghi 1 lần mỗi ngày: đã mở app (+ nguồn / người mời nếu là user mới) */
export async function trackOpen(uid: string) {
  const key = DAY_KEY + ':' + uid
  if (localStorage.getItem(key) === vnToday()) return
  const { error } = await supabase.rpc('track_open', {
    p_src: localStorage.getItem(SRC_KEY),
    p_ref: localStorage.getItem(REF_KEY),
    p_installed: isStandalone(),
  })
  if (error) return // chưa chạy patch 004 / mất mạng → bỏ qua, lần sau thử lại
  localStorage.setItem(key, vnToday())
  localStorage.removeItem(SRC_KEY)
  localStorage.removeItem(REF_KEY)
}

/** Sự kiện đơn giản (gửi lời mời…) — không chặn giao diện, lỗi thì bỏ qua */
export function trackEvent(type: 'invite_share' | 'invite_copy' | 'settle_share' | 'qr_share', groupId?: string) {
  supabase.rpc('track_event', { p_type: type, p_group: groupId ?? null }).then(() => {}, () => {})
}

/** Tài khoản hiện tại có quyền quản trị không (hỏi server, nhớ trong phiên) */
let adminCache: { uid: string; v: boolean } | null = null
export function useIsAdmin(uid?: string) {
  const [v, setV] = useState(() => (adminCache && adminCache.uid === uid ? adminCache.v : false))
  useEffect(() => {
    if (!uid) return
    if (adminCache?.uid === uid) { setV(adminCache.v); return }
    supabase.rpc('is_admin').then(({ data, error }) => {
      const ok = !error && data === true
      adminCache = { uid, v: ok }
      setV(ok)
    })
  }, [uid])
  return v
}
