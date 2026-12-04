import type { ReactNode } from 'react'
import { Page } from 'konsta/react'
import { useAuth } from '@/lib/auth'
import { MintTop, WhiteSheet } from '@/components/ui/rows'
import { useGoBack, Wrap } from '@/components/ui/base'

const CONTACT = 'vanhieu25122006@gmail.com'
const UPDATED = '04/12/2026'

const H = ({ children }: { children: ReactNode }) => <h2 className="mt-6 mb-2 text-[17px] font-bold">{children}</h2>
const Ul = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>

/** Chính sách quyền riêng tư (theo Nghị định 13/2023/NĐ-CP) — xem được khi chưa đăng nhập */
export default function PrivacyPage() {
  const { session } = useAuth()
  const back = useGoBack(session ? '/profile' : '/')
  const mail = <a href={`mailto:${CONTACT}`} className="font-medium text-primary underline">{CONTACT}</a>

  return (
    <Page className="pb-10 max-md:!bg-white max-md:dark:!bg-neutral-950">
      <Wrap className="max-w-2xl">
        <MintTop title="Chính sách quyền riêng tư" onBack={back} />
        <WhiteSheet className="px-5 pt-5 pb-6 text-[15px] leading-relaxed md:px-7">
          <p className="text-[13px] opacity-55">Cập nhật lần cuối: {UPDATED}</p>
          <p className="mt-3">
            Chung Ví là ứng dụng chia tiền nhóm miễn phí do một nhà phát triển cá nhân xây dựng và vận hành ("chúng tôi").
            Chính sách này giải thích dữ liệu nào được thu thập, dùng để làm gì và bạn có quyền gì, theo Nghị định 13/2023/NĐ-CP
            về bảo vệ dữ liệu cá nhân. Khi đăng ký và sử dụng Chung Ví, bạn đồng ý với việc xử lý dữ liệu như mô tả dưới đây.
          </p>

          <H>1. Dữ liệu chúng tôi thu thập</H>
          <Ul>
            <li><b>Tài khoản:</b> email, mật khẩu (được mã hoá, chúng tôi không xem được), tên hiển thị, ảnh đại diện. Nếu đăng nhập bằng Google: tên, email và ảnh đại diện từ tài khoản Google.</li>
            <li><b>Tài khoản ngân hàng (tuỳ chọn):</b> ngân hàng, số tài khoản, tên chủ tài khoản — chỉ khi bạn tự nhập để tạo mã VietQR nhận tiền.</li>
            <li><b>Dữ liệu nhóm do bạn tạo:</b> tên nhóm, thành viên (kể cả "thành viên ảo" bạn đặt tên), khoản chi, cách chia, công nợ, thanh toán và ghi chú.</li>
            <li><b>Dữ liệu sử dụng:</b> ngày bạn mở app, nguồn bạn biết đến app (link mời / link quảng bá), đã cài app lên màn hình chính hay chưa, số lần gửi lời mời.</li>
            <li><b>Góp ý / báo lỗi:</b> nội dung bạn gửi kèm loại thiết bị, trình duyệt và màn hình đang mở.</li>
          </Ul>
          <p className="mt-2">Chúng tôi <b>không</b> thu thập danh bạ, vị trí, dữ liệu sinh trắc học, và không kết nối với tài khoản ngân hàng của bạn — app không giữ hay chuyển tiền.</p>

          <H>2. Mục đích sử dụng</H>
          <Ul>
            <li>Cung cấp tính năng: ghi khoản chi, tính công nợ, xác nhận thanh toán, tạo mã VietQR.</li>
            <li>Đăng nhập, khôi phục mật khẩu (gửi mã OTP qua email).</li>
            <li>Thống kê tổng hợp để cải thiện app (số người dùng hoạt động, tỉ lệ quay lại…) — không dùng để quảng cáo.</li>
            <li>Đọc và xử lý góp ý, báo lỗi của bạn.</li>
          </Ul>

          <H>3. Ai nhìn thấy dữ liệu của bạn</H>
          <Ul>
            <li><b>Thành viên cùng nhóm</b> thấy tên, ảnh đại diện, các khoản chi / thanh toán trong nhóm đó, và thông tin tài khoản ngân hàng của bạn (để quét VietQR trả nợ cho bạn).</li>
            <li><b>Nhà cung cấp dịch vụ</b> mà app cần để chạy: Supabase (cơ sở dữ liệu, đăng nhập, lưu ảnh — máy chủ có thể đặt ngoài Việt Nam), Google (nếu bạn đăng nhập bằng Google), GitHub Pages (lưu trữ giao diện app), VietQR.io (tạo ảnh mã QR từ số tài khoản khi bạn xem mã).</li>
            <li>Chúng tôi <b>không bán</b> và không chia sẻ dữ liệu cá nhân cho bên thứ ba vì mục đích quảng cáo. Dữ liệu chỉ được cung cấp cho cơ quan nhà nước khi pháp luật yêu cầu.</li>
          </Ul>

          <H>4. Lưu trữ và bảo mật</H>
          <Ul>
            <li>Dữ liệu được truyền qua kết nối mã hoá (HTTPS). Mỗi người chỉ đọc được dữ liệu của nhóm mình tham gia; mọi thao tác ghi đều được máy chủ kiểm tra quyền.</li>
            <li>Dữ liệu được lưu trong thời gian tài khoản còn hoạt động. Khi bạn yêu cầu xoá tài khoản, email, mật khẩu, ảnh và tài khoản ngân hàng được xoá; các khoản chi đã ghi trong nhóm vẫn được giữ (tên của bạn trong nhóm trở thành "thành viên ảo") để số dư của những người khác không bị sai — bạn có thể yêu cầu đổi tên đó thành tên ẩn danh.</li>
            <li>Trên máy của bạn, app lưu phiên đăng nhập và tuỳ chọn giao diện trong bộ nhớ trình duyệt (localStorage). App không dùng cookie quảng cáo.</li>
          </Ul>

          <H>5. Quyền của bạn</H>
          <p>Theo Nghị định 13/2023, bạn có quyền:</p>
          <Ul>
            <li>Được biết, xem và chỉnh sửa dữ liệu của mình (tên, ảnh, tài khoản ngân hàng sửa trực tiếp trong mục Tài khoản).</li>
            <li>Rút lại sự đồng ý, yêu cầu xoá tài khoản và dữ liệu, yêu cầu hạn chế xử lý, hoặc yêu cầu cung cấp bản sao dữ liệu.</li>
            <li>Khiếu nại nếu cho rằng dữ liệu bị xử lý sai.</li>
          </Ul>
          <p className="mt-2">Gửi yêu cầu qua email {mail} từ chính email đăng ký tài khoản. Chúng tôi phản hồi trong vòng 72 giờ.</p>

          <H>6. Trẻ em</H>
          <p>Chung Ví không dành cho trẻ em dưới 16 tuổi. Nếu phát hiện tài khoản của trẻ dưới 16 tuổi chưa có sự đồng ý của cha mẹ, chúng tôi sẽ xoá tài khoản đó.</p>

          <H>7. Thay đổi chính sách</H>
          <p>Khi chính sách thay đổi, ngày cập nhật ở đầu trang sẽ thay đổi; thay đổi quan trọng sẽ được thông báo trong app.</p>

          <H>8. Liên hệ</H>
          <p>Mọi câu hỏi về dữ liệu cá nhân: {mail}. Bạn cũng có thể dùng mục "Góp ý / Báo lỗi" trong Tài khoản.</p>
        </WhiteSheet>
      </Wrap>
    </Page>
  )
}
