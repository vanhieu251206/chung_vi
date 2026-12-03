import { createUser, login, setupGroup, expect, test } from './helpers'

// Hồi quy: trước đây form dùng nav(-1) → mở thẳng link (reload / PWA mở lại) thì Lưu xong về trang chủ
test('mở thẳng link thêm chi → Lưu xong về trang nhóm', async ({ page }) => {
  const u = await createUser('A')
  const { gid } = await setupGroup(u)
  await login(page, u)

  await page.goto(`./#/g/${gid}/expense/new`)
  await page.reload() // xoá lịch sử trong app như khi PWA mở lại
  await page.getByLabel('Số tiền', { exact: true }).fill('30k')
  await page.getByLabel('Nội dung', { exact: true }).fill('Cà phê')
  await page.getByRole('button', { name: 'Lưu khoản chi' }).click()
  await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))
  await expect(page.getByText('Cà phê').filter({ visible: true }).first()).toBeVisible()
})

test('mở thẳng link thêm chi → nút Quay lại về trang nhóm', async ({ page }) => {
  const u = await createUser('A')
  const { gid } = await setupGroup(u)
  await login(page, u)

  await page.goto(`./#/g/${gid}/expense/new`)
  await page.reload()
  await page.getByRole('button', { name: 'Quay lại' }).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))
})
