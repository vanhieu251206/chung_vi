import { type Page } from '@playwright/test'
import { addExpense, button, createUser, login, members, owed, pageFor, rpc, setupGroup, visible, type TestUser, expect, test } from './helpers'

/** A trả 100k chia đều với B → B nợ A 50k. Trả về id thành viên. */
async function setup(names = ['An', 'Binh']) {
  const A = await createUser(names[0])
  const B = await createUser(names[1])
  const { gid, name } = await setupGroup(A, [B], 'Nhóm trả nợ')
  await addExpense(A, gid, 'Ăn lẩu', 100000, names[0])
  const ms = await members(A, gid)
  const id = (n: string) => ms.find((m) => m.display_name === n)!.id
  return { A, B, gid, name, a: id(names[0]), b: id(names[1]) }
}
const pair = (page: Page, gid: string, mid: string) => page.goto(`./#/g/${gid}/pair/${mid}`)
const status = async (u: TestUser, gid: string) =>
  (await u.client.from('payments').select('status, amount').eq('group_id', gid)).data!

test.describe('Thanh toán', () => {
  test('B báo đã trả hết → chờ xác nhận → A xác nhận → hết nợ', async ({ browser }) => {
    const { A, B, gid, name, a, b } = await setup()
    const pb = await pageFor(browser, B)
    await pair(pb, gid, a)
    await expect(visible(pb, 'Bạn còn nợ An')).toBeVisible()
    await button(pb, /Thanh toán/, false).click()
    await expect(visible(pb, 'An chưa thêm tài khoản ngân hàng trong hồ sơ.')).toBeVisible()
    await button(pb, 'Tôi đã chuyển tiền').click()
    await expect(visible(pb, 'Đã báo An, chờ xác nhận')).toBeVisible()
    await expect(visible(pb, 'Bạn báo đã trả 50.000đ')).toBeVisible()
    await expect(button(pb, /Thanh toán/, false)).toBeDisabled() // không báo trùng
    expect(await owed(A, gid, 'Binh', 'An')).toBe(50000) // chưa trừ khi chưa xác nhận

    const pa = await pageFor(browser, A)
    await pa.goto('./#/activity')
    await expect(visible(pa, 'Cần bạn xử lý')).toBeVisible()
    const row = pa.getByRole('button').filter({ hasText: 'Binh báo đã trả bạn' }).filter({ hasText: name }).filter({ visible: true })
    await expect(row).toHaveCount(1)
    await row.click()
    await expect(pa).toHaveURL(new RegExp(`#/g/${gid}$`))
    await expect(visible(pa, 'Chờ bạn xác nhận')).toBeVisible()
    await button(pa, 'Đã nhận tiền').click()
    await expect(visible(pa, 'Đã xác nhận')).toBeVisible()

    expect(await owed(A, gid, 'Binh', 'An')).toBe(0)
    expect(await status(A, gid)).toEqual([{ status: 'confirmed', amount: 50000 }])
    await pair(pb, gid, a)
    await expect(visible(pb, 'Hai bên không còn nợ nhau')).toBeVisible()
    await expect(visible(pb, 'Lịch sử thanh toán')).toBeVisible()
    void b
  })

  test('A bấm "Chưa nhận" → từ chối, nợ giữ nguyên, B báo lại được', async ({ browser }) => {
    const { A, B, gid, a, b } = await setup()
    await rpc(B, 'create_payment', { p_group: gid, p_from: b, p_to: a, p_mode: 'full', p_amount: 50000, p_debt_ids: null, p_note: '' })
    const pa = await pageFor(browser, A)
    await pair(pa, gid, b)
    await expect(visible(pa, 'Binh báo đã trả bạn 50.000đ')).toBeVisible()
    await button(pa, 'Chưa nhận').click()
    await expect(visible(pa, 'Đã từ chối')).toBeVisible()
    expect(await owed(A, gid, 'Binh', 'An')).toBe(50000)
    expect((await status(A, gid))[0].status).toBe('rejected')

    const pb = await pageFor(browser, B)
    await pair(pb, gid, a)
    await expect(button(pb, /Thanh toán/, false)).toBeEnabled()
  })

  test('B hủy yêu cầu đang chờ', async ({ page }) => {
    const { B, gid, a, b } = await setup()
    await rpc(B, 'create_payment', { p_group: gid, p_from: b, p_to: a, p_mode: 'full', p_amount: 50000, p_debt_ids: null, p_note: 'ck rồi' })
    await login(page, B)
    await pair(page, gid, a)
    await expect(visible(page, /ck rồi/)).toBeVisible()
    await button(page, 'Hủy yêu cầu').click()
    await expect(visible(page, 'Đã hủy')).toBeVisible()
    expect((await status(B, gid))[0].status).toBe('cancelled')
  })

  test('trả một phần 30k / 50k → còn 20k; nhập quá thì bị giới hạn ở tổng nợ', async ({ browser }) => {
    const { A, B, gid, a, b } = await setup()
    const pb = await pageFor(browser, B)
    await pair(pb, gid, a)
    await button(pb, /Thanh toán/, false).click()
    await button(pb, 'Một phần').click()
    const amt = pb.getByLabel('Số tiền trả')
    await amt.fill('999k')
    await expect(visible(pb, 'Tối đa 50.000đ', false)).toBeVisible()
    await amt.fill('30k')
    await button(pb, 'Tôi đã chuyển tiền').click()
    await expect(visible(pb, 'Đã báo An, chờ xác nhận')).toBeVisible()
    expect((await status(A, gid))[0].amount).toBe(30000)

    const p = (await A.client.from('payments').select('id').eq('group_id', gid).single()).data!
    await rpc(A, 'respond_payment', { p_payment: p.id, p_accept: true, p_note: '' })
    expect(await owed(A, gid, 'Binh', 'An')).toBe(20000)
    void b
  })

  test('chọn khoản: chỉ trả 1 trong 2 khoản', async ({ browser }) => {
    const { A, B, gid, a } = await setup()
    await addExpense(A, gid, 'Tiền điện', 40000, 'An')
    const pb = await pageFor(browser, B)
    await pair(pb, gid, a)
    await expect(visible(pb, 'Bạn còn nợ An')).toBeVisible()
    await button(pb, /Thanh toán/, false).click()
    await button(pb, 'Chọn khoản').click()
    await expect(button(pb, 'Tôi đã chuyển tiền')).toBeDisabled() // chưa chọn khoản nào → 0đ
    await pb.locator('.k-sheet label, [role=dialog] label').filter({ hasText: 'Tiền điện' }).filter({ visible: true }).first().click()
    await button(pb, 'Tôi đã chuyển tiền').click()
    await expect(visible(pb, 'Đã báo An, chờ xác nhận')).toBeVisible()
    expect((await status(A, gid))[0].amount).toBe(20000)
  })

  test('người nhận tự ghi "đã nhận tiền" → xác nhận ngay, không cần chờ', async ({ page }) => {
    const { A, gid, b } = await setup()
    await login(page, A)
    await pair(page, gid, b)
    await expect(visible(page, 'Binh còn nợ bạn')).toBeVisible()
    await button(page, /Ghi nhận đã nhận tiền/, false).click()
    await button(page, 'Xác nhận đã thanh toán').click()
    await expect(visible(page, 'Đã ghi nhận thanh toán')).toBeVisible()
    expect(await owed(A, gid, 'Binh', 'An')).toBe(0)
    expect((await status(A, gid))[0].status).toBe('confirmed')
  })

  test('nợ thành viên ảo: "Ghi nhận đã trả" → xác nhận ngay', async ({ page }) => {
    const A = await createUser('An')
    const { gid } = await setupGroup(A)
    await rpc(A, 'add_virtual_member', { p_group: gid, p_name: 'Nam' })
    await addExpense(A, gid, 'Nam trả', 60000, 'Nam')
    const nam = (await members(A, gid)).find((m) => m.display_name === 'Nam')!.id
    await login(page, A)
    await pair(page, gid, nam)
    await button(page, /Ghi nhận đã trả/, false).click()
    await button(page, 'Xác nhận đã thanh toán').click()
    await expect(visible(page, 'Đã ghi nhận thanh toán')).toBeVisible()
    expect(await owed(A, gid, 'An', 'Nam')).toBe(0)
  })

  test('người nhận có tài khoản ngân hàng → hiện mã VietQR đúng số tiền', async ({ browser }) => {
    // người nhận riêng (C) để không ảnh hưởng test khác đang kiểm tra "chưa thêm tài khoản ngân hàng"
    const { A, B, gid, a } = await setup(['C', 'Binh'])
    const uid = A.session.user.id
    await A.client.from('profiles').update({ bank_bin: '970436', bank_account_number: '0123456789', bank_account_name: 'NGUYEN VAN AN' }).eq('id', uid)
    const pb = await pageFor(browser, B)
    await pair(pb, gid, a)
    await button(pb, /Thanh toán/, false).click()
    const qr = pb.getByRole('img', { name: 'VietQR' })
    await expect(qr).toBeVisible()
    expect(await qr.getAttribute('src')).toContain('amount=50000')
    await expect(visible(pb, 'NGUYEN VAN AN')).toBeVisible()
  })

  test('bảo mật: B không tự xác nhận khoản mình báo trả', async () => {
    const { B, gid, a, b } = await setup()
    await rpc(B, 'create_payment', { p_group: gid, p_from: b, p_to: a, p_mode: 'full', p_amount: 50000, p_debt_ids: null, p_note: '' })
    const p = (await B.client.from('payments').select('id').eq('group_id', gid).single()).data!
    const { error } = await B.client.rpc('respond_payment', { p_payment: p.id, p_accept: true, p_note: '' })
    expect(error).not.toBeNull()
    expect(await owed(B, gid, 'Binh', 'An')).toBe(50000)
  })

  test('bảo mật: người ngoài nhóm không đọc được dữ liệu nhóm', async () => {
    const { gid } = await setup()
    const X = await createUser('C')
    const { data } = await X.client.from('expenses').select('id').eq('group_id', gid)
    expect(data).toEqual([])
    const { error } = await X.client.rpc('save_expense', {
      p_id: null, p_group: gid, p_title: 'hack', p_amount: 1000, p_payer: null, p_split_type: 'equal', p_note: '', p_date: '2026-01-01', p_shares: [],
    })
    expect(error).not.toBeNull()
  })
})
