import { PASSWORD, testEmail, expect, test } from './helpers'

test('đăng ký qua giao diện → tạo nhóm đầu tiên', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Chung Ví' })).toBeVisible()

  // Đăng ký
  await page.getByRole('button', { name: 'Tạo tài khoản mới' }).click()
  await page.getByLabel('Tên hiển thị', { exact: true }).fill('Smoke')
  await page.getByLabel('Email', { exact: true }).fill(testEmail('smoke'))
  await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()

  // Trang chủ, chưa có nhóm
  await expect(page.getByText('Chưa có nhóm nào').filter({ visible: true }).first()).toBeVisible()

  // Nút (+) → Tạo nhóm
  await page.getByRole('button', { name: 'Thêm mới' }).click()
  await page.getByRole('button', { name: /Tạo nhóm.*Phòng trọ/ }).click()
  await page.getByLabel('Tên nhóm', { exact: true }).fill('Phòng 302')
  await page.getByRole('button', { name: 'Tạo nhóm', exact: true }).click()

  // Vào trang nhóm vừa tạo
  await expect(page).toHaveURL(/#\/g\/[0-9a-f-]+$/)
  await expect(page.getByText('Phòng 302').filter({ visible: true }).first()).toBeVisible()

  expect(errors, 'Không có lỗi JS').toEqual([])
})
