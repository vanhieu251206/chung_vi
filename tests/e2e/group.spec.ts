import { addExpense, button, createUser, login, members, onScreen, owed, pageFor, rpc, setupGroup, visible, expect, test } from './helpers'

const tab = (page: import('@playwright/test').Page, name: string) => button(page, name).click()

test.describe('Nhóm & thành viên', () => {
  test('tạo nhóm thiếu tên → báo lỗi', async ({ page }) => {
    const u = await createUser('A')
    await login(page, u)
    await button(page, 'Thêm mới').click()
    await button(page, /Tạo nhóm.*Phòng trọ/, false).click()
    await button(page, 'Tạo nhóm').click()
    await expect(visible(page, 'Nhập tên nhóm')).toBeVisible()
  })

  test('mã mời hiển thị đúng, tab Thành viên liệt kê chủ nhóm', async ({ page }) => {
    const u = await createUser('A')
    const { gid, code } = await setupGroup(u, [], 'Nhóm mã')
    await login(page, u)
    await page.goto(`./#/g/${gid}`)
    await tab(page, 'Thành viên')
    await expect(visible(page, code, true)).toBeVisible()
    await expect(visible(page, 'Chủ nhóm', true)).toBeVisible()
    await expect(visible(page, '1 thành viên', true)).toBeVisible()
  })

  test('nhập mã mời sai → báo lỗi, có nút về trang chủ', async ({ page }) => {
    const u = await createUser('A')
    await login(page, u)
    await page.goto('./#/join/ZZZZZZ')
    await expect(button(page, 'Về trang chủ')).toBeVisible()
  })

  test('nhập mã mời qua menu (+) → tới trang tham gia', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { code, name } = await setupGroup(A, [], 'Nhóm nhập mã')
    await login(page, B)
    await button(page, 'Thêm mới').click()
    await button(page, /Nhập mã mời/, false).click()
    await page.getByLabel('Mã mời').fill(code.toLowerCase()) // tự viết hoa
    await button(page, 'Tiếp tục').click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
  })

  test('đã là thành viên mà mở lại link mời → vào thẳng nhóm', async ({ page }) => {
    const A = await createUser('A')
    const { gid, code } = await setupGroup(A)
    await login(page, A)
    await page.goto(`./#/join/${code}`)
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))
  })

  test('thêm và xóa thành viên ảo', async ({ page }) => {
    const u = await createUser('A')
    const { gid } = await setupGroup(u)
    await login(page, u)
    await page.goto(`./#/g/${gid}`)
    await tab(page, 'Thành viên')
    await button(page, 'Thành viên ảo').click()
    await page.getByLabel('Tên', { exact: true }).fill('Nam')
    await button(page, 'Thêm').click()
    await expect(visible(page, 'Thành viên ảo', true)).toBeVisible() // dòng sub của Nam
    await expect(visible(page, '2 thành viên', true)).toBeVisible()

    await button(page, 'Xóa').click()
    await page.locator('.k-dialog').getByText('Xóa', { exact: true }).click()
    await expect(visible(page, 'Đã xóa thành viên')).toBeVisible()
    await expect(visible(page, '1 thành viên', true)).toBeVisible()
  })

  test('sửa tên / mô tả nhóm', async ({ page }) => {
    const u = await createUser('A')
    const { gid } = await setupGroup(u, [], 'Tên cũ')
    await login(page, u)
    await page.goto(`./#/g/${gid}`)
    await tab(page, 'Thành viên')
    await button(page, /Sửa tên \/ mô tả nhóm/, false).click()
    await page.getByLabel('Tên nhóm', { exact: true }).fill('Tên mới')
    await page.getByLabel('Mô tả', { exact: true }).fill('Mô tả mới')
    await button(page, 'Lưu').click()
    await expect(visible(page, 'Đã lưu')).toBeVisible()
    await expect(visible(page, 'Tên mới', true)).toBeVisible()
  })

  test('xóa nhóm: gõ sai XOA thì không xóa, gõ đúng thì xóa', async ({ page }) => {
    const u = await createUser('A')
    const { gid, name } = await setupGroup(u, [], 'Nhóm sẽ xóa')
    await login(page, u)
    await page.goto(`./#/g/${gid}`)
    await tab(page, 'Thành viên')

    await button(page, 'Xóa nhóm').click()
    await page.locator('.k-dialog input').fill('abc')
    await page.locator('.k-dialog').getByText('Xóa nhóm', { exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))

    await button(page, 'Xóa nhóm').click()
    await page.locator('.k-dialog input').fill('xoa')
    await page.locator('.k-dialog').getByText('Xóa nhóm', { exact: true }).click()
    await expect(visible(page, 'Đã xóa nhóm')).toBeVisible()
    await expect(page).toHaveURL(/#\/$/)
    await expect.poll(() => onScreen(page, name)).toBe(0)
    const { data } = await u.client.from('groups').select('id').eq('id', gid)
    expect(data).toEqual([])
  })

  test('thành viên rời nhóm (không còn nợ)', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid, name } = await setupGroup(A, [B], 'Nhóm rời')
    await login(page, B)
    await page.goto(`./#/g/${gid}`)
    await tab(page, 'Thành viên')
    await expect(button(page, 'Xóa nhóm')).toBeHidden() // không phải chủ nhóm
    await button(page, 'Rời nhóm').click()
    await page.locator('.k-dialog').getByText('Rời nhóm', { exact: true }).click()
    await expect(visible(page, 'Đã rời nhóm')).toBeVisible()
    await expect(page).toHaveURL(/#\/$/)
    await expect.poll(() => onScreen(page, name)).toBe(0)
  })

  test('đang còn nợ thì không được rời nhóm', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Ăn tối', 100000, 'A')
    await login(page, B)
    await page.goto(`./#/g/${gid}`)
    await tab(page, 'Thành viên')
    await button(page, 'Rời nhóm').click()
    await page.locator('.k-dialog').getByText('Rời nhóm', { exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))
    expect((await members(A, gid)).find((m) => m.display_name === 'B')?.active).toBe(true)
  })

  test('tham gia và nhận lại thành viên ảo → giữ nguyên khoản nợ cũ', async ({ browser }) => {
    const A = await createUser('A')
    const B = await createUser('Binh')
    const { gid, code } = await setupGroup(A, [], 'Nhóm nhận ảo')
    await rpc(A, 'add_virtual_member', { p_group: gid, p_name: 'Binh ảo' })
    await addExpense(A, gid, 'Tiền nhà', 200000, 'A')
    expect(await owed(A, gid, 'Binh ảo', 'A')).toBe(100000)

    const pb = await pageFor(browser, B)
    await pb.goto(`./#/join/${code}`)
    await expect(visible(pb, 'Bạn có phải là một trong số này?')).toBeVisible()
    await button(pb, 'Binh ảo', false).click()
    await button(pb, 'Tham gia nhóm').click()
    await expect(pb).toHaveURL(new RegExp(`#/g/${gid}$`))

    const ms = await members(A, gid)
    expect(ms.filter((m) => m.active)).toHaveLength(2) // không sinh thêm thành viên mới
    const claimed = ms.find((m) => m.user_id && m.role !== 'owner')!
    const { data } = await A.client.from('debts').select('amount, paid_amount, from_member_id').eq('group_id', gid)
    expect(data!.filter((d) => d.from_member_id === claimed.id).reduce((s, d) => s + d.amount - d.paid_amount, 0)).toBe(100000)

    await pb.goto('./#/debts')
    await expect(visible(pb, 'Bạn cần trả', true)).toBeVisible()
  })
})
