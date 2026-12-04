import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { MyGroupSummary, Person } from '@/data/me'
import { Page } from 'konsta/react'
import { Avatar, Loading, Money, Wrap } from '@/components/ui/base'

const HID = <span className="tracking-widest">••••</span>

/** Số tiền có dấu + màu: dương xanh (được nhận), âm đỏ (bạn nợ), 0 xám */
export function Signed({ value, hide, className = '' }: { value: number; hide?: boolean; className?: string }) {
  const c = value > 0 ? 'text-primary' : value < 0 ? 'text-red-500' : 'opacity-50'
  return <span className={'font-semibold ' + c + ' ' + className}>{hide ? HID : <Money value={value} sign />}</span>
}

/** Hàng danh sách: media | tiêu đề + phụ | phải | › (không có onClick → hàng tĩnh, không mũi tên) */
export function Row({ media, title, sub, right, onClick, chevron = !!onClick }:
  { media: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; chevron?: boolean }) {
  const body = <>
    {media}
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[16px] font-semibold">{title}</span>
      {sub && <span className="flex items-center gap-1.5 truncate text-[13px] opacity-55">{sub}</span>}
    </span>
    {right && <span className="shrink-0 text-right">{right}</span>}
    {chevron && <ChevronRight className="h-4 w-4 shrink-0 opacity-30" />}
  </>
  const cls = 'flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left'
  return onClick
    ? <button onClick={onClick} className={cls + ' transition-colors hover:bg-black/[.04] active:bg-black/[.06] dark:hover:bg-white/5'}>{body}</button>
    : <div className={cls}>{body}</div>
}

/** Tiêu đề mục nhỏ bên trong một khối */
export const Sub = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="flex items-center justify-between gap-2 px-3 pt-4 pb-1 first:pt-1">
    <h3 className="text-[16px] font-bold">{children}</h3>{right}
  </div>
)

export function GroupRow({ g, hide, onClick }: { g: MyGroupSummary; hide?: boolean; onClick: () => void }) {
  const n = g.owedToMe - g.iOwe
  return (
    <Row onClick={onClick} media={<Avatar name={g.group.name} size={44} />} title={g.group.name}
      sub={<>{g.memberCount} thành viên
        {g.pendingForMe > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] leading-[18px] font-semibold text-white opacity-100">{g.pendingForMe} chờ duyệt</span>}</>}
      right={<>
        <span className="block text-[12px] opacity-50">{n > 0 ? 'được nhận' : n < 0 ? 'bạn nợ' : 'đã cân'}</span>
        <Signed value={n} hide={hide} className="text-[15px]" />
      </>} />
  )
}

export function PersonRow({ p, hide, sub, onClick }: { p: Person; hide?: boolean; sub: ReactNode; onClick: () => void }) {
  return (
    <Row onClick={onClick} media={<Avatar name={p.name} url={p.avatar} size={44} virtual={p.virtual} />} title={p.name} sub={sub}
      right={<>
        <span className="block text-[12px] opacity-50">{p.net > 0 ? 'nợ bạn' : 'bạn nợ'}</span>
        <Signed value={p.net} hide={hide} className="text-[15px]" />
      </>} />
  )
}

/** Khối nội dung: phẳng trên điện thoại (nằm trong tấm trắng), thẻ trắng trên máy tính */
export function Panel({ title, right, className = '', children }: { title: ReactNode; right?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={'md:rounded-3xl md:bg-white md:p-2 md:shadow-sm md:ring-1 md:ring-black/5 md:dark:bg-neutral-900 md:dark:ring-white/10 ' + className}>
      <div className="flex items-center justify-between px-3 pt-1 pb-1.5">
        <h2 className="text-[18px] font-bold">{title}</h2>{right}
      </div>
      {children}
    </section>
  )
}

/** Màu nền mint dùng chung (vùng đầu trang, màn đăng nhập) */
export const MINT_BG = 'bg-[#d4ece1] dark:bg-[#0e2a22]'

/**
 * Vùng đầu trang màu mint: [quay lại] [media] tiêu đề [right] + nội dung (thường là WhiteCard).
 * - `tab`: trang chính của thanh tab — tiêu đề lớn, header chỉ hiện trên điện thoại (máy tính dùng PageTitle).
 * - `backOnDesktop=false`: ẩn nút quay lại từ 768px (đã có sidebar).
 */
export function MintTop({ title, media, onBack, backOnDesktop = true, right, tab, className = '', children }: {
  title?: ReactNode; media?: ReactNode; onBack?: () => void; backOnDesktop?: boolean; right?: ReactNode
  tab?: boolean; className?: string; children?: ReactNode
}) {
  return (
    <section className={`${MINT_BG} px-4 pb-10 md:mx-4 md:rounded-3xl md:p-5 ${tab ? '' : 'md:mt-6'} ${className}`}>
      {(title || onBack || right || media) && (
        <header className={'flex items-center gap-3 pb-3 max-md:pt-[calc(env(safe-area-inset-top)+12px)] ' + (tab ? 'md:hidden' : '')}>
          {onBack && (
            <button onClick={onBack} aria-label="Quay lại"
              className={'-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/70 active:bg-white dark:bg-white/10 ' + (backOnDesktop ? '' : 'md:hidden')}>
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}
          {media}
          <div className={'min-w-0 flex-1 truncate ' + (tab ? 'text-[22px] font-bold' : 'text-[17px] font-semibold')}>{title}</div>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

/** Thẻ trắng nổi trên nền mint */
export const WhiteCard = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={'fade-up rounded-3xl bg-white shadow-[0_8px_24px_-10px_rgba(15,92,70,.25)] dark:bg-neutral-900 dark:shadow-none ' + className}>{children}</div>
)

/** Tấm nền trắng bo góc đè lên vùng mint (điện thoại) / 1 thẻ (máy tính). `className` gồm cả padding (mặc định pt-3 pb-2). */
export const WhiteSheet = ({ children, className = 'pt-3 pb-2' }: { children: ReactNode; className?: string }) => (
  <section className={'relative -mt-6 rounded-t-[28px] bg-white md:mx-4 md:mt-4 md:rounded-3xl md:shadow-sm md:ring-1 md:ring-black/5 dark:bg-neutral-950 md:dark:bg-neutral-900 md:dark:ring-white/10 ' + className}>{children}</section>
)

/** Tấm trắng chứa nhiều Panel: điện thoại = 1 tấm đè lên mint; máy tính = các Panel thành thẻ riêng */
export const PanelSheet = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={'relative -mt-6 space-y-2 rounded-t-[28px] bg-white px-2 pt-4 md:mt-4 md:space-y-4 md:rounded-none md:bg-transparent md:px-4 md:pt-0 dark:bg-neutral-950 md:dark:bg-transparent ' + className}>{children}</div>
)

/** Trang con đang tải / lỗi: giữ nguyên khung mint để không chớp sang navbar mặc định */
export const MintStatus = ({ title, onBack, children }: { title?: ReactNode; onBack: () => void; children?: ReactNode }) => (
  <Page className="pb-10 max-md:!bg-white max-md:dark:!bg-neutral-950">
    <Wrap className="max-w-2xl">
      <MintTop title={title} onBack={onBack} />
      <WhiteSheet className="px-4 pt-3 pb-4">{children ?? <Loading />}</WhiteSheet>
    </Wrap>
  </Page>
)
