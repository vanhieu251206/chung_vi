import { button, createUser, login, loginForm, PASSWORD, setupGroup, testEmail, visible, expect, test } from './helpers'

test.describe('Đăng nhập & tài khoản', () => {
  test('sai mật khẩu → báo lỗi tiếng Việt, vẫn ở màn đăng nhập', async ({ page }) => {
    const u = await createUser('A')
    await loginForm(page, u.email, 'sai-mat-khau')
    await expect(visible(page, 'Sai email hoặc mật khẩu')).toBeVisible()
    await expect(button(page, 'Đăng nhập')).toBeVisible()
  })

  test('email viết hoa / có khoảng trắng vẫn đăng nhập được', async ({ page }) => {
    const u = await createUser('A')
    await loginForm(page, `  ${u.email.toUpperCase()} `)
    await expect(visible(page, 'Nhóm của bạn')).toBeVisible()
  })

  test('đăng ký thiếu tên → báo "Nhập tên hiển thị"', async ({ page }) => {
    await page.goto('./')
    await button(page, 'Tạo tài khoản mới').click()
    await page.getByLabel('Email', { exact: true }).fill(testEmail('noname'))
    await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD)
    await button(page, 'Tạo tài khoản').click()
    await expect(visible(page, 'Nhập tên hiển thị')).toBeVisible()
  })

  test('đăng ký trùng email → báo đã đăng ký', async ({ page }) => {
    const u = await createUser('Trung')
    await page.goto('./')
    await button(page, 'Tạo tài khoản mới').click()
    await page.getByLabel('Tên hiển thị', { exact: true }).fill('Trùng')
    await page.getByLabel('Email', { exact: true }).fill(u.email)
    await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD)
    await button(page, 'Tạo tài khoản').click()
    // Supabase có thể trả lỗi hoặc giả thành công (chống dò email) → không được vào app
    await expect(visible(page, 'Nhóm của bạn')).toBeHidden({ timeout: 5000 })
  })

  test('màn Quên mật khẩu: chuyển qua lại không mất email', async ({ page }) => {
    await page.goto('./')
    await page.getByLabel('Email', { exact: true }).fill('a@b.com')
    await button(page, 'Quên mật khẩu?').click()
    await expect(visible(page, 'Quên mật khẩu', true)).toBeVisible()
    await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveCount(0)
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('a@b.com')
    await button(page, 'Quay lại đăng nhập').click()
    await expect(button(page, 'Tiếp tục với Google')).toBeVisible()
  })

  test('đăng xuất → về màn đăng nhập, reload vẫn ở màn đăng nhập', async ({ page }) => {
    // tài khoản riêng theo project: signOut thu hồi mọi phiên của user đó
    const u = await createUser('Out' + test.info().project.name)
    await loginForm(page, u.email)
    await expect(visible(page, 'Nhóm của bạn')).toBeVisible()
    await page.goto('./#/profile')
    await visible(page, 'Đăng xuất', true).click()
    await page.locator('.k-dialog').getByText('Đăng xuất', { exact: true }).click()
    await expect(button(page, 'Đăng nhập')).toBeVisible()
    await page.reload()
    await expect(button(page, 'Đăng nhập')).toBeVisible()
  })

  test('phiên đăng nhập giữ lại sau reload', async ({ page }) => {
    const u = await createUser('A')
    await login(page, u)
    await page.reload()
    await expect(visible(page, 'Nhóm của bạn')).toBeVisible()
  })

  test('mở link mời khi chưa đăng nhập → đăng nhập xong vào thẳng trang tham gia', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { code, name } = await setupGroup(A, [], 'Nhóm mời')
    await page.goto(`./#/join/${code}`)
    await page.getByLabel('Email', { exact: true }).fill(B.email)
    await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD)
    await button(page, 'Đăng nhập').click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await expect(button(page, 'Tham gia nhóm')).toBeVisible()
  })
})
