import { useState } from 'react'
import { Block, Button } from 'konsta/react'
import { rpc } from '@/lib/supabase'
import { Sheet, useAction } from '@/components/ui/base'

const KINDS = [['bug', 'Báo lỗi'], ['idea', 'Góp ý tính năng'], ['other', 'Khác']] as const
type Kind = (typeof KINDS)[number][0]

/** Sheet gửi góp ý / báo lỗi — lưu vào bảng feedback, admin xem ở trang Quản trị */
export function FeedbackSheet({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('bug')
  const [msg, setMsg] = useState('')
  const { busy, run } = useAction()

  const send = () => run(async () => {
    const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
    await rpc('submit_feedback', {
      p_kind: kind, p_message: msg,
      p_page: location.hash || '/', p_ua: `${installed ? '[PWA] ' : ''}${navigator.userAgent}`,
    })
    setMsg(''); onClose()
  }, 'Đã gửi, cảm ơn bạn!')

  return (
    <Sheet opened={opened} onClose={onClose} title="Góp ý / Báo lỗi">
      <form onSubmit={(e) => { e.preventDefault(); send() }} className="px-4 pt-1">
        <div className="flex flex-wrap gap-2">
          {KINDS.map(([k, label]) => (
            <button type="button" key={k} onClick={() => setKind(k)} aria-pressed={kind === k}
              className={'rounded-full px-3 py-1.5 text-[14px] font-medium transition-colors '
                + (kind === k ? 'bg-primary text-white' : 'bg-black/5 dark:bg-white/10')}>{label}</button>
          ))}
        </div>
        <textarea aria-label="Nội dung góp ý" value={msg} maxLength={2000} rows={5} onChange={(e) => setMsg(e.target.value)}
          placeholder={kind === 'bug' ? 'Bạn đang làm gì thì gặp lỗi? Màn hình hiện gì?' : 'Bạn muốn Chung Ví có thêm gì?'}
          className="mt-3 w-full resize-none rounded-2xl bg-black/5 p-3 text-[15px] outline-none dark:bg-white/10" />
        <p className="text-[12px] opacity-45">Kèm theo: loại thiết bị / trình duyệt để dễ tìm lỗi. Không gửi số dư hay dữ liệu nhóm.</p>
        <Block className="!px-0">
          <Button large rounded type="submit" disabled={busy || !msg.trim()}>{busy ? 'Đang gửi…' : 'Gửi'}</Button>
        </Block>
      </form>
    </Sheet>
  )
}
