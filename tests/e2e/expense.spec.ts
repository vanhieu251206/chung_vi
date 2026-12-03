import { type Page } from '@playwright/test'
import { addExpense, button, createUser, login, members, owed, rpc, setupGroup, visible, type TestUser, expect, test } from './helpers'

async function openForm(page: Page, u: TestUser, gid: string) {
  await login(page, u)
  await page.goto(`./#/g/${gid}`)
  await button(page, 'Thêm chi').click()
  await expect(page.getByLabel('Số tiền', { exact: true })).toBeVisible()
}
const save = (page: Page) => button(page, 'Lưu khoản chi').click()

test.describe('Khoản chi', () => {
  test('kiểm tra dữ liệu: thiếu nội dung / số tiền / người tham gia', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await openForm(page, A, gid)

    await save(page)
    await expect(visible(page, 'Nhập nội dung khoản chi')).toBeVisible()

    await page.getByLabel('Nội dung', { exact: true }).fill('Test')
    await save(page)
    await expect(visible(page, 'Nhập số tiền')).toBeVisible()

    await page.getByLabel('Số tiền', { exact: true }).fill('90k')
    await button(page, 'Bỏ chọn hết').click()
    await save(page)
    await expect(visible(page, 'Chọn ít nhất 1 người tham gia')).toBeVisible()
  })

  test('gõ tắt: 150k, 1,5k, 1.500.000', async ({ page }) => {
    const A = await createUser('A')
    const { gid } = await setupGroup(A)
    await openForm(page, A, gid)
    const amt = page.getByLabel('Số tiền', { exact: true })
    await amt.fill('150k')
    await expect(amt).toHaveValue('150.000')
    await amt.fill('1,5k') // dán vào: dấu phẩy là thập phân
    await expect(amt).toHaveValue('1.500')
    await amt.fill('1.500.000')
    await expect(amt).toHaveValue('1.500.000')
  })

  test('chia đều 100.000đ cho 3 người: tổng phần chia khớp đúng số tiền', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const C = await createUser('C')
    const { gid } = await setupGroup(A, [B, C])
    await openForm(page, A, gid)
    await page.getByLabel('Số tiền', { exact: true }).fill('100000')
    await page.getByLabel('Nội dung', { exact: true }).fill('Chia 3')
    await save(page)
    await expect(visible(page, 'Đã thêm khoản chi')).toBeVisible()

    const { data: sh } = await A.client.from('expense_shares').select('share')
      .in('expense_id', (await A.client.from('expenses').select('id').eq('group_id', gid)).data!.map((e) => e.id))
    expect(sh!.reduce((s, x) => s + x.share, 0)).toBe(100000)
    expect((await owed(A, gid, 'B', 'A')) + (await owed(A, gid, 'C', 'A'))).toBeGreaterThanOrEqual(66666)
  })

  test('chia thủ công: lệch tổng thì báo, khớp thì lưu đúng', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await openForm(page, A, gid)
    await page.getByLabel('Số tiền', { exact: true }).fill('100000')
    await page.getByLabel('Nội dung', { exact: true }).fill('Thủ công')
    await button(page, 'Nhập từng người').click()
    await page.getByLabel('Phần của A').fill('70000')
    await page.getByLabel('Phần của B').fill('20000')
    await expect(visible(page, /Còn thiếu 10\.000đ/)).toBeVisible()
    await save(page)
    await expect(visible(page, 'Tổng phần chia lệch 10.000đ')).toBeVisible()

    await page.getByLabel('Phần của B').fill('30000')
    await expect(visible(page, 'Khớp tổng tiền')).toBeVisible()
    await save(page)
    await expect(visible(page, 'Đã thêm khoản chi')).toBeVisible()
    expect(await owed(A, gid, 'B', 'A')).toBe(30000)
  })

  test('người khác trả + chỉ một số người tham gia', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const C = await createUser('C')
    const { gid } = await setupGroup(A, [B, C])
    await openForm(page, A, gid)
    await page.getByLabel('Số tiền', { exact: true }).fill('60000')
    await page.getByLabel('Nội dung', { exact: true }).fill('B trả')
    const ms = await members(A, gid)
    await page.getByLabel('Người trả', { exact: true }).selectOption(ms.find((m) => m.display_name === 'B')!.id)
    // bấm vào avatar của C (trước đây chỉ checkbox / tên mới bật tắt được)
    await page.getByText('C', { exact: true }).filter({ visible: true }).first().click()
    await expect(visible(page, 'Người tham gia (2)')).toBeVisible()
    await page.getByText('C', { exact: true }).filter({ visible: true }).last().click() // bấm tên: bật lại
    await expect(visible(page, 'Người tham gia (3)')).toBeVisible()
    await page.getByText('C', { exact: true }).filter({ visible: true }).last().click() // tắt lần nữa
    await expect(visible(page, 'Người tham gia (2)')).toBeVisible()
    await save(page)
    await expect(visible(page, 'Đã thêm khoản chi')).toBeVisible()
    expect(await owed(A, gid, 'A', 'B')).toBe(30000)
    expect(await owed(A, gid, 'C', 'B')).toBe(0)
  })

  test('sửa khoản chi → số nợ cập nhật', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Cà phê', 40000, 'A')
    await login(page, A)
    await page.goto(`./#/g/${gid}`)
    await button(page, /Cà phê/, false).click()
    await button(page, 'Sửa').click()
    const amt = page.getByLabel('Số tiền', { exact: true })
    await expect(amt).toHaveValue('40.000')
    await amt.fill('80000')
    await save(page)
    await expect(visible(page, 'Đã lưu')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`#/g/${gid}$`))
    expect(await owed(A, gid, 'B', 'A')).toBe(40000)
  })

  test('xóa khoản chi → hết nợ', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Xóa tôi', 50000, 'A')
    await login(page, A)
    await page.goto(`./#/g/${gid}`)
    await button(page, /Xóa tôi/, false).click()
    await button(page, 'Xóa').click()
    await page.locator('.k-dialog').getByText('Xóa', { exact: true }).click()
    await expect(visible(page, 'Đã xóa')).toBeVisible()
    await expect(visible(page, 'Chưa có khoản chi nào')).toBeVisible()
    expect(await owed(A, gid, 'B', 'A')).toBe(0)
  })

  test('đã có người trả một phần → không cho sửa / xóa khoản chi', async ({ page }) => {
    const A = await createUser('A')
    const B = await createUser('B')
    const { gid } = await setupGroup(A, [B])
    await addExpense(A, gid, 'Đã trả', 100000, 'A')
    const ms = await members(A, gid)
    const id = (n: string) => ms.find((m) => m.display_name === n)!.id
    // A ghi nhận B trả 10k (người nhận ghi → xác nhận luôn)
    await rpc(A, 'create_payment', { p_group: gid, p_from: id('B'), p_to: id('A'), p_mode: 'custom', p_amount: 10000, p_debt_ids: null, p_note: '' })
    await login(page, A)
    await page.goto(`./#/g/${gid}`)
    await button(page, /Đã trả/, false).click()
    await expect(visible(page, 'Đã có người thanh toán nên không thể sửa / xóa.')).toBeVisible()
    await expect(button(page, 'Sửa')).toBeDisabled()
    await expect(button(page, 'Xóa')).toBeDisabled()
    // API cũng phải chặn
    const { error } = await A.client.rpc('delete_expense', { p_id: (await A.client.from('expenses').select('id').eq('group_id', gid)).data![0].id })
    expect(error).not.toBeNull()
  })
})
