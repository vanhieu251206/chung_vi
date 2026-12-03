import { addExpense, button, createUser, login, pageFor, setupGroup, visible, expect, test } from './helpers'

test.describe('Trang chủ, Công nợ, Hoạt động', () => {
  test('trang chủ: nhóm hiện trong danh sách, bấm vào mở nhóm; ẩn/hiện số tiền', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid, name } = await setupGroup(A, [B], 'Nhóm home')
    await addExpense(A, gid, 'Đi chợ', 80000, 'B')
    await login(page, A)
    await expect(visible(page, name)).toBeVisible()

    await button(page, 'Ẩn số tiền').click()
    await expect(visible(page, '••••••').first()).toBeVisible()
    await page.reload()
    await expect(button(page, 'Hiện số tiền')).toBeVisible() // nhớ lựa chọn
    await button(page, 'Hiện số tiền').click()

    await visible(page, name).click()
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))
    await expect(visible(page, 'Bạn đang nợ')).toBeVisible()
    await expect(visible(page, 'Đi chợ', true)).toBeVisible()
  })

  test('trang nhóm: các tab Công nợ / Hoạt động hiển thị đúng', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Taxi', 50000, 'A')
    await login(page, A)
    await page.goto(`./#/g/${gid}`)
    await expect(visible(page, 'Bạn được nhận')).toBeVisible()

    await button(page, 'Công nợ').click()
    await expect(visible(page, 'Toàn nhóm', true)).toBeVisible()
    await expect(visible(page, 'Nợ bạn 25.000đ')).toBeVisible()

    await button(page, 'Hoạt động').click()
    await expect(visible(page, /Taxi/)).toBeVisible()

    // tab được nhớ khi quay lại
    await page.goto('./#/')
    await page.goto(`./#/g/${gid}`)
    await expect(visible(page, /Taxi/)).toBeVisible()
  })

  test('tab Công nợ (toàn app): liệt kê người mình nợ, bấm vào mở trang trả nợ', async ({ page }) => {
    const A = await createUser('An')
    const B = await createUser('Debt' + test.info().project.name) // user riêng: chỉ nợ An trong đúng 1 nhóm
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Karaoke', 300000, 'An')
    await login(page, B)
    await page.goto('./#/debts')
    await expect(visible(page, 'Bạn cần trả', true)).toBeVisible()
    await page.getByText('An', { exact: true }).filter({ visible: true }).first().click()
    await expect(page).toHaveURL(/#\/g\/.+\/pair\/.+/)
  })

  test('tab Hoạt động: bộ lọc Khoản chi / Thanh toán / Thành viên', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Lọc thử', 20000, 'A')
    await login(page, A)
    await page.goto('./#/activity')
    await expect(visible(page, 'Lịch sử', true)).toBeVisible()
    await button(page, 'Khoản chi').click()
    await expect(visible(page, /Lọc thử/)).toBeVisible()
    await button(page, 'Thanh toán').click()
    await expect(visible(page, /Lọc thử/)).toBeHidden()
  })

  test('thanh tab dưới: chuyển giữa 4 tab', async ({ page }) => {
    const A = await createUser('A')
    await login(page, A)
    await button(page, 'Công nợ').click()
    await expect(page).toHaveURL(/#\/debts$/)
    await button(page, 'Hoạt động').click()
    await expect(page).toHaveURL(/#\/activity$/)
    await button(page, 'Tài khoản').click()
    await expect(page).toHaveURL(/#\/profile$/)
    await button(page, 'Trang chủ').click()
    await expect(page).toHaveURL(/#\/$/)
  })

  test('đường dẫn lạ → về trang chủ; nhóm không tồn tại → báo lỗi', async ({ page }) => {
    const A = await createUser('A')
    await login(page, A)
    await page.goto('./#/khong-co-trang-nay')
    await expect(page).toHaveURL(/#\/$/)
    await page.goto('./#/g/00000000-0000-0000-0000-000000000000')
    await expect(button(page, 'Về trang chủ')).toBeVisible()
  })

  test('nút (+) "Thêm khoản chi": 1 nhóm → vào thẳng form', async ({ browser }) => {
    const A = await createUser('Solo' + test.info().project.name) // user riêng: chỉ có đúng 1 nhóm
    const { gid, name } = await setupGroup(A)
    const page = await pageFor(browser, A)
    await expect(visible(page, name, true)).toBeVisible()
    await button(page, 'Thêm mới').click()
    await button(page, /Thêm khoản chi/, false).click()
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}/expense/new$`))
  })

  // Hồi quy: trước đây khi danh sách nhóm chưa tải xong, bấm "Thêm chi" báo nhầm "Tạo hoặc tham gia một nhóm trước"
  test('mạng chậm: bấm "Thêm chi" khi chưa tải xong → báo đang tải, không báo nhầm', async ({ page }) => {
    const A = await createUser('Slow' + test.info().project.name)
    await setupGroup(A)
    await page.route('**/rest/v1/**', async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue() })
    await login(page, A)
    await button(page, 'Thêm chi').click()
    await expect(visible(page, 'Đang tải danh sách nhóm')).toBeVisible()
    await expect(visible(page, 'Tạo hoặc tham gia một nhóm trước')).toBeHidden()
  })
})

test.describe('Tài khoản', () => {
  test('lưu tên hiển thị + tài khoản ngân hàng; đổi giao diện Tối', async ({ page }) => {
    // user riêng theo project vì đổi tên ảnh hưởng mọi nhóm của user đó
    const U = await createUser('Prof' + test.info().project.name)
    await login(page, U)
    await page.goto('./#/profile')
    const nameInput = page.getByLabel('Tên hiển thị', { exact: true })
    await expect(nameInput).toHaveValue(/Prof/)

    await nameInput.fill('')
    await button(page, 'Lưu hồ sơ').click()
    await expect(visible(page, 'Tên không được trống')).toBeVisible()

    await nameInput.fill('Tên Mới')
    await page.getByLabel('Ngân hàng', { exact: true }).selectOption({ index: 1 })
    await page.getByLabel('Số tài khoản', { exact: true }).fill('0123 456 789')
    await page.getByLabel('Tên chủ tài khoản', { exact: true }).fill('nguyen van a')
    await button(page, 'Lưu hồ sơ').click()
    await expect(visible(page, 'Đã lưu hồ sơ')).toBeVisible()
    const { data } = await U.client.from('profiles').select('display_name, bank_account_number, bank_account_name').eq('id', U.session.user.id).single()
    expect(data).toEqual({ display_name: 'Tên Mới', bank_account_number: '0123456789', bank_account_name: 'NGUYEN VAN A' })
    // trả lại tên cũ cho lần chạy sau
    await U.client.from('profiles').update({ display_name: U.name }).eq('id', U.session.user.id)

    await button(page, /Tối/, false).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await button(page, /Sáng/, false).click()
    await expect(page.locator('html')).not.toHaveClass(/dark/)
  })

  test('đổi mật khẩu quá ngắn → báo lỗi', async ({ page }) => {
    const A = await createUser('A')
    await login(page, A)
    await page.goto('./#/profile')
    await expect(button(page, 'Đổi mật khẩu')).toBeDisabled()
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('123')
    await button(page, 'Đổi mật khẩu').click()
    await expect(visible(page, 'Mật khẩu tối thiểu 6 ký tự')).toBeVisible()
  })

  test('đổi ảnh đại diện: chọn ảnh → cắt → lưu', async ({ page }) => {
    const U = await createUser('Prof' + test.info().project.name)
    await login(page, U)
    await page.goto('./#/profile')
    await page.locator('input[type=file]').setInputFiles('public/icon-192.png')
    await expect(page.getByLabel('Mức thu phóng')).toBeVisible()
    await page.getByRole('button', { name: /Lưu|Xong|Dùng ảnh/ }).filter({ visible: true }).last().click()
    await expect(visible(page, 'Đã đổi ảnh đại diện')).toBeVisible()
    const { data } = await U.client.from('profiles').select('avatar_url').eq('id', U.session.user.id).single()
    expect(data!.avatar_url).toContain('/avatars/')
  })

  test('người thường mở trang Quản trị → bị từ chối', async ({ page }) => {
    const A = await createUser('A')
    await login(page, A)
    await page.goto('./#/admin')
    await expect(visible(page, 'Tài khoản này không có quyền quản trị.')).toBeVisible()
    await page.goto('./#/profile')
    await expect(visible(page, 'Quản trị', true)).toBeHidden()
  })
})
