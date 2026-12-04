import { addExpense, button, createUser, login, rpc, setupGroup, visible, expect, test } from './helpers'

// Tính năng thêm khi chuẩn bị MVP: Chốt sổ, Mã QR, Góp ý, Chính sách quyền riêng tư, tab có vùng mint
test.describe('MVP', () => {
  test('Chốt sổ: trang nhóm hiện tin nhắn tổng kết có số dư + cần chuyển, kèm/bỏ số tài khoản', async ({ page }) => {
    const A = await createUser('Settle' + test.info().project.name)
    const B = await createUser('B')
    await A.client.from('profiles').update({ bank_bin: '970436', bank_account_number: '0123456789', bank_account_name: 'NGUYEN VAN SETTLE' })
      .eq('id', A.session.user.id)
    const { gid, name } = await setupGroup(A, [B], 'Nhóm chốt sổ')
    await addExpense(A, gid, 'Lẩu', 90000, A.name)
    await login(page, A)
    await page.goto(`./#/g/${gid}`)
    await button(page, 'Chốt sổ').click()
    // Mặc định là ảnh báo cáo
    await expect(page.getByAltText('Ảnh báo cáo chốt sổ')).toBeVisible()
    await page.locator('.k-segmented').getByText('Chữ', { exact: true }).click()

    const pre = page.getByLabel('Nội dung chốt sổ')
    await expect(pre).toContainText(`CHỐT SỔ "${name}"`)
    await expect(pre).toContainText('Tổng chi: 90.000đ · 1 khoản')
    await expect(pre).toContainText(`${B.name} → ${A.name}: 45.000đ`)
    await expect(pre).toContainText(`${A.name}: +45.000đ`)
    await expect(pre).toContainText('Vietcombank 0123456789 (NGUYEN VAN SETTLE)')
    await expect(pre).toContainText('#/join/')

    await page.getByText('Kèm số tài khoản nhận tiền').click()
    await expect(pre).not.toContainText('0123456789')
  })

  test('Chốt sổ từ trang chủ (1 nhóm) → mở thẳng sheet trong trang nhóm', async ({ page }) => {
    const A = await createUser('SettleHome' + test.info().project.name)
    const B = await createUser('B')
    const { gid, name } = await setupGroup(A, [B])
    await login(page, A)
    await expect(visible(page, name)).toBeVisible() // chờ danh sách nhóm tải xong
    await button(page, 'Chốt sổ').click()
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}import { addExpense, button, createUser, login, rpc, setupGroup, visible, expect, test } from './helpers'

// Tính năng thêm khi chuẩn bị MVP: Chốt sổ, Mã QR, Góp ý, Chính sách quyền riêng tư, tab có vùng mint
test.describe('MVP', () => {
  test('Chốt sổ: trang nhóm hiện tin nhắn tổng kết có số dư + cần chuyển, kèm/bỏ số tài khoản', async ({ page }) => {
    const A = await createUser('Settle' + test.info().project.name)
    const B = await createUser('B')
    await A.client.from('profiles').update({ bank_bin: '970436', bank_account_number: '0123456789', bank_account_name: 'NGUYEN VAN SETTLE' })
      .eq('id', A.session.user.id)
    const { gid, name } = await setupGroup(A, [B], 'Nhóm chốt sổ')
    await addExpense(A, gid, 'Lẩu', 90000, A.name)
    await login(page, A)
    await page.goto(`./#/g/${gid}`)
    await button(page, 'Chốt sổ').click()
    // Mặc định là ảnh báo cáo
    await expect(page.getByAltText('Ảnh báo cáo chốt sổ')).toBeVisible()
    await page.locator('.k-segmented').getByText('Chữ', { exact: true }).click()

    const pre = page.getByLabel('Nội dung chốt sổ')
    await expect(pre).toContainText(`CHỐT SỔ "${name}"`)
    await expect(pre).toContainText('Tổng chi: 90.000đ · 1 khoản')
    await expect(pre).toContainText(`${B.name} → ${A.name}: 45.000đ`)
    await expect(pre).toContainText(`${A.name}: +45.000đ`)
    await expect(pre).toContainText('Vietcombank 0123456789 (NGUYEN VAN SETTLE)')
    await expect(pre).toContainText('#/join/')

    await page.getByText('Kèm số tài khoản nhận tiền').click()
    await expect(pre).not.toContainText('0123456789')
  })

  test('Chốt sổ từ trang chủ (1 nhóm) → mở thẳng sheet trong trang nhóm', async ({ page }) => {
    const A = await createUser('SettleHome' + test.info().project.name)
    const B = await createUser('B')
    const { gid, name } = await setupGroup(A, [B])
    await login(page, A)
    await expect(visible(page, name)).toBeVisible() // chờ danh sách nhóm tải xong
    await button(page, 'Chốt sổ').click()
))
    await page.locator('.k-segmented').getByText('Chữ', { exact: true }).click()
    await expect(page.getByLabel('Nội dung chốt sổ')).toContainText('Mọi người đã cân')
  })

  test('Mã QR: chưa có ngân hàng → mời thêm; có ngân hàng → VietQR không kèm số tiền, nhập số tiền thì có', async ({ page }) => {
    const A = await createUser('Qr' + test.info().project.name)
    const uid = A.session.user.id
    await A.client.from('profiles').update({ bank_bin: null, bank_account_number: null, bank_account_name: null }).eq('id', uid)
    await login(page, A)
    await button(page, 'Mã QR').click()
    await expect(button(page, 'Thêm tài khoản ngân hàng')).toBeVisible()
    await button(page, 'Thêm tài khoản ngân hàng').click()
    await expect(page).toHaveURL(/#\/profile$/)

    await A.client.from('profiles').update({ bank_bin: '970422', bank_account_number: '999888777', bank_account_name: 'TRAN THI QR' }).eq('id', uid)
    await page.goto('./#/')
    await page.reload()
    await button(page, 'Mã QR').click()
    const qr = page.getByRole('img', { name: 'Mã VietQR nhận tiền' })
    await expect(qr).toBeVisible()
    expect(await qr.getAttribute('src')).toContain('970422-999888777')
    expect(await qr.getAttribute('src')).not.toContain('amount=')
    await page.getByLabel('Số tiền muốn nhận').fill('120k')
    await expect.poll(() => qr.getAttribute('src')).toContain('amount=120000')
    await expect(visible(page, 'TRAN THI QR')).toBeVisible()
  })

  test('Chính sách quyền riêng tư: mở được khi chưa đăng nhập, từ màn đăng nhập', async ({ page }) => {
    await page.goto('./#/')
    await page.getByRole('link', { name: 'Chính sách quyền riêng tư' }).click()
    await expect(page).toHaveURL(/#\/privacy$/)
    await expect(visible(page, 'Nghị định 13/2023', false).first()).toBeVisible()
    await button(page, 'Quay lại').click()
    await expect(page.getByRole('link', { name: 'Chính sách quyền riêng tư' })).toBeVisible()
  })

  test('tab Công nợ / Hoạt động có thẻ tổng kết trên vùng mint', async ({ page }) => {
    const A = await createUser('A')
    await login(page, A)
    await page.goto('./#/debts')
    await expect(visible(page, 'Cần thu về')).toBeVisible()
    await page.goto('./#/activity')
    await expect(visible(page, 'Cần bạn xác nhận')).toBeVisible()
  })

  test('Góp ý: gửi trong app (cần patch 006)', async ({ page }) => {
    const A = await createUser('Feedback' + test.info().project.name)
    try {
      await rpc(A, 'admin_feedback', {})
    } catch (e) {
      test.skip(/function|schema cache/i.test(String((e as Error).message)), 'Chưa chạy patch 006 trên Supabase')
    }
    await login(page, A)
    await page.goto('./#/profile')
    await page.getByText('Góp ý / Báo lỗi').filter({ visible: true }).first().click()
    await button(page, 'Góp ý tính năng').click()
    await page.getByLabel('Nội dung góp ý').fill('Test góp ý tự động từ E2E')
    await button(page, 'Gửi').click()
    await expect(visible(page, 'Đã gửi, cảm ơn bạn!')).toBeVisible()
  })
})
